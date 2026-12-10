const {test}=require('node:test');const a=require('node:assert/strict');
test('NPC: bases, música, saludo, golpe, huida/enfado, retorno y reset',async()=>{
 const m=await import('../src/npc.js');const tick=(s,n,e={})=>{for(let i=0;i<n;i++)s=m.npcStep(s,.1,e);return s;};
 for(const base of m.BASE_STATES){let s=m.npcInitial(2,base);a.equal(s.state,base);a.ok(m.npcClip(s));s=m.npcStep(s,.1,{bass:1,distance:0,enabled:true});a.equal(s.state,'reaccion_musica');a.equal(m.npcClip(s),'saludo_2');s=m.npcStep(s,.1,{bass:0,distance:0});a.equal(s.state,base);s=m.npcStep(s,0,{type:'greet'});a.equal(s.state,'saludo');a.equal(tick(s,36).state,base);a.deepEqual(m.npcStep(s,0,{type:'reset'}),m.npcInitial(2,base));}
 const results=new Set();for(let id=0;id<4;id++){let s=m.npcStep(m.npcInitial(id),0,{type:'hit'});a.equal(s.state,'golpeado');a.equal(s.mood,.65);s=tick(s,13);results.add(s.state);a.equal(tick(s,51).state,'caminando');}a.deepEqual([...results].sort(),['enfadado','huyendo']);
 for(const bad of [null,{}, {state:'roto'}])a.equal(m.npcStep(bad,.1),bad);
 const s=m.npcInitial();for(const dt of [-1,NaN,Infinity])a.equal(m.npcStep(s,dt),s);a.equal(m.npcStep(s,.1,null),s);
 for(const state of m.STATES)a.equal(typeof m.npcClip({...s,state}),'string');
});
test('música: umbrales, histéresis, distancia e inválidos',async()=>{
 const {musicReaction:r}=await import('../src/npc.js');a.equal(r(false,.28,0),true);a.equal(r(false,.27,0),false);a.equal(r(true,.2,0),true);a.equal(r(true,.16,0),false);a.equal(r(false,1,100),false);a.equal(r(true,1,0,false),false);
 for(const x of [NaN,Infinity,-1,undefined])a.equal(r(true,1,x),false);a.equal(r(true,NaN,0),false);
});
test('golpe/saludo: cono, alcance, objetivo más próximo y cooldown',async()=>{
 const m=await import('../src/npc.js'),p={x:0,z:0};const n=(x,z,id=0)=>({id,position:{x,z}});
 a.equal(m.interactionTarget(p,0,[n(0,1)]).id,0);a.equal(m.interactionTarget(p,0,[n(0,-1),n(0,1.6)]),null);
 for(const angle of [49,50])a.ok(m.interactionTarget(p,0,[n(Math.sin(angle*Math.PI/180),Math.cos(angle*Math.PI/180))]));
 a.equal(m.interactionTarget(p,0,[n(Math.sin(51*Math.PI/180),Math.cos(51*Math.PI/180))]),null);
 a.equal(m.interactionTarget(p,0,[n(0,1,1),n(0,.5,2)]).id,2);a.equal(m.interactionTarget(p,NaN,[]),null);
 a.equal(m.hitAllowed(0),true);a.equal(m.hitAllowed(.59,0),false);a.equal(m.hitAllowed(.6,0),true);a.equal(m.hitAllowed(NaN),false);
});
test('NPC: LOD máximo 14 a 45 m y ruta inmutable',async()=>{
 const m=await import('../src/npc.js');const n=Array.from({length:36},(_,id)=>({id,position:{x:id,z:0}}));a.equal(m.activeNPCs(n,{x:0,z:0}).length,20);a.deepEqual(m.activeNPCs(n,{x:100,z:0}),[]);a.deepEqual(m.activeNPCs(n,{x:NaN,z:0}),[]);
 const p=Object.freeze({x:0,z:0}),route=[{x:1,z:0},p];let r=m.waypointStep(p,route,0,1,10);a.equal(r.position.x,.1);a.equal(m.waypointStep(p,[],0,1,.1).position,p);
});
test('llave: proximidad, una vez, puertas y cofre simultáneos, reduced motion',async()=>{
 const m=await import('../src/key-state.js');const start=m.keyInitial();for(const d of [NaN,-1,3,Infinity])a.equal(m.turnKey(start,d),start);
 let s=m.turnKey(start,2);a.equal(s.unlocked,true);a.equal(m.turnKey(s,2),s);s=m.keyStep(s,.1,true);const angles=m.keyAngles(s);a.equal(angles.left,65*Math.PI/180);a.equal(angles.right,angles.left);a.ok(Math.abs(angles.hood-55*Math.PI/180)<1e-9);s=m.keyStep(s,.1,true,false);a.equal(m.keyAngles(s).hood,0);
});
test('vehículo: acelerar, frenar, retroceder, dirección, borde y pared fina',async()=>{
 const m=await import('../src/vehicle.js');const polygon=[{x:-50,z:-50},{x:50,z:-50},{x:50,z:50},{x:-50,z:50}];let s=m.vehicleInitial(0,0,0);
 for(let i=0;i<30;i++)s=m.vehicleStep(s,{forward:true},.1,polygon);a.ok(s.speed>5&&s.z<0);const speed=s.speed;s=m.vehicleStep(s,{back:true},.1,polygon);a.ok(s.speed<speed);
 for(let i=0;i<100;i++)s=m.vehicleStep(s,{handbrake:true},.1,polygon);a.equal(s.speed,0);
 s=m.vehicleInitial(0,0,0);for(let i=0;i<30;i++)s=m.vehicleStep(s,{back:true},.1,polygon);a.ok(s.z>0&&s.speed>=-5);
 const wall={type:'box',min:{x:-10,z:-5.001},max:{x:10,z:-5}};s=m.vehicleInitial(0,0,0);for(let i=0;i<200;i++)s=m.vehicleStep(s,{forward:true},.1,polygon,[wall]);a.equal(s.blocked,true);a.ok(s.z>=-2.84);
 s=m.vehicleInitial(0,0,0);for(let i=0;i<500;i++)s=m.vehicleStep(s,{forward:true},.1,polygon);a.equal(s.blocked,true);a.ok(s.z>=-47.84);
 a.equal(m.vehicleStep(s,{},NaN,polygon),s);a.equal(m.vehicleFits({...s,x:NaN},polygon),false);
 const turn=m.vehicleStep(m.vehicleInitial(0,0,0),{forward:true,left:true},.1,polygon);a.ok(turn.yaw>0);
});
test('NPC: tabla de interrupciones en todos los estados y reacción con semilla repetible',async()=>{
 const m=await import('../src/npc.js');
 for(const state of m.STATES){const s={...m.npcInitial(3),state};const hit=m.npcStep(s,0,{type:'hit'});a.equal(hit.state,'golpeado');a.deepEqual(m.npcStep(s,0,{type:'reset'}),m.npcInitial(3));const greet=m.npcStep(s,0,{type:'greet'});a.equal(greet.state,['golpeado','huyendo','enfadado'].includes(state)?state:'saludo');a.equal(m.npcStep(s,NaN),s);}
 const start=m.npcInitial(9);a.deepEqual(m.npcStep(start,0,{type:'hit'}),m.npcStep(start,0,{type:'hit'}));
});
