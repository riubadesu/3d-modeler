import React, { useState, useRef, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, Grid, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import Controls from './components/Controls';
import SurfaceMesh from './components/SurfaceMesh';
import { ModelDefinition, Parameter, SliceConfig } from './types';
import { analyzeSketch } from './services/geminiService';
import { exportToSTL } from './utils/stlExporter';

// Figure 1: The Cone / Bowl
const CONE_MODEL: ModelDefinition = {
  id: 'preset-cone',
  name: 'Figure 1: The Cone',
  description: 'A circular conical surface defined by the distance from the center. Adjusting the power can turn it into a bowl.',
  equation: `params.height + params.slope * Math.pow(Math.sqrt(x*x + y*y), params.shape)`,
  parameters: [
    { name: 'height', label: 'Base Z', min: 0, max: 5, step: 0.1, value: 0 },
    { name: 'slope', label: 'Slope', min: 0.1, max: 2, step: 0.1, value: 0.8 },
    { name: 'shape', label: 'Shape (1=Cone, 2=Bowl)', min: 0.5, max: 3, step: 0.1, value: 1.0 },
  ]
};

// Figure 2: The Pringle / Saddle
const PRINGLE_MODEL: ModelDefinition = {
  id: 'preset-pringle',
  name: 'Figure 2: The Pringle',
  description: 'A Hyperbolic Paraboloid, commonly known as a saddle or Pringle chip shape.',
  equation: `(Math.pow(x, 2) / params.a) - (Math.pow(y, 2) / params.b) + params.offset`,
  parameters: [
    { name: 'a', label: 'Width Factor X', min: 1, max: 10, step: 0.5, value: 4 },
    { name: 'b', label: 'Width Factor Y', min: 1, max: 10, step: 0.5, value: 4 },
    { name: 'offset', label: 'Z Offset', min: 0, max: 5, step: 0.1, value: 2.5 },
  ]
};

// Figure 3: The Arch/Tunnel
const ARCH_MODEL: ModelDefinition = {
  id: 'preset-arch',
  name: 'Figure 3: Parabolic Arch',
  description: 'A tunnel-like structure derived from a parabolic cylinder.',
  equation: `Math.max(0, params.height - params.curvature * Math.pow(x, 2))`,
  parameters: [
    { name: 'height', label: 'Height (H)', min: 1, max: 8, step: 0.1, value: 4 },
    { name: 'curvature', label: 'Curvature (A)', min: 0.1, max: 2, step: 0.1, value: 0.5 },
  ]
};

// Figure 4: The Double Hump / Wavy Surface
const HILLS_MODEL: ModelDefinition = {
  id: 'preset-hills',
  name: 'Figure 4: Undulating Terrain',
  description: 'A multi-peak surface formed by interfering wave functions.',
  equation: `Math.max(0, params.amplitude * (Math.sin(params.freqX * x) + Math.cos(params.freqY * y)) + params.baseHeight)`,
  parameters: [
    { name: 'amplitude', label: 'Amplitude', min: 0.5, max: 3, step: 0.1, value: 1.5 },
    { name: 'freqX', label: 'Freq X', min: 0.2, max: 2, step: 0.1, value: 0.8 },
    { name: 'freqY', label: 'Freq Y', min: 0.2, max: 2, step: 0.1, value: 0.6 },
    { name: 'baseHeight', label: 'Base Height', min: 0, max: 5, step: 0.1, value: 2 },
  ]
};

// Figure 5: Dome / Cup (Invertible)
const DOME_CUP_MODEL: ModelDefinition = {
  id: 'preset-cup',
  name: 'Figure 5: Dome / Cup',
  description: 'A spherical cap. Toggle "Invert" to switch between a Dome (upside down) and a Cup.',
  equation: `params.invert > 0.5 
    ? params.height * Math.sqrt(Math.max(0, Math.pow(params.radius, 2) - Math.pow(x, 2) - Math.pow(y, 2)))
    : params.height * (params.radius - Math.sqrt(Math.max(0, Math.pow(params.radius, 2) - Math.pow(x, 2) - Math.pow(y, 2))))`,
  parameters: [
    { name: 'radius', label: 'Radius', min: 2, max: 8, step: 0.1, value: 5 },
    { name: 'height', label: 'Height Scale', min: 0.5, max: 3, step: 0.1, value: 1.0 },
    { name: 'invert', label: 'Invert (0=Cup, 1=Dome)', min: 0, max: 1, step: 1, value: 1.0 },
  ]
};

const DEFAULT_MODELS = [CONE_MODEL, PRINGLE_MODEL, ARCH_MODEL, HILLS_MODEL, DOME_CUP_MODEL];

const App: React.FC = () => {
  const [models, setModels] = useState<ModelDefinition[]>(DEFAULT_MODELS);
  const [activeModelId, setActiveModelId] = useState<string>(DEFAULT_MODELS[0].id);
  const [activeParams, setActiveParams] = useState<Parameter[]>(DEFAULT_MODELS[0].parameters);
  const [isProcessing, setIsProcessing] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [thickness, setThickness] = useState(0.5);
  const [sliceConfig, setSliceConfig] = useState<SliceConfig>({ xMin: -5, xMax: 5, yMin: -5, yMax: 5 });
  
  const meshRef = useRef<THREE.Mesh>(null);

  // Helper to persist current model state before switching
  const persistCurrentState = (targetList: ModelDefinition[]) => {
    return targetList.map(m => {
      if (m.id === activeModelId) {
        return { ...m, parameters: activeParams };
      }
      return m;
    });
  };

  // When model changes, save current params and load new ones
  const handleSelectModel = (id: string) => {
    // 1. Save changes from current activeParams into the `models` list
    const updatedModels = persistCurrentState(models);
    setModels(updatedModels);

    // 2. Load the target model's params from the updated list
    const nextModel = updatedModels.find(m => m.id === id);
    if (nextModel) {
      setActiveModelId(id);
      setActiveParams(nextModel.parameters.map(p => ({ ...p }))); // Deep copy to detach from state
      // We do NOT reset sliceConfig here, so the global slicer state persists across models.
    }
  };

  const handleCreateNewModel = () => {
     // 1. Save current state
     const updatedModels = persistCurrentState(models);
     
     // 2. Create new blank model
     const newId = `custom-manual-${Date.now()}`;
     const newModel: ModelDefinition = {
       id: newId,
       name: `Custom Model ${updatedModels.length - DEFAULT_MODELS.length + 1}`,
       description: 'A custom user-defined mathematical surface.',
       equation: '0.5 * (Math.sin(x) + Math.cos(y)) + params.height',
       parameters: [
         { name: 'height', label: 'Height', min: 0, max: 5, step: 0.1, value: 1.0 }
       ]
     };

     setModels([...updatedModels, newModel]);
     setActiveModelId(newId);
     setActiveParams(newModel.parameters);
  };

  const handleParameterChange = (name: string, value: number) => {
    setActiveParams(prev => prev.map(p => p.name === name ? { ...p, value } : p));
  };

  const handleEquationChange = (newEquation: string) => {
    // 1. Update the model definition in the list
    setModels(prev => prev.map(m => m.id === activeModelId ? { ...m, equation: newEquation } : m));

    // 2. Parse equation for "params.variableName"
    const regex = /params\.([a-zA-Z0-9_]+)/g;
    const matches = new Set([...newEquation.matchAll(regex)].map(m => m[1]));

    // 3. Update active parameters
    setActiveParams(prevParams => {
      // Keep existing parameters that are still in use
      const updatedParams = prevParams.filter(p => matches.has(p.name));
      const existingNames = new Set(updatedParams.map(p => p.name));

      // Add new parameters found in regex
      matches.forEach(name => {
        if (!existingNames.has(name)) {
          updatedParams.push({
            name,
            label: name.charAt(0).toUpperCase() + name.slice(1),
            min: 0,
            max: 5,
            step: 0.1,
            value: 1.0 // Default value for new params
          });
        }
      });
      return updatedParams;
    });
  };

  const handleExportSTL = () => {
    if (meshRef.current) {
      const activeModel = models.find(m => m.id === activeModelId);
      const filename = activeModel ? `${activeModel.name.replace(/\s+/g, '_')}.stl` : 'model.stl';
      exportToSTL(meshRef.current, filename);
    } else {
      alert("No model to export.");
    }
  };

  const handleUploadImage = async (file: File) => {
    setIsProcessing(true);
    try {
      // Convert to Base64
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = async () => {
        const base64 = (reader.result as string).split(',')[1];
        
        try {
          const result = await analyzeSketch(base64);
          
          const newModel: ModelDefinition = {
            id: `custom-${Date.now()}`,
            name: 'AI Generated Model',
            description: result.explanation || 'Generated from your sketch.',
            equation: result.equation,
            parameters: result.parameters.map(p => ({
              ...p,
              value: (p.min + p.max) / 2 // Default value in middle
            }))
          };

          const updatedModels = persistCurrentState(models);
          setModels([...updatedModels, newModel]);
          setActiveModelId(newModel.id);
          setActiveParams(newModel.parameters);
        } catch (err) {
          alert("Failed to analyze image. Please try again.");
          console.error(err);
        } finally {
          setIsProcessing(false);
        }
      };
    } catch (e) {
      console.error(e);
      setIsProcessing(false);
    }
  };

  const activeModel = models.find(m => m.id === activeModelId);
  
  // Determine color based on active model ID for visual distinction
  const getModelColor = () => {
    if (activeModelId.includes('cone')) return '#f59e0b'; // Amber
    if (activeModelId.includes('pringle')) return '#8b5cf6'; // Violet
    if (activeModelId.includes('arch')) return '#ef4444'; // Red
    if (activeModelId.includes('cup')) return '#3b82f6'; // Blue
    if (activeModelId.includes('hills')) return '#10b981'; // Emerald
    return '#ec4899'; // Pink/Magenta for Custom
  };

  return (
    <div className="flex flex-col md:flex-row h-screen w-full bg-[#0f172a] text-white overflow-hidden">
      
      {/* 3D Viewport */}
      <div className="flex-1 relative order-2 md:order-1 h-[60vh] md:h-full">
        <div className="absolute top-4 left-4 z-10 flex gap-2">
          <button 
            onClick={() => setWireframe(!wireframe)}
            className="bg-slate-800/80 backdrop-blur text-xs px-3 py-1.5 rounded-md border border-slate-600 hover:bg-slate-700 transition"
          >
            {wireframe ? 'Solid Mode' : 'Wireframe Mode'}
          </button>
        </div>

        <Canvas shadows>
          <PerspectiveCamera makeDefault position={[8, 8, 8]} fov={50} />
          <OrbitControls 
            enablePan={true} 
            enableZoom={true} 
            minPolarAngle={0} 
            maxPolarAngle={Math.PI / 2 - 0.1} 
          />
          
          <Environment preset="city" />
          <ambientLight intensity={0.2} />
          <directionalLight 
            position={[5, 10, 5]} 
            intensity={1} 
            castShadow 
            shadow-mapSize={[1024, 1024]} 
          />

          <Suspense fallback={null}>
             {activeModel && (
               <SurfaceMesh 
                 ref={meshRef}
                 equation={activeModel.equation} 
                 parameters={activeParams} 
                 thickness={thickness}
                 sliceConfig={sliceConfig}
                 wireframe={wireframe}
                 color={getModelColor()} 
               />
             )}
          </Suspense>

          <Grid 
            position={[0, -0.01, 0]} 
            args={[20, 20]} 
            cellColor="#1e293b" 
            sectionColor="#334155" 
            fadeDistance={25} 
            fadeStrength={1}
            infiniteGrid
          />
          <ContactShadows position={[0, 0, 0]} opacity={0.5} scale={20} blur={2} far={4} />
          
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
             <planeGeometry args={[100, 100]} />
             <meshBasicMaterial color="#020617" />
          </mesh>
        </Canvas>
      </div>

      {/* Sidebar Controls */}
      <div className="order-1 md:order-2 h-[40vh] md:h-full md:w-[400px]">
        <Controls 
          models={models}
          activeModelId={activeModelId}
          onSelectModel={handleSelectModel}
          onCreateNewModel={handleCreateNewModel}
          parameters={activeParams}
          onParameterChange={handleParameterChange}
          onEquationChange={handleEquationChange}
          onUploadImage={handleUploadImage}
          thickness={thickness}
          onThicknessChange={setThickness}
          sliceConfig={sliceConfig}
          onSliceChange={setSliceConfig}
          onExport={handleExportSTL}
          isProcessing={isProcessing}
        />
      </div>

    </div>
  );
};

export default App;