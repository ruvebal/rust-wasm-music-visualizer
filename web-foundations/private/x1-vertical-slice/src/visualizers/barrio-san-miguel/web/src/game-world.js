import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {replacePoles} from './pole-replacement.js';

export const CIRCUIT_URLS = [
  '/assets/circuito/relleno/ci_calles_rl.glb',
  '/assets/circuito/relleno/rl_relleno.glb',
  ...['lado_sur_abierto','oeste_abierto','norte_abierto','este_abierto'].map(n=>`/assets/circuito/calles_interiores/${n}.glb`),
  '/assets/circuito/relleno/esquina_SO_corregida.glb',
  '/assets/circuito/props_colocados/props_colocados.glb'
];
export const hiddenObject = name => /(?:^|_)oeste_persona_|icosphere|(?:^|_)calle_esquina_SO_radio12|(?:^|_)(?:bld|parcela)_esquina_SO_/i.test(name);

export const BACKGROUNDS=['01_NORTE','02_ESTE','03_SUR','04_OESTE'];
/** Contorno exterior de calzada y banquetas, radio central 12 + 6 m de margen. */
export function poligonoBarrio() {
  const points=[];
  for(const [x,z,start] of [[248,-12,0],[12,-12,90],[12,-128,180],[248,-128,270]]) {
    for(let i=0;i<=12;i++) {const a=(start+i*90/12)*Math.PI/180;points.push({x:x+18*Math.cos(a),z:z+18*Math.sin(a)});}
  }
  return points;
}
// Recorte de triángulos a la altura corporal: evita cajas que incluyan cables, copas y suelo.
function clipHeight(vertices,height,above) {
  const out=[];
  for(let i=0;i<vertices.length;i++) {
    const a=vertices[i],b=vertices[(i+1)%vertices.length];const ina=above?a.y>=height:a.y<=height,inb=above?b.y>=height:b.y<=height;
    if(ina)out.push(a);
    if(ina!==inb)out.push(a.clone().lerp(b,(height-a.y)/(b.y-a.y)));
  }
  return out;
}
/** Cajas conservadoras de superficies verticales entre 0,35 y 1,55 m, incluso GLB fusionados. */
export function cajasDeMalla(mesh) {
  const result=[],geometry=mesh.geometry,positions=geometry.attributes.position,index=geometry.index;
  const count=index?index.count:positions.count;
  const vertex=i=>new THREE.Vector3().fromBufferAttribute(positions,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);
  for(let i=0;i<count;i+=3) {
    const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if(Math.abs(normal.y)>.7)continue;
    const clipped=clipHeight(clipHeight([a,b,c],.35,true),1.55,false);
    if(!clipped.length)continue;
    const box=new THREE.Box3().setFromPoints(clipped);
    result.push({type:'box',min:{x:box.min.x,z:box.min.z},max:{x:box.max.x,z:box.max.z}});
  }
  return result;
}
/** Índice estático: consulta incluye radio del jugador y su paso máximo. */
export function indiceObstaculos(obstacles) {
  const cells=new Map(),cell=4;
  for(const o of obstacles) {
    const min=o.type==='box'?o.min:{x:o.center.x-o.radius,z:o.center.z-o.radius};
    const max=o.type==='box'?o.max:{x:o.center.x+o.radius,z:o.center.z+o.radius};
    for(let x=Math.floor(min.x/cell);x<=Math.floor(max.x/cell);x++)for(let z=Math.floor(min.z/cell);z<=Math.floor(max.z/cell);z++) {
      const key=`${x},${z}`;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(o);
    }
  }
  return (p,radius=1)=>{
    const found=new Set();
    for(let x=Math.floor((p.x-radius)/cell);x<=Math.floor((p.x+radius)/cell);x++)for(let z=Math.floor((p.z-radius)/cell);z<=Math.floor((p.z+radius)/cell);z++) for(const o of cells.get(`${x},${z}`)??[])found.add(o);
    return [...found];
  };
}
export function liberarEscena(root) {
  const resources=new Set();
  root.traverse(o=>{
    if(o.geometry)resources.add(o.geometry);
    for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]) {
      resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);
    }
    if(o.shadow?.map)resources.add(o.shadow.map);
  });
  for(const r of root.userData.replacedGeometries??[])resources.add(r);
  for(const r of resources)r.dispose();root.clear();root.removeFromParent();
}
/** Rótulos del GLB: material doubleSided con UV solo correctas por delante. Se pinta la cara delantera tal cual y una copia por detrás con la U espejada por triángulo (texto legible desde ambos lados); polygonOffset evita el z-fighting con la pared. */
const esRotulo=m=>/rotulos$/.test(m?.name??'');
function espejoRotulos(mesh,cache) {
  const g=mesh.geometry,uv=g.attributes.uv,pos=g.attributes.position,nor=g.attributes.normal;
  const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  if(!uv||!mats.some(esRotulo))return;
  const grupos=Array.isArray(mesh.material)?g.groups.filter(r=>esRotulo(mats[r.materialIndex])):[{start:0,count:g.index?g.index.count:pos.count,materialIndex:0}];
  const P=[],N=[],U=[];
  for(const r of grupos)for(let i=r.start;i+2<r.start+r.count;i+=3) {
    const t=[0,1,2].map(k=>g.index?g.index.getX(i+k):i+k);
    const u=t.map(v=>uv.getX(v)),mid=Math.min(...u)+Math.max(...u);
    t.forEach((v,k)=>{P.push(pos.getX(v),pos.getY(v),pos.getZ(v));if(nor)N.push(nor.getX(v),nor.getY(v),nor.getZ(v));U.push(mid-u[k],uv.getY(v));});
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));if(nor)geo.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));
  const original=mats[grupos[0].materialIndex];
  if(!cache.has(original)) {
    Object.assign(original,{side:THREE.FrontSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    const dorso=original.clone();dorso.side=THREE.BackSide;cache.set(original,dorso);
  }
  const back=new THREE.Mesh(geo,cache.get(original));back.name=`${mesh.name}_rotulo_dorso`;back.receiveShadow=true;back.userData.dorso=true;mesh.add(back);
}
export async function cargarBarrio(scene) {
  const group=new THREE.Group(),solids=[],obstacles=[],cacheRotulos=new Map();scene.add(group);
  const textures=new THREE.TextureLoader(),loader=new GLTFLoader();
  const loaded=await Promise.allSettled([...CIRCUIT_URLS.map(url=>loader.loadAsync(url)),...BACKGROUNDS.map(n=>textures.loadAsync(`/assets/fondos/${n}.png`))]);
  if(loaded.some(r=>r.status==='rejected')) {
    for(let i=0;i<loaded.length;i++) if(loaded[i].status==='fulfilled') {
      const v=loaded[i].value;if(i<CIRCUIT_URLS.length)liberarEscena(v.scene);else v.dispose();
    }
    group.removeFromParent();throw new Error('Falta una pieza del circuito o un fondo. Revisa las peticiones HTTP.',{cause:loaded.find(r=>r.status==='rejected').reason});
  }
  let manifest;
  try {const response=await fetch('/assets/circuito/props_colocados/sustituciones_postes.json');if(!response.ok)throw new Error(`HTTP ${response.status}`);manifest=await response.json();}
  catch(error){for(const r of loaded.slice(0,CIRCUIT_URLS.length))liberarEscena(r.value.scene);for(const r of loaded.slice(CIRCUIT_URLS.length))r.value.dispose();group.removeFromParent();throw new Error('No se pudo leer la sustitución de postes',{cause:error});}
  group.userData.replacedGeometries=[];let replaced=0;
  for(const result of loaded.slice(0,CIRCUIT_URLS.length)) {
    const root=result.value.scene;group.add(root);root.updateMatrixWorld(true);
    const replacement=replacePoles(root,manifest);replaced+=replacement.removed;group.userData.replacedGeometries.push(...replacement.originals);
    root.traverse(o=>{
      if(hiddenObject(o.name)){o.visible=false;return;}
      if(!o.isMesh||o.userData.dorso)return;
      let ancestor=o.parent;while(ancestor){if(!ancestor.visible){o.visible=false;return;}ancestor=ancestor.parent;}
      const box=new THREE.Box3().setFromObject(o);
      if(box.min.z < -190) {o.visible=false;return;}
      o.castShadow=true;o.receiveShadow=true;o.userData.solid=true;solids.push(o);
      for(const m of Array.isArray(o.material)?o.material:[o.material])if(m.map)m.map.anisotropy=8;
      obstacles.push(...cajasDeMalla(o));
      espejoRotulos(o,cacheRotulos);
    });
  }
  group.userData.replacedTriangles=replaced;
  // Las casas aportan sus superficies verticales; las calles interiores quedan abiertas.
  const radius=900,height=radius*(Math.PI/2)*3/8;
  const floor=new THREE.Mesh(new THREE.CircleGeometry(radius,48),new THREE.MeshBasicMaterial({color:0x9a7053,fog:false}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.35*height;group.add(floor);
  [Math.PI,Math.PI/2,0,-Math.PI/2].forEach((angle,i)=>{
    const map=loaded[CIRCUIT_URLS.length+i].value;
    map.colorSpace=THREE.SRGBColorSpace;map.wrapS=THREE.RepeatWrapping;map.repeat.x=-1;map.offset.x=1;map.anisotropy=8;
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,48,1,true,angle-Math.PI/4,Math.PI/2),new THREE.MeshBasicMaterial({map,side:THREE.BackSide,fog:false,toneMapped:false}));
    mesh.position.y=.15*height;group.add(mesh);
  });
  // Piso de relleno 3 cm por debajo del asfalto (y=0) para no tapar calles ni elevar el coche. Bajo todo el barrio: donde las mallas dejan huecos hay tierra apisonada y el suelo sigue existiendo para el raycast.
  {const poly=poligonoBarrio(),xs=poly.map(q=>q.x),zs=poly.map(q=>q.z),x0=Math.min(...xs)-6,x1=Math.max(...xs)+6,z0=Math.min(...zs)-6,z1=Math.max(...zs)+6;
   const fill=new THREE.Mesh(new THREE.PlaneGeometry(x1-x0,z1-z0),new THREE.MeshStandardMaterial({color:0x7a6450,roughness:1}));
   fill.name='relleno_suelo';fill.rotation.x=-Math.PI/2;fill.position.set((x0+x1)/2,-.03,(z0+z1)/2);fill.receiveShadow=true;fill.userData.solid=true;group.add(fill);solids.push(fill);}
  scene.background=new THREE.Color(0xbeaecf);scene.fog=new THREE.FogExp2(0xf0b896,.0035);
  const light=new THREE.DirectionalLight(0xffd7a0,3.2);
  light.position.setFromSphericalCoords(300,78*Math.PI/180,250*Math.PI/180).add(new THREE.Vector3(130,0,-70));
  light.target.position.set(130,0,-70);light.castShadow=true;light.shadow.mapSize.set(4096,4096);
  Object.assign(light.shadow.camera,{left:-170,right:170,top:120,bottom:-120,near:10,far:800});
  light.shadow.bias=-.0004;light.shadow.normalBias=.05;
  group.add(light,light.target,new THREE.HemisphereLight(0x9ec4ff,0x8a6f55,1.9));
  return {group,solids,obstacles,polygon:poligonoBarrio(),dispose:()=>liberarEscena(group)};
}
