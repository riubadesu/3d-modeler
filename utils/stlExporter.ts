import * as THREE from 'three';

/**
 * Exports a THREE.Mesh's geometry to an ASCII STL file.
 * This is suitable for 3D printing software.
 */
export function exportToSTL(mesh: THREE.Mesh, filename: string = 'model.stl') {
  const geometry = mesh.geometry;
  const posAttribute = geometry.attributes.position;
  const normalAttribute = geometry.attributes.normal;
  const indexAttribute = geometry.index;

  if (!posAttribute) return;

  let stl = 'solid exported\n';

  const getPoint = (i: number) => new THREE.Vector3().fromBufferAttribute(posAttribute, i);
  
  // Helper to append a face to the STL string
  const addFace = (vA: THREE.Vector3, vB: THREE.Vector3, vC: THREE.Vector3) => {
    // Calculate face normal
    const cb = new THREE.Vector3().subVectors(vC, vB);
    const ab = new THREE.Vector3().subVectors(vA, vB);
    const normal = cb.cross(ab).normalize();

    // Check for valid normal
    if (isNaN(normal.x)) normal.set(0, 0, 1);

    stl += `facet normal ${normal.x.toExponential(6)} ${normal.y.toExponential(6)} ${normal.z.toExponential(6)}\n`;
    stl += `  outer loop\n`;
    stl += `    vertex ${vA.x.toExponential(6)} ${vA.y.toExponential(6)} ${vA.z.toExponential(6)}\n`;
    stl += `    vertex ${vB.x.toExponential(6)} ${vB.y.toExponential(6)} ${vB.z.toExponential(6)}\n`;
    stl += `    vertex ${vC.x.toExponential(6)} ${vC.y.toExponential(6)} ${vC.z.toExponential(6)}\n`;
    stl += `  endloop\n`;
    stl += `endfacet\n`;
  };

  if (indexAttribute) {
    // Indexed Geometry
    for (let i = 0; i < indexAttribute.count; i += 3) {
      const a = indexAttribute.getX(i);
      const b = indexAttribute.getX(i+1);
      const c = indexAttribute.getX(i+2);
      addFace(getPoint(a), getPoint(b), getPoint(c));
    }
  } else {
    // Non-indexed Geometry
    for (let i = 0; i < posAttribute.count; i += 3) {
      addFace(getPoint(i), getPoint(i+1), getPoint(i+2));
    }
  }

  stl += 'endsolid exported\n';

  // Trigger download
  const blob = new Blob([stl], { type: 'text/plain' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}