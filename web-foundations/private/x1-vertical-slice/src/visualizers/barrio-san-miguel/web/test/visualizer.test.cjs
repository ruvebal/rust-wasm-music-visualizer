const {test}=require('node:test');const a=require('node:assert/strict');
test('visualizer: silencio, mapeo, límites, reduced motion y restauración',async()=>{
 const m=await import('../src/visualizer.js'),T=await import('three');
 const zero=m.visualMapping(null);a.equal(zero.speaker,0);a.equal(zero.canopy,1);a.equal(zero.fog,.0035);
 const hot=m.visualMapping({graves:10,agudos:Infinity,nivel:NaN,pulso:1},false,1);a.ok(Math.abs(hot.speaker)<=.02+1e-9);a.ok(Math.abs(hot.body)<=.04+1e-9);a.equal(hot.light,.2);a.equal(hot.fog,.0035);a.equal(hot.canopy,1.025);
 a.equal(m.visualMapping({graves:1,pulso:1},true,1).body,0);
 const scene=new T.Scene();scene.fog=new T.FogExp2(0, .0035);const mesh=new T.Mesh();mesh.name='toldo';scene.add(mesh);let received;
 const v=m.createVisualizer({scene,THREE:T,features:()=>({pulso:1,nivel:1}),options:{onFeatures:f=>received=f}});v.update(.1);a.equal(mesh.scale.x,1.025);a.equal(received.pulso,1);v.setReducedMotion(true);v.update(.1);a.equal(mesh.scale.x,1);v.dispose();a.equal(scene.fog.density,.0035);
});
