// Inspección binaria reproducible, sin cargar texturas ni usar navegador.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
for(const relative of ['../../assets/coche_final/tsuru.glb','../../assets/personaje/andrea.glb']) {
  const path=fileURLToPath(new URL(relative,import.meta.url)), buffer=readFileSync(path);
  if(buffer.readUInt32LE(0)!==0x46546c67 || buffer.readUInt32LE(4)!==2 || buffer.readUInt32LE(16)!==0x4e4f534a) throw Error(`GLB no válido: ${path}`);
  const data=JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)));
  console.log(relative);
  for(const [index,n] of data.nodes.entries()) {
    if(relative.includes('personaje') && !['andrea','andrea_malla'].includes(n.name)) continue;
    console.log(JSON.stringify({index,name:n.name,parent:data.nodes.find(x=>x.children?.includes(index))?.name ?? null,t:n.translation??[0,0,0],q:n.rotation??[0,0,0,1],s:n.scale??[1,1,1],children:n.children??[],bounds:n.mesh===undefined?undefined:data.meshes[n.mesh].primitives.map(p=>{const a=data.accessors[p.attributes.POSITION];return {min:a.min,max:a.max};})}));
  }
  console.log('animaciones',JSON.stringify((data.animations??[]).map(a=>({name:a.name,duration:Math.max(...a.samplers.map(s=>data.accessors[s.input].max[0]))}))));
}
