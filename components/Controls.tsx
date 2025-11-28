import React, { useRef, useState, useEffect } from 'react';
import { Parameter, ModelDefinition, SliceConfig } from '../types';
import { Sliders, Upload, BrainCircuit, Code, Layers, Download, Scissors, Plus } from 'lucide-react';

interface ControlsProps {
  models: ModelDefinition[];
  activeModelId: string;
  onSelectModel: (id: string) => void;
  onCreateNewModel: () => void;
  parameters: Parameter[];
  onParameterChange: (name: string, value: number) => void;
  onEquationChange: (newEquation: string) => void;
  onUploadImage: (file: File) => void;
  thickness: number;
  onThicknessChange: (val: number) => void;
  sliceConfig: SliceConfig;
  onSliceChange: (newConfig: SliceConfig) => void;
  onExport: () => void;
  isProcessing: boolean;
}

const Controls: React.FC<ControlsProps> = ({
  models,
  activeModelId,
  onSelectModel,
  onCreateNewModel,
  parameters,
  onParameterChange,
  onEquationChange,
  onUploadImage,
  thickness,
  onThicknessChange,
  sliceConfig,
  onSliceChange,
  onExport,
  isProcessing
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeModel = models.find(m => m.id === activeModelId);
  const [localEquation, setLocalEquation] = useState("");

  // Sync local text state when model changes
  useEffect(() => {
    if (activeModel) {
      setLocalEquation(activeModel.equation);
    }
  }, [activeModelId, activeModel]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onUploadImage(e.target.files[0]);
    }
  };

  const handleEquationBlur = () => {
    if (activeModel && localEquation !== activeModel.equation) {
      onEquationChange(localEquation);
    }
  };

  return (
    <div className="bg-slate-900 border-l border-slate-700 w-full md:w-96 flex flex-col h-full overflow-hidden shadow-2xl z-10">
      
      {/* Header */}
      <div className="p-6 border-b border-slate-700 bg-slate-800">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <BrainCircuit className="w-6 h-6 text-blue-400" />
          Math Modeler
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          Select a preset or upload a sketch to generate a parametric model.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-8">
        
        {/* Model Selector */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Source Model
            </label>
            <button
              onClick={onCreateNewModel}
              className="flex items-center gap-1 text-xs bg-slate-800 hover:bg-slate-700 text-blue-400 px-2 py-1 rounded border border-slate-700 transition-colors"
              title="Create a new blank model"
            >
              <Plus className="w-3 h-3" /> New Custom
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
            {models.map(model => (
              <button
                key={model.id}
                onClick={() => onSelectModel(model.id)}
                className={`flex items-center justify-between px-4 py-3 rounded-lg text-sm font-medium transition-all text-left ${
                  activeModelId === model.id
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/50 border border-blue-500'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                }`}
              >
                <span className="truncate">{model.name}</span>
                {activeModelId === model.id && <div className="w-2 h-2 rounded-full bg-white animate-pulse flex-shrink-0" />}
              </button>
            ))}
          </div>
        </div>

        {/* AI Generator */}
        <div className="space-y-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              AI Generation
            </label>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className={`w-full group relative flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl transition-all ${
                 isProcessing 
                  ? 'border-blue-500/50 bg-blue-500/10 cursor-wait' 
                  : 'border-slate-600 hover:border-blue-400 hover:bg-slate-800 cursor-pointer'
              }`}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="image/*" 
                onChange={handleFileChange} 
              />
              
              {isProcessing ? (
                 <div className="flex flex-col items-center animate-pulse">
                    <BrainCircuit className="w-8 h-8 text-blue-400 mb-2 animate-spin" />
                    <span className="text-blue-400 text-sm font-medium">Analyzing Geometry...</span>
                 </div>
              ) : (
                <>
                  <Upload className="w-8 h-8 text-slate-400 mb-2 group-hover:text-blue-400 transition-colors" />
                  <span className="text-slate-300 text-sm font-medium">Upload Sketch</span>
                  <span className="text-slate-500 text-xs mt-1">Analyzes shape & builds equation</span>
                </>
              )}
            </button>
        </div>

        {/* Live Equation Editor */}
        {activeModel && (
          <div className="space-y-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-2">
              <Code className="w-3 h-3" /> Equation (Editable)
            </label>
            <div className="relative">
              <textarea 
                value={localEquation}
                onChange={(e) => setLocalEquation(e.target.value)}
                onBlur={handleEquationBlur}
                className="w-full h-32 bg-slate-950 text-green-400 font-mono text-xs p-3 rounded-lg border border-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none resize-none"
                spellCheck={false}
              />
              <div className="absolute bottom-2 right-2 text-[10px] text-slate-600">
                z = f(x, y, params)
              </div>
            </div>
          </div>
        )}

        {/* Parameters */}
        {activeModel && (
          <div className="space-y-4">
             <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                  <Sliders className="w-3 h-3" /> Parameters
                </label>
             </div>

            <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700 space-y-5">
              
              {/* Global Thickness */}
              <div className="space-y-2 pb-4 border-b border-slate-700/50">
                <div className="flex justify-between items-baseline">
                  <label className="text-sm font-medium text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-400" /> Thickness
                  </label>
                  <span className="text-xs font-mono text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded">
                    {thickness.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.05"
                  value={thickness}
                  onChange={(e) => onThicknessChange(parseFloat(e.target.value))}
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500 hover:accent-blue-400"
                />
              </div>

              {/* Slicing Controls */}
              <div className="space-y-4 pb-4 border-b border-slate-700/50">
                 <label className="text-sm font-medium text-white flex items-center gap-2">
                    <Scissors className="w-4 h-4 text-emerald-400" /> Slicing
                  </label>
                 
                 {/* X Axis */}
                 <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Vertical Slice (X)</span>
                      <span>{sliceConfig.xMin.toFixed(1)} to {sliceConfig.xMax.toFixed(1)}</span>
                    </div>
                    <div className="flex gap-2">
                      <input 
                        type="range" min="-5" max="5" step="0.1" 
                        value={sliceConfig.xMin} 
                        onChange={(e) => {
                           const val = parseFloat(e.target.value);
                           if (val < sliceConfig.xMax) onSliceChange({...sliceConfig, xMin: val});
                        }}
                        className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500" 
                      />
                      <input 
                        type="range" min="-5" max="5" step="0.1" 
                        value={sliceConfig.xMax}
                        onChange={(e) => {
                           const val = parseFloat(e.target.value);
                           if (val > sliceConfig.xMin) onSliceChange({...sliceConfig, xMax: val});
                        }}
                        className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500" 
                      />
                    </div>
                 </div>

                 {/* Y Axis */}
                 <div className="space-y-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Horizontal Slice (Y)</span>
                      <span>{sliceConfig.yMin.toFixed(1)} to {sliceConfig.yMax.toFixed(1)}</span>
                    </div>
                    <div className="flex gap-2">
                      <input 
                        type="range" min="-5" max="5" step="0.1" 
                        value={sliceConfig.yMin} 
                        onChange={(e) => {
                           const val = parseFloat(e.target.value);
                           if (val < sliceConfig.yMax) onSliceChange({...sliceConfig, yMin: val});
                        }}
                        className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-purple-500" 
                      />
                      <input 
                        type="range" min="-5" max="5" step="0.1" 
                        value={sliceConfig.yMax}
                        onChange={(e) => {
                           const val = parseFloat(e.target.value);
                           if (val > sliceConfig.yMin) onSliceChange({...sliceConfig, yMax: val});
                        }}
                        className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-purple-500" 
                      />
                    </div>
                 </div>
              </div>

              {/* Dynamic Parameters */}
              {parameters.length === 0 ? (
                <div className="text-center py-2 text-slate-500 text-sm italic">
                  No equation parameters.
                </div>
              ) : (
                parameters.map((param) => (
                  <div key={param.name} className="space-y-2">
                    <div className="flex justify-between items-baseline">
                      <label className="text-sm font-medium text-slate-200">
                        {param.label} <span className="text-slate-500 font-mono text-xs">({param.name})</span>
                      </label>
                      <span className="text-xs font-mono text-slate-400 bg-slate-700 px-2 py-0.5 rounded">
                        {param.value.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={param.min}
                      max={param.max}
                      step={param.step}
                      value={param.value}
                      onChange={(e) => onParameterChange(param.name, parseFloat(e.target.value))}
                      className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-slate-400 hover:accent-white transition-all"
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        )}
        
        {/* Export Action */}
        <div className="pt-4 border-t border-slate-700">
          <button 
            onClick={onExport}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-3 px-4 rounded-lg transition-all shadow-lg shadow-emerald-900/20"
          >
            <Download className="w-5 h-5" />
            Export for 3D Printing (.STL)
          </button>
        </div>

      </div>
    </div>
  );
};

export default Controls;