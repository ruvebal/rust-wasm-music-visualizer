import * as THREE from 'three';
const key = points => points.map(p=>p.map(v=>Math.round(v*10000)).join(',')).sort().join(';');
/** Exclusión exacta del manifiesto Blender, convertida a glTF Y arriba. Sin ocultar nodos completos. */
export function replacePoles(root,manifest) {
 if(!Array.isArray(manifest))throw new TypeError('Manifiesto de postes inválido');
 let removed=0;const originals=[];
 for(const entry of manifest){
  if(!Array.isArray(entry.nodes)||!Array.isArray(entry.triangles_xyz)||!entry.triangles_xyz.every(t=>Array.isArray(t)&&t.length===3&&t.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))))throw new TypeError('Triángulos de postes inválidos');
  const excluded=new Set(entry.triangles_xyz.map(t=>key(t.map(([x,y,z])=>[x,z,-y]))));
  root.traverse(mesh=>{
   if(!mesh.isMesh)return;
   let node=mesh,matched=false;while(node&&node!==root){if(entry.nodes.some(name=>node.name===name||node.name===`ci_${name}`))matched=true;node=node.parent;}
   if(!matched)return;
   const geometry=mesh.geometry,p=geometry.attributes.position,index=geometry.index,count=index?index.count:p.count;
   const vertex=i=>new THREE.Vector3().fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld).toArray();
   const indices=[],groups=[];let local=0;
   for(let i=0;i<count;i+=3){if(excluded.has(key([vertex(i),vertex(i+1),vertex(i+2)]))){local++;continue;}
    const material=geometry.groups.find(g=>i>=g.start&&i<g.start+g.count)?.materialIndex??0;
    if(groups.at(-1)?.materialIndex!==material)groups.push({start:indices.length,count:0,materialIndex:material});groups.at(-1).count+=3;
    indices.push(index?index.getX(i):i,index?index.getX(i+1):i+1,index?index.getX(i+2):i+2);
   }
   if(local){const replacement=geometry.clone();replacement.setIndex(indices);replacement.clearGroups();for(const g of groups)replacement.addGroup(g.start,g.count,g.materialIndex);mesh.geometry=replacement;originals.push(geometry);removed+=local;}
  });
 }
 return {removed,originals};
}
