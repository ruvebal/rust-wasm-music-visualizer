const fs=require('node:fs/promises'),path=require('node:path');
exports.geometryGLB=async function(url){
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');const bytes=await fs.readFile(path.join(__dirname,'../..',url));const len=bytes.readUInt32LE(12);const json=JSON.parse(bytes.toString('utf8',20,20+len));
 json.buffers[0].uri=`data:application/octet-stream;base64,${bytes.subarray(28+len,28+len+bytes.readUInt32LE(20+len)).toString('base64')}`;delete json.images;delete json.textures;delete json.materials;for(const m of json.meshes??[])for(const p of m.primitives)delete p.material;
 global.ProgressEvent??=class{constructor(type,values){this.type=type;Object.assign(this,values);}};return new GLTFLoader().parseAsync(JSON.stringify(json),'');
};
