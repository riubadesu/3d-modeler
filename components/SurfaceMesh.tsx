import React, { useMemo, useRef, useLayoutEffect, forwardRef, useImperativeHandle } from 'react';
import * as THREE from 'three';
import { Parameter, SliceConfig } from '../types';

interface SurfaceMeshProps {
  equation: string;
  parameters: Parameter[];
  thickness?: number;
  sliceConfig: SliceConfig;
  wireframe?: boolean;
  color?: string;
}

const SEGMENTS = 200; // Resolution
const SIZE = 10; // Physical size (-5 to 5)

const SurfaceMesh = forwardRef<THREE.Mesh, SurfaceMeshProps>(({ 
  equation, 
  parameters, 
  thickness = 0, 
  sliceConfig,
  wireframe = false, 
  color = "#3b82f6" 
}, ref) => {
  const localRef = useRef<THREE.Mesh>(null);
  useImperativeHandle(ref, () => localRef.current!);

  const geometryRef = useRef<THREE.BufferGeometry>(null);

  // Convert parameters array to a key-value object
  const paramsObject = useMemo(() => {
    return parameters.reduce((acc, p) => ({ ...acc, [p.name]: p.value }), {});
  }, [parameters]);

  // Create the function safely
  const zFunc = useMemo(() => {
    try {
      // eslint-disable-next-line no-new-func
      return new Function('x', 'y', 'params', `
        try {
          return (
            ${equation}
          );
        } catch (e) {
          return 0;
        }
      `);
    } catch (e) {
      console.warn("Invalid equation syntax:", e);
      return () => 0;
    }
  }, [equation]);

  // Generate Geometry based on Slicing and Thickness
  const geometryData = useMemo(() => {
    const isSolid = thickness > 0;
    const count = SEGMENTS + 1;
    const numVerticesPerLayer = count * count;
    
    // Determine Index Ranges from Slice Config
    // Map -5..5 to 0..SEGMENTS
    const mapToGrid = (val: number) => {
      const norm = (val + (SIZE / 2)) / SIZE;
      return Math.max(0, Math.min(SEGMENTS, Math.floor(norm * SEGMENTS)));
    };

    const iStart = mapToGrid(sliceConfig.xMin);
    const iEnd = mapToGrid(sliceConfig.xMax);
    const jStart = mapToGrid(sliceConfig.yMin);
    const jEnd = mapToGrid(sliceConfig.yMax);

    // If slice is inverted or empty, return minimal geometry
    if (iStart >= iEnd || jStart >= jEnd) {
      return { positions: new Float32Array(0), uvs: new Float32Array(0), indices: new Uint32Array(0), isSolid };
    }

    // Positions array (Always full grid to allow dynamic Z updates easily, 
    // though we only index the visible parts to save triangles)
    // Optimization: We could reduce vertex count, but keeping fixed grid simplifies the Z-update loop.
    const totalVertices = isSolid ? numVerticesPerLayer * 2 : numVerticesPerLayer;
    const positions = new Float32Array(totalVertices * 3);
    const uvs = new Float32Array(totalVertices * 2);

    const setV = (idx: number, x: number, y: number, z: number, u: number, v: number) => {
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    };

    // Initialize Grid X,Y (Full Grid)
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < count; j++) {
        const u = i / SEGMENTS;
        const v = j / SEGMENTS;
        const x = (u - 0.5) * SIZE;
        const y = (v - 0.5) * SIZE;
        
        const topIdx = i * count + j;
        setV(topIdx, x, y, 0, u, v);

        if (isSolid) {
          const bottomIdx = numVerticesPerLayer + topIdx;
          setV(bottomIdx, x, y, 0, u, v); 
        }
      }
    }

    // Generate Indices only for the active slice range
    const indices: number[] = [];
    const addQuad = (a: number, b: number, c: number, d: number, flipped = false) => {
      if (flipped) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    };

    for (let i = iStart; i < iEnd; i++) {
      for (let j = jStart; j < jEnd; j++) {
        const row1 = i * count;
        const row2 = (i + 1) * count;
        
        const a = row1 + j;
        const b = row1 + j + 1;
        const c = row2 + j + 1;
        const d = row2 + j;

        // Top Surface
        addQuad(a, b, c, d);

        // Bottom Surface
        if (isSolid) {
          const offset = numVerticesPerLayer;
          addQuad(a + offset, b + offset, c + offset, d + offset, true);
        }
      }
    }

    // Generate Side Walls at the Cut Boundaries
    if (isSolid) {
      const offset = numVerticesPerLayer;

      // 1. Min X Wall (i = iStart)
      for (let j = jStart; j < jEnd; j++) {
        const i = iStart;
        const topA = i * count + j;
        const topB = i * count + j + 1;
        const botA = topA + offset;
        const botB = topB + offset;
        addQuad(topA, topB, botB, botA, true); // Face -X
      }

      // 2. Max X Wall (i = iEnd)
      for (let j = jStart; j < jEnd; j++) {
        const i = iEnd;
        // Vertex index at iEnd is valid (grid goes 0..SEGMENTS)
        const topA = i * count + j;
        const topB = i * count + j + 1;
        const botA = topA + offset;
        const botB = topB + offset;
        addQuad(topA, topB, botB, botA, false); // Face +X
      }

      // 3. Min Y Wall (j = jStart)
      for (let i = iStart; i < iEnd; i++) {
        const j = jStart;
        const topA = i * count + j;
        const topB = (i + 1) * count + j;
        const botA = topA + offset;
        const botB = topB + offset;
        addQuad(topA, topB, botB, botA, false); // Face -Y
      }

      // 4. Max Y Wall (j = jEnd)
      for (let i = iStart; i < iEnd; i++) {
        const j = jEnd;
        const topA = i * count + j;
        const topB = (i + 1) * count + j;
        const botA = topA + offset;
        const botB = topB + offset;
        addQuad(topA, topB, botB, botA, true); // Face +Y
      }
    }

    return {
      positions,
      uvs,
      indices: new Uint32Array(indices),
      isSolid,
      sliceKey: `${iStart}-${iEnd}-${jStart}-${jEnd}-${isSolid}` // Key for React to recreate geometry
    };
  }, [thickness > 0, sliceConfig]);

  // Update Z values (Geometry deformation)
  useLayoutEffect(() => {
    if (!geometryRef.current) return;
    
    const geo = geometryRef.current;
    const posAttr = geo.attributes.position;
    
    const count = SEGMENTS + 1;
    const numVerticesPerLayer = count * count;

    for (let i = 0; i < count; i++) {
      for (let j = 0; j < count; j++) {
        const idx = i * count + j;
        const x = posAttr.getX(idx);
        const y = posAttr.getY(idx);

        let z = 0;
        try {
          z = Number(zFunc(x, y, paramsObject));
          if (isNaN(z) || !isFinite(z)) z = 0;
        } catch { z = 0; }

        posAttr.setZ(idx, z);

        if (geometryData.isSolid) {
          const bottomIdx = numVerticesPerLayer + idx;
          posAttr.setZ(bottomIdx, z - thickness);
        }
      }
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();

  }, [zFunc, paramsObject, thickness, geometryData]);

  return (
    <mesh ref={localRef} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
      <bufferGeometry ref={geometryRef} key={geometryData.sliceKey}>
        <bufferAttribute
          attach="attributes-position"
          count={geometryData.positions.length / 3}
          array={geometryData.positions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-uv"
          count={geometryData.uvs.length / 2}
          array={geometryData.uvs}
          itemSize={2}
        />
        <bufferAttribute
          attach="index"
          count={geometryData.indices.length}
          array={geometryData.indices}
          itemSize={1}
        />
      </bufferGeometry>
      <meshStandardMaterial 
        color={color} 
        side={THREE.DoubleSide} 
        wireframe={wireframe}
        roughness={0.4}
        metalness={0.6}
      />
    </mesh>
  );
});

export default SurfaceMesh;