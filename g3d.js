/* =========================================================
   G3D — real-time 3D weapon & VFX layer for 仙逆·斩魔录
   Renders Daniel's Tripo GLB models (PBR + environment
   reflections) and bloom-lit effects, composited into the
   2D game canvas. Two passes per frame:
     1. models  (lit, tone-mapped, alpha)  -> normal blend
     2. effects (additive HDR + bloom)     -> 'lighter' blend
   ========================================================= */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const V3=(a,b,c)=>new THREE.Vector3(a,b,c);
const TAU=Math.PI*2, rnd=(a,b)=>a+Math.random()*(b-a);
const G={ready:false,failed:false,progress:0,onReady:null};
window.G3D=G;

/* ---------- model specs (model-space points measured from the GLBs) ---------- */
// tip/grip define the long axis (pivot at grip), face = side that should look at the camera
const SPEC={
 flame:   {file:'flame',wide:1.7,   tip:[-.38,.02,0], grip:[.10,.66,0], face:[0,0,1], s:52, col:0xff5a1a, el:'fire'},
 flame2:  {file:'flysword',wide:1.6,tip:[-.38,.02,0], grip:[.10,.72,0], face:[0,0,1], s:56, col:0xff7a1a, el:'fire'},
 frost:   {file:'frost',wide:1.7,   tip:[-.04,.03,.5],grip:[-.04,.03,-.26],face:[0,1,0],s:54, col:0x7fe0ff, el:'ice'},
 thunder: {file:'thunder',wide:1.6, tip:[-.44,.02,0], grip:[.16,.64,0], face:[0,0,1], s:50, col:0xa070ff, el:'thunder'},
 spear:   {file:'spear',wide:2.0,   tip:[.48,.98,0],  grip:[-.20,.30,0],face:[0,0,1], s:64, col:0xffcf60, el:'metal'},
 banner:  {file:'banner',glow:.45,  tip:[-.18,.98,0], grip:[-.18,.30,0],face:[0,0,1], s:56, col:0xb36bff, el:'soul', wave:'flag'},
 bagua:   {img:'w_bagua3d',tipDeg:0,grip:.5,metal:.75,glow:.4,   tip:[.5,.5,0],    grip:[0,.5,0],    face:[0,0,1], s:40, col:0xffd76a, el:'light'},
 firespear:{file:'firespear',tip:[.5,.97,0],grip:[-.2,.29,0],face:[0,0,1],s:64,wide:1.6,col:0xff6a2a,el:'fire'},
 frosthalberd:{file:'frosthalberd',tip:[.49,1,0],grip:[-.2,.3,0],face:[0,0,1],s:64,wide:1.6,col:0x9fe8ff,el:'ice'},
 javelin:{file:'javelin',tip:[.467,1,-.28],grip:[-.145,.35,.084],face:[.51,0,.86],s:58,wide:1.6,col:0xffd23c,el:'thunder'},
 soulbell:{file:'soulbell',tip:[0,1,0],grip:[0,.55,0],face:[0,0,1],s:48,col:0xb36bff,el:'soul',swingBell:1},
 vajra:{file:'vajra',tip:[0,1,0],grip:[0,.32,0],face:[0,0,1],s:54,wide:1.15,col:0xffd23c,el:'light'},
 gbell:{file:'gbell',tip:[0,1,0],grip:[0,.6,0],face:[0,0,1],s:44,col:0xffcf4a,el:'light',swingBell:1},
 palm:{img:'w_palm',tipDeg:-90,grip:.5,s:46,col:0xffcf4a,el:'light',fx:1},
 mantra:{img:'w_mantra',tipDeg:0,grip:.5,s:40,col:0xffd76a,el:'light',fx:1},
 dragonsoul:{img:'w_dragon',tipDeg:0,grip:.5,s:58,col:0x4fb8ff,el:'water',fx:1},
 twinaxe:{file:'twinaxe',tip:[-.02,.97,-.37],grip:[-.25,.15,.33],face:[0,-.65,-.75],s:54,col:0x7dffb4,el:'wind'},
 boomaxe:{file:'boomaxe',tip:[0,1,0],grip:[0,.5,0],face:[0,0,1],s:48,col:0x7dffb4,el:'wind'},
 galeaxe:{file:'galeaxe',tip:[0,1,0],grip:[-.1,.28,0],face:[0,0,1],s:68,col:0x9fffcf,el:'wind'},
 windfan:{file:'windfan',tip:[0,1,0],grip:[0,.08,0],face:[0,0,1],s:50,col:0x9fffcf,el:'wind'},
 skyaxe:{file:'skyaxe',tip:[0,1,0],grip:[0,.2,0],face:[0,0,1],s:62,col:0xffe58a,el:'wind'},
 swordqi:{img:'w_qi',tipDeg:0,grip:.5,s:52,col:0x7fe8ff,el:'wind',fx:1},
 swordrain:{file:'dagger',tip:[0,.02,0],grip:[0,.70,0],face:[0,0,1],s:46,col:0xcfefff,el:'metal',wide:1.4},
 gourd:{file:'revive',tip:[0,1,0],grip:[0,.5,0],face:[0,0,1],s:46,col:0x8a5cff,el:'soul'},
 beads:{beads:1,file:'beads',tip:[.45,.1,0],grip:[0,.1,0],face:[0,1,0],s:40,col:0xffb060,el:'light'},
 talisman:{file:'talisman',glow:.6,tip:[0,1,0],      grip:[0,.5,0],    face:[0,0,1], s:36, col:0xffe55c, el:'thunder', wave:'paper'},
 flysword:{file:'dagger',  tip:[0,.02,0],    grip:[0,.70,0],   face:[0,0,1], s:44, col:0xbfefff, el:'metal'},
 flyone:  {file:'dagger',wide:1.8,  tip:[0,.02,0],    grip:[0,.70,0],   face:[0,0,1], s:42, col:0xbfefff, el:'metal', split:1},
 // treasures (display only)
 seal:{file:'chest',face:[0,0,1]}, bracer:{file:'quiver',face:[0,0,1]}, core:{file:'core',face:[0,0,1]}, pearl:{file:'pearl',face:[0,0,1]},
 taiji:{file:'taiji',face:[0,1,0]}, altar:{file:'altar',face:[0,0,1]}, wind:{file:'wind',face:[0,0,1]}, shell:{file:'shell',face:[0,0,1]},
 fortune:{file:'fortune',face:[0,0,1]}, demonheart:{file:'demonheart',face:[0,0,1]}, revive:{file:'revive',face:[0,0,1]}, swordheart:{file:'swordheart',face:[0,0,1]},
};
G.WEAPON_KEY=(id,t)=>id==='flame'&&t>=3?'flame2':id;
G.ITEM_KEY={seal:'seal',bracer:'bracer',core:'core',pearl:'pearl',taiji:'taiji',altar:'altar',wind:'wind',shell:'shell',fortune:'fortune',revive:'revive',swordheart:'swordheart',demonheart:'demonheart'};
G.hasModel=k=>!!(G.ready&&BASE[k]);
G.has=k=>!!(G.ready&&(BASE[k]||(SPEC[k]&&(SPEC[k].img||SPEC[k].beads))));

let R,cam,mScene,fScene,pScene,pCam,pr=1,W=1,H=1;
const BASE={};          // key -> {group (baked, pivoted), geo list}
const uTime={value:0};

/* ---------- textures generated in code ---------- */
function radialTex(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const gr=g.createRadialGradient(64,64,0,64,64,64);
 gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(c);return t}
function baguaTex(){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.translate(128,128);g.strokeStyle='#fff';g.fillStyle='#fff';g.lineWidth=5;
 g.beginPath();for(let i=0;i<=8;i++){const a=i/8*TAU+Math.PI/8;g.lineTo(Math.cos(a)*118,Math.sin(a)*118)}g.stroke();
 g.lineWidth=3;g.beginPath();g.arc(0,0,62,0,TAU);g.stroke();
 const tri=['111','110','101','100','011','010','001','000'];
 tri.forEach((t,i)=>{g.save();g.rotate(i/8*TAU);for(let k=0;k<3;k++){const y=-80-k*11;if(t[k]==='1')g.fillRect(-20,y,40,6);else{g.fillRect(-20,y,16,6);g.fillRect(4,y,16,6)}}g.restore()});
 // yin yang
 g.beginPath();g.arc(0,0,40,-Math.PI/2,Math.PI/2);g.arc(0,20,20,Math.PI/2,-Math.PI/2,true);g.arc(0,-20,20,Math.PI/2,-Math.PI/2);g.fill();
 return new THREE.CanvasTexture(c)}
let TEX_GLOW,TEX_BAGUA;const TEXC={};
function TEX(name){if(TEXC[name])return TEXC[name];const t=new THREE.TextureLoader().load('assets/'+name+'.webp',tx=>{tx.needsUpdate=true;const p=TEXP[name];if(p)p.forEach(f=>f(tx))});t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;TEXC[name]=t;return t}
const TEXP={};
const fxMat=(name,col)=>new THREE.ShaderMaterial({uniforms:{uTex:{value:TEX(name)},uCol:{value:new THREE.Color(col||0xffffff)},uA:{value:1}},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`uniform sampler2D uTex;uniform vec3 uCol;uniform float uA;varying vec2 vUv;void main(){vec3 c=texture2D(uTex,vUv).rgb;gl_FragColor=vec4(c*uCol*uA*1.25,1.0);}`});

/* ---------- load & prepare ---------- */
function bakeScene(scene){
 // flatten all meshes into model space as float geometry (removes meshopt quantisation transforms)
 scene.updateMatrixWorld(true);const out=new THREE.Group();
 scene.traverse(o=>{if(!o.isMesh)return;const g0=o.geometry,g=new THREE.BufferGeometry();
  for(const name of ['position','normal','uv']){const a=g0.attributes[name];if(!a)continue;const n=a.itemSize,arr=new Float32Array(a.count*n);
   for(let i=0;i<a.count;i++){arr[i*n]=a.getX(i);if(n>1)arr[i*n+1]=a.getY(i);if(n>2)arr[i*n+2]=a.getZ(i)}g.setAttribute(name,new THREE.BufferAttribute(arr,n))}
  if(g0.index)g.setIndex(g0.index.clone());
  g.applyMatrix4(o.matrixWorld);if(!g.attributes.normal)g.computeVertexNormals();
  const m=new THREE.Mesh(g,o.material);out.add(m)});
 return out}
function splitMiddle(group){ // keep only the middle sword of the 3-sword set
 const src=group.children[0].geometry,pos=src.attributes.position,idx=src.index.array,keep=[];
 for(let i=0;i<idx.length;i+=3){const x=(pos.getX(idx[i])+pos.getX(idx[i+1])+pos.getX(idx[i+2]))/3;if(Math.abs(x)<.075)keep.push(idx[i],idx[i+1],idx[i+2])}
 const g=src.clone();g.setIndex(keep);const out=new THREE.Group();out.add(new THREE.Mesh(g,group.children[0].material));return out}
function basisFor(spec){
 const tip=V3(...(spec.tip||[1,.5,0])),grip=V3(...(spec.grip||[0,.5,0])),face=V3(...spec.face).normalize();
 const X=tip.clone().sub(grip).normalize();const Z=face.clone().sub(X.clone().multiplyScalar(face.dot(X))).normalize();const Y=new THREE.Vector3().crossVectors(Z,X);
 const m=new THREE.Matrix4().makeBasis(X,Y,Z).transpose();return{q:new THREE.Quaternion().setFromRotationMatrix(m),grip,len:tip.distanceTo(grip)}}
function injectWave(mat,kind){
 mat.onBeforeCompile=sh=>{sh.uniforms.uTime=uTime;sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+waveGLSL(kind))};
 mat.customProgramCacheKey=()=>'wave_'+kind}
function waveGLSL(kind){
 if(kind==='flag')return `{float fx=clamp((position.x+0.12)/0.45,0.,1.);float fy=step(0.28,position.y);
  transformed.z+=sin(uTime*6.0+position.x*13.0+position.y*5.0)*0.065*fx*fy;transformed.y+=sin(uTime*4.0+position.x*9.0)*0.018*fx*fy;}`;
 if(kind==='paper')return `{float fy=clamp(position.y,0.,1.);transformed.z+=sin(uTime*7.0+position.y*7.0)*0.05*fy*fy;}`;
 return '';}

async function init(){
 try{
  R=new THREE.WebGLRenderer({antialias:true,alpha:true,premultipliedAlpha:true,powerPreference:'high-performance'});
 }catch(e){G.failed=true;return}
 pr=Math.min(1.5,window.devicePixelRatio||1);R.setPixelRatio(pr);
 R.outputColorSpace=THREE.SRGBColorSpace;R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.15;
 TEX_GLOW=radialTex();TEX_BAGUA=baguaTex();
 const pm=new THREE.PMREMGenerator(R);const env=pm.fromScene(new RoomEnvironment(),0.04).texture;
 mScene=new THREE.Scene();mScene.environment=env;mScene.environmentIntensity=.95;
 const key=new THREE.DirectionalLight(0xfff4e0,2.4);key.position.set(-.6,1,1.4);mScene.add(key);
 const rim=new THREE.DirectionalLight(0x9fc4ff,1.2);rim.position.set(.8,-.4,.6);mScene.add(rim);
 mScene.add(new THREE.HemisphereLight(0xffffff,0x303040,.55));
 fScene=new THREE.Scene();
 cam=new THREE.OrthographicCamera(0,1,0,-1,1,6000);cam.position.z=3000;
 // preview scene
 pScene=new THREE.Scene();pScene.environment=env;const k2=key.clone();pScene.add(k2,rim.clone(),new THREE.HemisphereLight(0xffffff,0x303040,.6));
 pCam=new THREE.PerspectiveCamera(30,1,.1,20);pCam.position.set(0,.15,3.2);pCam.lookAt(0,0,0);
 // (no post-processing: a low-res second pass gives the glow and works on every GPU incl. iPhone Safari)
 resize();addEventListener('resize',resize);
 initParticles();
 // load models
 const L=new GLTFLoader();L.setMeshoptDecoder(MeshoptDecoder);
 const files=[...new Set(Object.values(SPEC).map(s=>s.file).filter(Boolean))];let done=0;const raw={};
 await Promise.all(files.map(f=>fetch('models/'+f+'.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.text()}).then(t=>L.parseAsync(t,'models/')).then(g=>{raw[f]=bakeScene(g.scene);G.progress=++done/files.length}).catch(e=>{console.warn('model',f,e)})));
 for(const k in SPEC){const s=SPEC[k];let grp=raw[s.file];if(!grp)continue;if(s.split)grp=splitMiddle(grp);
  if(s.wave){grp=grp.clone();grp.children.forEach(m=>{m.material=m.material.clone();injectWave(m.material,s.wave)})}
  try{BASE[k]={grp,spec:s,basis:basisFor(s)}}catch(e){console.warn('spec',k,e)}}
 if(raw.beads){try{BEAD=extractBeads(raw.beads)}catch(e){console.warn('beads',e)}}
 // warm-up compile
 R.compile(mScene,cam);
 G.ready=true;if(G.onReady)G.onReady();
}
function resize(){W=innerWidth;H=innerHeight;R.setSize(W,H,false)}

/* ---------- instances ---------- */
const rimMat=(col,kind)=>new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(col)},uI:{value:1},uTime},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,
 vertexShader:`uniform float uTime;varying float vF;void main(){vec3 transformed=position;${kind?waveGLSL(kind):''}vec3 n=normalize(normalMatrix*normal);vF=pow(1.0-abs(n.z),2.2);gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.0);}`,
 fragmentShader:`uniform vec3 uCol;uniform float uI;varying float vF;void main(){gl_FragColor=vec4(uCol*(0.03+vF*0.75)*uI,1.0);}`});
function makeBillboard(key,s,withGlow){
 const outer=new THREE.Group();outer.rotation.order='ZYX';const shift=new THREE.Group(),inner=new THREE.Group();
 const tex=TEX(s.img);let mat;
 if(s.fx){mat=fxMat(s.img,s.col);mat.uniforms.uA.value=.9}
 else mat=new THREE.MeshStandardMaterial({map:tex,transparent:true,alphaTest:.35,metalness:s.metal||.35,roughness:.42,side:THREE.DoubleSide,emissive:new THREE.Color(0)});
 const plane=new THREE.Mesh(new THREE.PlaneGeometry(1,1),mat);
 const fit=tx=>{const im=tx.image;if(!im||!im.width)return;const asp=im.width/im.height;plane.scale.set(asp>=1?1:asp,asp>=1?1/asp:1,1)};fit(tex);(TEXP[s.img]=TEXP[s.img]||[]).push(fit);
 inner.rotation.z=(s.tipDeg||0)*Math.PI/180;inner.add(plane);
 shift.position.x=(0.5-(s.grip??.5));shift.add(inner);outer.add(shift);outer.scale.setScalar(s.s||50);
 (s.fx?fScene:mScene).add(outer);
 const inst={key,spec:s,outer,model:plane,len:(s.s||50)*(1-(s.grip??.5)),mats:s.fx?[]:[mat],bill:1};
 if(withGlow){const go=new THREE.Group();const sp=new THREE.Mesh(new THREE.PlaneGeometry(1.6,1.6),new THREE.ShaderMaterial({uniforms:{uTex:{value:TEX_GLOW},uCol:{value:new THREE.Color(s.col||0xffffff)},uI:{value:1}},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`uniform sampler2D uTex;uniform vec3 uCol;uniform float uI;varying vec2 vUv;void main(){float a=texture2D(uTex,vUv).a;gl_FragColor=vec4(uCol*a*a*uI*.3,1.0);}`}));
  go.add(sp);fScene.add(go);inst.glow=go;inst.glowMat=sp.material}
 return inst}
let BEAD=null;
function extractBeads(grp){ // cut one round bead + the guru bead/tassel out of Daniel's Tripo mala
 const mesh=grp.children[0],g=mesh.geometry,P=g.attributes.position,idx=g.index.array,v=new THREE.Vector3();
 let c=V3(0,.1,-.39);for(let it=0;it<3;it++){const s=V3(0,0,0);let n=0;for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);if(v.distanceTo(c)<.1){s.add(v);n++}}if(n)c=s.multiplyScalar(1/n)}
 let rad=0;const sel=(test)=>{const keep=[];for(let t=0;t<idx.length;t+=3){let ok=true;for(let j=0;j<3;j++){v.fromBufferAttribute(P,idx[t+j]);if(!test(v)){ok=false;break}}if(ok)keep.push(idx[t],idx[t+1],idx[t+2])}return keep};
 const k1=sel(p=>p.distanceTo(c)<.105);for(const i of k1){v.fromBufferAttribute(P,i);rad=Math.max(rad,v.distanceTo(c))}
 const mk=(keep,cen,sc)=>{const gg=g.clone();gg.setIndex(keep);gg.translate(-cen.x,-cen.y,-cen.z);gg.scale(sc,sc,sc);return gg};
 const bead=mk(k1,c,1/Math.max(.05,rad));
 const k2=sel(p=>p.z>.29);const bb=new THREE.Box3();for(const i of k2){v.fromBufferAttribute(P,i);bb.expandByPoint(v)}const cc=bb.getCenter(V3());
 const guru=mk(k2,V3(cc.x,cc.y,bb.min.z+.1),1/Math.max(.05,rad));guru.rotateX(Math.PI/2);
 return{bead,guru,mat:mesh.material}}
function makeBeads(s){const outer=new THREE.Group();const beads=[];const wood=new THREE.MeshPhysicalMaterial({color:0x5a2210,roughness:.28,metalness:0,clearcoat:1,clearcoatRoughness:.15,emissive:new THREE.Color(0)});
 const gold=new THREE.MeshStandardMaterial({color:0xffc24a,metalness:1,roughness:.25,emissive:new THREE.Color(0)});const geo=new THREE.SphereGeometry(1,20,14);
 let mats=[wood,gold];if(BEAD){const wm=BEAD.mat.clone();wm.emissive=new THREE.Color(0);wm.roughness=.35;mats=[wm];
  for(let i=0;i<8;i++){const m=new THREE.Mesh(i===0?BEAD.guru:BEAD.bead,wm);m.visible=false;outer.add(m);beads.push(m)}}
 else for(let i=0;i<8;i++){const m=new THREE.Mesh(geo,i===0?gold:wood);m.visible=false;outer.add(m);beads.push(m)}mScene.add(outer);
 const glow=new THREE.Group();const gs=[];for(let i=0;i<8;i++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:TEX_GLOW,color:new THREE.Color(0xffb060).multiplyScalar(1.1),blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false}));sp.visible=false;glow.add(sp);gs.push(sp)}fScene.add(glow);
 return{key:'beads',spec:s,outer,beads,glowSprites:gs,glow,glowMat:{uniforms:{uI:{value:1}}},mats,len:20,isBeads:1}}
function makeInstance(key,withGlow){
 const sp0=SPEC[key];if(sp0&&sp0.img)return makeBillboard(key,sp0,withGlow);if(sp0&&sp0.beads)return makeBeads(sp0);
 const b=BASE[key];if(!b)return null;const s=b.spec;
 const outer=new THREE.Group();outer.rotation.order='ZYX';const inner=new THREE.Group();const model=b.grp.clone();
 model.children.forEach(m=>{m.material=m.material.clone();if(s.wave)injectWave(m.material,s.wave)});
 model.position.copy(b.basis.grip).multiplyScalar(-1);inner.quaternion.copy(b.basis.q);inner.add(model);outer.add(inner);outer.scale.set(s.s||50,(s.s||50)*(s.wide||1),(s.s||50)*(s.wide||1));
 const inst={key,spec:s,outer,model,len:b.basis.len*(s.s||50),mats:[]};model.children.forEach(m=>inst.mats.push(m.material));
 mScene.add(outer);
 if(withGlow){const go=new THREE.Group();go.rotation.order='ZYX';const gi=new THREE.Group();const gm=b.grp.clone();const mat=rimMat(s.col,s.wave);
  gm.children.forEach(m=>m.material=mat);gm.position.copy(model.position);gi.quaternion.copy(inner.quaternion);gi.add(gm);go.add(gi);fScene.add(go);inst.glow=go;inst.glowMat=mat}
 return inst}
function killInstance(i){if(!i)return;mScene.remove(i.outer);fScene.remove(i.outer);if(i.glow)fScene.remove(i.glow);if(i.trail)i.trail.dispose()}
function placeInst(i,x,y,ang,twist,scale,z){
 if(i.bill)twist=(twist||0)*.35;
 i.outer.position.set(x,-y,z||0);i.outer.rotation.set(twist||0,0,-ang);const sc=(i.spec.s||50)*(scale||1);i.outer.scale.set(sc,sc*(i.spec.wide||1),sc*(i.spec.wide||1));
 if(i.glow){i.glow.position.copy(i.outer.position);if(i.bill){i.glow.scale.setScalar(sc)}else{i.glow.rotation.copy(i.outer.rotation);i.glow.scale.copy(i.outer.scale)}}}

/* ---------- ribbons (weapon trails) ---------- */
class Ribbon{
 constructor(col,max=26,life=.2,taper=0){this.max=max;this.life=life;this.pts=[];this.taper=taper;
  const g=new THREE.BufferGeometry();this.pos=new Float32Array(max*2*3);this.a=new Float32Array(max*2);this.v=new Float32Array(max*2);
  g.setAttribute('position',new THREE.BufferAttribute(this.pos,3));g.setAttribute('aA',new THREE.BufferAttribute(this.a,1));g.setAttribute('aV',new THREE.BufferAttribute(this.v,1));
  const idx=[];for(let i=0;i<max-1;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}g.setIndex(idx);
  this.mat=new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(col)}},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
   vertexShader:`attribute float aA;attribute float aV;varying float vA;varying float vV;void main(){vA=aA;vV=aV;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
   fragmentShader:`uniform vec3 uCol;varying float vA;varying float vV;void main(){float edge=smoothstep(0.0,0.35,vV)*(0.55+0.45*vV);vec3 c=mix(uCol*1.5,vec3(1.9),pow(vV,4.0));gl_FragColor=vec4(c*vA*edge,1.0);}`});
  this.mesh=new THREE.Mesh(g,this.mat);this.mesh.frustumCulled=false;this.g=g;fScene.add(this.mesh)}
 push(ax,ay,bx,by,t){this.pts.unshift({ax,ay,bx,by,t});if(this.pts.length>this.max)this.pts.pop()}
 update(now){while(this.pts.length&&now-this.pts[this.pts.length-1].t>this.life)this.pts.pop();
  const n=this.pts.length;for(let i=0;i<this.max;i++){const p=this.pts[Math.min(i,n-1)];const k=i*2;
   if(!p){this.a[k]=this.a[k+1]=0;continue}
   let age=1-(now-p.t)/this.life;age=Math.max(0,age)*(i<n?1:0);
   let ax=p.ax,ay=p.ay,bx=p.bx,by=p.by;if(this.taper){const f=1-i/this.max;const mx=(p.ax+p.bx)/2,my=(p.ay+p.by)/2;ax=mx+(p.ax-mx)*f;ay=my+(p.ay-my)*f;bx=mx+(p.bx-mx)*f;by=my+(p.by-my)*f;}
   this.pos[k*3]=ax;this.pos[k*3+1]=-ay;this.pos[k*3+2]=0;this.pos[k*3+3]=bx;this.pos[k*3+4]=-by;this.pos[k*3+5]=0;
   this.a[k]=this.a[k+1]=age*age;this.v[k]=0;this.v[k+1]=1}
  this.g.attributes.position.needsUpdate=true;this.g.attributes.aA.needsUpdate=true;this.g.attributes.aV.needsUpdate=true;
  this.mesh.visible=n>1}
 dispose(){fScene.remove(this.mesh);this.g.dispose();this.mat.dispose()}
}

/* ---------- GPU-ish particles ---------- */
const PMAX=3500;let pGeo,pPos,pCol,pSize,pAlpha,pts=[];
function initParticles(){
 pGeo=new THREE.BufferGeometry();pPos=new Float32Array(PMAX*3);pCol=new Float32Array(PMAX*3);pSize=new Float32Array(PMAX);pAlpha=new Float32Array(PMAX);
 pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));pGeo.setAttribute('color',new THREE.BufferAttribute(pCol,3));
 pGeo.setAttribute('aSize',new THREE.BufferAttribute(pSize,1));pGeo.setAttribute('aAlpha',new THREE.BufferAttribute(pAlpha,1));
 const mat=new THREE.ShaderMaterial({uniforms:{uScale:{value:1},uTex:{value:TEX_GLOW}},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,vertexColors:true,
  vertexShader:`uniform float uScale;attribute float aSize;attribute float aAlpha;varying vec3 vC;varying float vA;void main(){vC=color;vA=aAlpha;gl_PointSize=aSize*uScale;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`uniform sampler2D uTex;varying vec3 vC;varying float vA;void main(){float t=texture2D(uTex,gl_PointCoord).a;gl_FragColor=vec4(vC*t*vA*0.75,1.0);}`});
 const P=new THREE.Points(pGeo,mat);P.frustumCulled=false;fScene.add(P);G._pmat=mat}
const _c=new THREE.Color();
G.particle=(x,y,col,vx,vy,life,size,o)=>{if(!G.ready)return;if(pts.length>=PMAX)pts.shift();_c.set(col);const hdr=Math.min(1.8,(o&&o.hdr)||1.4);
 pts.push({x,y,vx,vy,life,max:life,size,r:_c.r*hdr,g:_c.g*hdr,b:_c.b*hdr,grav:(o&&o.g)||0,drag:(o&&o.drag!==undefined)?o.drag:3,grow:(o&&o.grow)||0})};
G.burst=(x,y,col,n,spd,life,size,o)=>{for(let i=0;i<n;i++){const a=Math.random()*TAU,s=spd*rnd(.3,1);G.particle(x,y,Array.isArray(col)?col[i%col.length]:col,Math.cos(a)*s,Math.sin(a)*s,life*rnd(.6,1.2),size*rnd(.6,1.3),o)}};
function updateParticles(dt){
 let n=0;for(let i=0;i<pts.length;i++){const p=pts[i];p.life-=dt;if(p.life<=0)continue;const d=Math.pow(1/(1+p.drag),dt*3);p.vx*=d;p.vy*=d;p.vy+=p.grav*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.size+=p.grow*dt;
  const k=p.life/p.max;pPos[n*3]=p.x;pPos[n*3+1]=-p.y;pPos[n*3+2]=0;pCol[n*3]=p.r;pCol[n*3+1]=p.g;pCol[n*3+2]=p.b;pSize[n]=p.size*2;pAlpha[n]=k<.3?k/.3:1;pts[n]=p;n++}
 pts.length=n;pGeo.setDrawRange(0,n);for(const k of ['position','color','aSize','aAlpha'])pGeo.attributes[k].needsUpdate=true}

/* ---------- one-shot effects ---------- */
const FX=[];
function arcGeo(seg=40){const g=new THREE.BufferGeometry(),p=[],u=[],idx=[];for(let i=0;i<=seg;i++)for(let j=0;j<2;j++){p.push(0,0,0);u.push(i/seg,j)}
 for(let i=0;i<seg;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));g.setIndex(idx);return g}
const ARC_GEO=arcGeo();
const crescentMat=()=>new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color()},uK:{value:0},uArc:{value:2},uR0:{value:.74},uType:{value:0},uTime},
 transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
 vertexShader:`uniform float uArc;uniform float uR0;uniform float uK;varying vec2 vUv;void main(){vUv=uv;float a=(uv.x-0.5)*uArc;float th=1.0-uv.x;float r=mix(uR0+0.25*th,1.0,uv.y);vec3 p=vec3(cos(a)*r,sin(a)*r,0.0);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
 fragmentShader:`uniform vec3 uCol;uniform float uK;uniform float uType;uniform float uTime;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  void main(){float sweep=smoothstep(uK*1.4-0.55,uK*1.4,vUv.x)*(1.0-smoothstep(uK*1.4,uK*1.4+0.02,vUv.x));
   float reveal=step(vUv.x,uK*1.4+0.02);float fade=1.0-smoothstep(0.55,1.0,uK);
   float edge=pow(vUv.y,3.0);float body=smoothstep(0.45,1.0,vUv.y)*(1.0-vUv.x*0.6);
   float n=1.0;if(uType>0.5&&uType<1.5){n=0.6+0.8*h(floor(vec2(vUv.x*30.0,vUv.y*6.0+uTime*20.0)));} if(uType>1.5){n=0.5+step(0.6,h(floor(vec2(vUv.x*50.0,uTime*30.0))))*1.5;}
   vec3 c=uCol*0.75*body*n+vec3(1.1)*edge*sweep+uCol*edge*0.7;
   gl_FragColor=vec4(c*reveal*fade,1.0);}`});
G.slash=(x,y,dir,r,arc,el,col)=>{if(!G.ready)return;const m=new THREE.Mesh(ARC_GEO,crescentMat());m.frustumCulled=false;m.position.set(x,-y,0);m.rotation.z=-dir;m.scale.setScalar(r);
 m.material.uniforms.uCol.value.set(col);m.material.uniforms.uArc.value=arc;m.material.uniforms.uType.value=el==='fire'?1:el==='thunder'?2:0;fScene.add(m);FX.push({m,t:0,life:.26,k:'arc'});
 const cx=x+Math.cos(dir)*r*.75,cy=y+Math.sin(dir)*r*.75;
 if(el==='fire'){for(let i=0;i<14;i++){const a=dir+rnd(-arc/2,arc/2),rr=r*rnd(.55,1);G.particle(x+Math.cos(a)*rr,y+Math.sin(a)*rr,i%3?'#ff6a1a':'#ffd36b',Math.cos(a)*rnd(20,90),-rnd(30,140),rnd(.35,.8),rnd(3,7),{g:-60,drag:2,hdr:2.6})}}
 else if(el==='ice'){for(let i=0;i<12;i++){const a=dir+rnd(-arc/2,arc/2),rr=r*rnd(.6,1);G.particle(x+Math.cos(a)*rr,y+Math.sin(a)*rr,i%2?'#bff4ff':'#ffffff',Math.cos(a)*rnd(60,200),Math.sin(a)*rnd(60,200),rnd(.3,.6),rnd(2,4),{drag:4,g:120})}}
 else if(el==='thunder'){for(let i=0;i<3;i++){const a=dir+rnd(-arc/2,arc/2);const pts=[{x:x+Math.cos(a)*r*.4,y:y+Math.sin(a)*r*.4},{x:x+Math.cos(a)*r*1.1,y:y+Math.sin(a)*r*1.1}];G.bolt(pts,col,.15,3)}
  G.burst(cx,cy,['#d9c2ff','#ffffff'],8,220,.3,2.5)}
};
G.thrust=(x,y,dir,len,w,col)=>{if(!G.ready)return;
 const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(col)},uK:{value:0}},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`uniform vec3 uCol;uniform float uK;varying vec2 vUv;void main(){float w=1.0-abs(vUv.y-0.5)*2.0;float x=vUv.x;float shape=step(abs(vUv.y-0.5)*2.0,1.0-pow(x,3.0)*0.0)*pow(w,1.5+ (1.0-x)*3.0);
   float len=smoothstep(0.0,0.15,x)*(0.4+x*0.6);float fade=1.0-uK;vec3 c=mix(uCol*1.4,vec3(2.0),pow(w,6.0));gl_FragColor=vec4(c*shape*len*fade*fade,1.0);}`}));
 m.geometry.translate(.5,0,0);m.position.set(x,-y,0);m.rotation.z=-dir;m.scale.set(len,w*1.6,1);fScene.add(m);FX.push({m,t:0,life:.28,k:'thrust',len});
 // dragon-wind rings along the thrust
 for(let i=0;i<3;i++){const d=len*(.35+i*.25);ringFx(x+Math.cos(dir)*d,y+Math.sin(dir)*d,w*(1.3-i*.25),col,.28+i*.05,dir,.35)}
 G.burst(x+Math.cos(dir)*len,y+Math.sin(dir)*len,['#fff3c0','#ffcf60'],12,200,.3,3)};
function ringFx(x,y,r,col,life,rotDir,squash){const m=new THREE.Mesh(new THREE.RingGeometry(.82,1,48),new THREE.MeshBasicMaterial({color:new THREE.Color(col).multiplyScalar(1.3),transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending}));
 m.position.set(x,-y,0);if(rotDir!==undefined){m.rotation.z=-rotDir;m.scale.set(r*(squash||.35),r,1)}else m.scale.set(r,r*.6,1);fScene.add(m);FX.push({m,t:0,life,k:'ring',r,sq:rotDir!==undefined})}
G.ring=(x,y,r,col,life)=>{if(G.ready)ringFx(x,y,r,col,life||.5)};
G.bolt=(pts,col,life,width)=>{if(!G.ready||pts.length<2)return;const m=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(col)},uA:{value:1}},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
  vertexShader:`varying float vV;attribute float aV;void main(){vV=aV;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`uniform vec3 uCol;uniform float uA;varying float vV;void main(){float w=1.0-abs(vV-0.5)*2.0;vec3 c=mix(uCol*1.6,vec3(2.2),pow(w,3.0));gl_FragColor=vec4(c*w*uA,1.0);}`}));
 m.frustumCulled=false;fScene.add(m);const f={m,t:0,life:life||.22,k:'bolt',pts,width:width||5};buildBolt(f);FX.push(f)};
function buildBolt(f){const P=[],V=[],I=[];let vi=0;
 for(let s=0;s<f.pts.length-1;s++){const a=f.pts[s],b=f.pts[s+1];const n=Math.max(3,Math.round(Math.hypot(b.x-a.x,b.y-a.y)/18));let px=a.x,py=a.y;
  for(let i=1;i<=n;i++){const t=i/n;let x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;if(i<n){x+=rnd(-11,11);y+=rnd(-11,11)}
   const dx=x-px,dy=y-py,l=Math.hypot(dx,dy)||1,nx=-dy/l*f.width,ny=dx/l*f.width;
   P.push(px+nx,-(py+ny),0,px-nx,-(py-ny),0,x+nx,-(y+ny),0,x-nx,-(y-ny),0);V.push(0,1,0,1);I.push(vi,vi+1,vi+2,vi+1,vi+3,vi+2);vi+=4;
   if(Math.random()<.18){const bx=x+rnd(-30,30),by=y+rnd(-30,30),w2=f.width*.5;const dx2=bx-x,dy2=by-y,l2=Math.hypot(dx2,dy2)||1;const nx2=-dy2/l2*w2,ny2=dx2/l2*w2;
    P.push(x+nx2,-(y+ny2),0,x-nx2,-(y-ny2),0,bx+nx2,-(by+ny2),0,bx-nx2,-(by-ny2),0);V.push(0,1,0,1);I.push(vi,vi+1,vi+2,vi+1,vi+3,vi+2);vi+=4}
   px=x;py=y}}
 const g=f.m.geometry;g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('aV',new THREE.Float32BufferAttribute(V,1));g.setIndex(I);g.computeBoundingSphere()}
G.strike=(x,y,r,col)=>{if(!G.ready)return;
 const top=y-520;const pts=[{x:x+rnd(-40,40),y:top},{x:x+rnd(-25,25),y:y-300},{x:x+rnd(-15,15),y:y-120},{x,y}];G.bolt(pts,col,.32,9);
 G.bolt([{x:x+rnd(-60,60),y:top},{x:x+rnd(-20,20),y:y-200},{x,y}],'#ffffff',.2,4);
 const fl=new THREE.Sprite(new THREE.SpriteMaterial({map:TEX_GLOW,color:new THREE.Color(col).multiplyScalar(1.4),blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false}));
 fl.position.set(x,-y,0);fl.scale.set(r*2,r*1.4,1);fScene.add(fl);FX.push({m:fl,t:0,life:.35,k:'flash',r});
 ringFx(x,y,r,col,.4);ringFx(x,y,r*.6,'#ffffff',.3);
 G.burst(x,y,['#fff6a0','#ffe55c','#ffffff'],18,300,.45,3,{drag:3})};
G.flash=(x,y,r,col,life)=>{if(!G.ready)return;const fl=new THREE.Sprite(new THREE.SpriteMaterial({map:TEX_GLOW,color:new THREE.Color(col).multiplyScalar(1.3),blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false}));
 fl.position.set(x,-y,0);fl.scale.set(r*1.6,r*1.6,1);fScene.add(fl);FX.push({m:fl,t:0,life:life||.25,k:'flash',r})};
function updateFx(dt){for(let i=FX.length-1;i>=0;i--){const f=FX[i];f.t+=dt;const k=f.t/f.life;
  if(k>=1){fScene.remove(f.m);if(f.m.geometry!==ARC_GEO&&!f.m.isSprite)f.m.geometry.dispose();f.m.material.dispose();FX.splice(i,1);continue}
  if(f.k==='arc')f.m.material.uniforms.uK.value=k;
  else if(f.k==='thrust')f.m.material.uniforms.uK.value=k;
  else if(f.k==='ring'){const s=f.r*(.4+k*.8);if(f.sq){f.m.scale.set(s*.35,s,1)}else f.m.scale.set(s,s*.6,1);f.m.material.opacity=1-k}
  else if(f.k==='bolt'){f.m.material.uniforms.uA.value=(1-k)*(Math.random()<.25?.4:1);if(Math.random()<.35)buildBolt(f)}
  else if(f.k==='flash'){f.m.material.opacity=1-k;const s=1+k*.4;f.m.scale.set(f.r*2*s,f.r*1.4*s,1)}
 }}

/* ---------- per-frame sync with the 2D game ---------- */
const wInst=new Map(),bInst=new Map();let lastT=0,beamMesh=null,beamRing=null;
const easeOut=k=>1-(1-k)*(1-k);let R2=null;
function beamMat(){return new THREE.ShaderMaterial({uniforms:{uCol:{value:new THREE.Color(0xffd76a)},uTime,uA:{value:1}},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`uniform vec3 uCol;uniform float uTime;uniform float uA;varying vec2 vUv;void main(){float y=abs(vUv.y-0.5)*2.0;float core=exp(-y*y*40.0);float glow=exp(-y*y*9.0);
  float flow=0.6+0.4*sin(vUv.x*60.0-uTime*40.0)*sin(vUv.x*13.0-uTime*17.0);float tip=smoothstep(1.0,0.9,vUv.x);float st=smoothstep(0.0,0.04,vUv.x);
  vec3 c=vec3(1.5)*core+uCol*0.9*glow*flow;gl_FragColor=vec4(c*tip*st*uA,1.0);}`})}
G.frame=(S)=>{try{frameImpl(S)}catch(e){if(!G._fe){G._fe=1;console.error('G3D frame',e)}}};
function frameImpl(S){
 if(!G.ready)return;const dt=Math.min(.05,S.time-lastT||0.016);lastT=S.time;uTime.value=S.time%600;
 const vw=S.W/S.zoom,vh=S.H/S.zoom;cam.left=S.camx;cam.right=S.camx+vw;cam.top=-S.camy;cam.bottom=-S.camy-vh;cam.updateProjectionMatrix();
 G._pmat.uniforms.uScale.value=S.zoom*pr;
 // weapons
 const seen=new Set();const P=S.P;
 (S.weapons||[]).forEach((w,i)=>{
  const key=G.WEAPON_KEY(w.id,w.t);let I=wInst.get(w);if(I&&I.key!==key){killInstance(I);I=null}
  if(!I){I=makeInstance(key,true);if(!I)return;wInst.set(w,I);const sp=I.spec;if(['melee','thrust','bolt','spin','smash','dslash','skyaxe'].includes(S.kinds[w.id]))I.trail=new Ribbon(sp.col||0xffffff,24,.16)}
  seen.add(w);const kind0=S.kinds[w.id],kind=({dslash:'melee',wcres:'melee',wtor:'melee',skyaxe:'smash'})[kind0]||kind0;let x=w.ax,y=w.ay,ang=w.hasT?w.dir:Math.atan2(w.ay-(P.y-26),w.ax-P.x),tw=.35,sc=.9+.06*(w.t-1),z=0;
  if(w.ax===undefined)return;
  const sp=I.spec;
  if(kind==='boom'){ang=S.time*5+i;tw=0;y+=Math.sin(S.time*3+i)*3-8;if(w.out>0)sc=0;else if(w.swing>0){sc*=1+.2*(w.swing/.3)}
  }else if(kind==='melee'){
   if(w.swing>0&&kind0==='dslash'){const k=1-w.swing/.36,h=k<.5?k*2:(k-.5)*2,e=easeOut(Math.min(1,h*1.2)),a0=S.arcs[w.id]||2.2,sd=k<.5?1:-1;ang=w.swDir+sd*(-a0/2+a0*e);const r=24+18*Math.sin(h*Math.PI);x=P.x+Math.cos(ang)*r;y=P.y-22+Math.sin(ang)*r;tw=sd*(-1.1+2.2*h);sc*=1.15}
   else if(w.swing>0){const k=1-w.swing/.22,e=easeOut(Math.min(1,k*1.15));const a1=S.arcs[w.id]||1.6;ang=w.swDir-a1/2+a1*e;const r=22+18*Math.sin(k*Math.PI);x=P.x+Math.cos(ang)*r;y=P.y-22+Math.sin(ang)*r;tw=-1.1+2.2*k;sc*=1.12}
   else{const bob=Math.sin(S.time*3+i)*3;y+=bob;x-=Math.cos(ang)*10;y-=Math.sin(ang)*10}
  }else if(kind==='thrust'){
   if(w.swing>0){const k=1-w.swing/.25;const e=k<.18?-k/.18*.35:Math.sin((k-.18)/.82*Math.PI);ang=w.swDir;const d=14+e*82;x=P.x+Math.cos(ang)*d;y=P.y-22+Math.sin(ang)*d;tw=k*6.28}
   else{x-=Math.cos(ang)*18;y-=Math.sin(ang)*18;tw=.3+Math.sin(S.time*2)*.2}
  }else if(kind==='spin'){
   if(w.swing>0){const k=1-w.swing/.42;ang=w.swDir+easeOut(k)*TAU;const r=34;x=P.x+Math.cos(ang)*r;y=P.y-20+Math.sin(ang)*r;tw=k*3;sc*=1.1}
   else{x-=Math.cos(ang)*16;y-=Math.sin(ang)*16}
  }else if(kind==='smash'){
   if(w.swing>0){const k=1-w.swing/.32;const up=k<.45?k/.45:1-(k-.45)/.55;ang=w.swDir-Math.PI/2*(1-k);const d=20+30*k;x=P.x+Math.cos(w.swDir)*d;y=P.y-24+Math.sin(w.swDir)*d-up*46;sc*=1.15}
   else{ang=-Math.PI/2+Math.sin(S.time*2+i)*.1;y+=Math.sin(S.time*2.4+i)*3;tw=S.time*1.4}
  }else if(kind==='orbit'){
   if(I.isBeads){const bs=w.beads||[];I.beads.forEach((m,k)=>{const b=bs[k];m.visible=!!b;I.glowSprites[k].visible=!!b;if(!b)return;const sz=k===0?7.5:6.5;m.position.set(b.x,-b.y,b.y+6);m.scale.setScalar(sz);m.rotation.set(S.time*3,b.a,0);
     I.glowSprites[k].position.set(b.x,-b.y,0);I.glowSprites[k].scale.setScalar(26+4*Math.sin(S.time*8+k));if(Math.random()<.12)G.particle(b.x,b.y,k?'#ffb060':'#ffe58a',rnd(-10,10),rnd(-10,10),.35,2.2,{drag:2})});
    return}
  }else if((kind==='pulse'||kind==='gbell')&&!I.bill){ // real hanging bell: damped pendulum about the handle, kicked when it rings
   if(I.sw===undefined){I.sw=0;I.sv=0;I.ls=0}
   if(w.swing>I.ls+.05){I.sv+=(kind==='gbell'?7:10)*(Math.random()<.5?1:-1);I.tw2=1}I.ls=w.swing;
   const om=kind==='gbell'?6.5:8.5,ze=.09,drive=Math.sin(S.time*1.7+i)*5;
   for(let q=0;q<3;q++){const h=dt/3;I.sv+=(-om*om*I.sw-2*ze*om*I.sv+drive)*h;I.sw+=I.sv*h}I.sw=Math.max(-1.2,Math.min(1.2,I.sw));
   ang=-Math.PI/2+I.sw;tw=Math.sin(S.time*.9+i)*.5;y+=Math.sin(S.time*2.1+i)*2.5-6;
   if(w.swing>0){const k=1-w.swing/.4;sc*=1+.12*Math.sin(Math.min(1,k)*Math.PI)}
   if(Math.abs(I.sv)>3&&Math.random()<.35){const tx=x+Math.cos(ang+Math.PI)*I.len*.6,ty=y+Math.sin(ang+Math.PI)*I.len*.6;G.particle(tx,ty,kind==='gbell'?'#ffe08a':'#c58cff',rnd(-30,30),rnd(-10,30),.45,rnd(2,4),{drag:2,hdr:2})}
  }else if(kind==='javelin'){ // poised over the shoulder, hurled, then re-forged in the hand
   ang=(w.hasT?w.dir:0)-.25*Math.cos(w.hasT?w.dir:0)*0;y-=14+Math.sin(S.time*2.6+i)*2.5;tw=.35+S.time*.6;
   if(w.swing>0){const k=1-w.swing/.25;if(k<.35){const e=k/.35;x-=Math.cos(ang)*18*e;y-=Math.sin(ang)*18*e;tw+=e*2}else{sc*=k<.7?0:(k-.7)/.3}}
  }else if(kind==='pulse'||kind==='gbell'||kind==='palm'||kind==='mantra'||kind==='dragon'||kind==='qi'||kind==='vortex'||kind==='rain'){
   ang=(SPEC[key]&&SPEC[key].tipDeg===0)?(w.hasT?w.dir:S.time*.5+i):-Math.PI/2+Math.sin(S.time*1.8+i)*.12;y+=Math.sin(S.time*2.4+i)*3;
   if(w.swing>0){const k=1-w.swing/.35;sc*=1+.35*Math.sin(Math.min(1,k)*Math.PI);if(kind==='pulse')ang+=Math.sin(k*40)*.4*(1-k)}
   if(kind==='rain'){ang=Math.PI/2;tw=0}
  }else if(key==='banner'){ang=-Math.PI/2+Math.sin(S.time*1.6+i)*.08;if(w.swing>0){const k=1-w.swing/.3;ang+=Math.cos(w.swDir)*.5*Math.sin(k*Math.PI)}tw=.15;y+=24}
  else if(key==='talisman'){ang=-Math.PI/2+Math.sin(S.time*2.2+i)*.18;tw=Math.sin(S.time*1.7)*.4;y+=10;x+=0;if(w.swing>0)sc*=1+.3*Math.sin((1-w.swing/.3)*Math.PI)}
  else if(key==='bagua'){ang=S.time*.8;tw=0;if(w.beamT>0){ang=S.time*6;sc*=1.15}y+=Math.sin(S.time*2.4+i)*3;
   // bagua spins around its centre: pivot is centre already (grip at centre)
  }else if(kind==='bolt'){y+=Math.sin(S.time*3+i)*3;if(w.swing>0){const k=1-w.swing/.2;x-=Math.cos(ang)*10*Math.sin(k*Math.PI);y-=Math.sin(ang)*10*Math.sin(k*Math.PI)}}
  z=P.y+(w.ay-(P.y-26))*1.7+4;placeInst(I,x,y,ang,tw,sc,z);I.back=w.swing>0||w.beamT>0?false:(y<P.y-30);
  // glow intensity by tier + attack pulse
  const pulse=(w.swing>0?1.2:0)+(w.beamT>0?1.5:0);I.glowMat.uniforms.uI.value=((.3+.18*(w.t-1))+pulse*.5+.08*Math.sin(S.time*4+i))*(sp.glow||1);
  // heated / charged blade emissive while attacking
  const em=w.swing>0||w.beamT>0?.55:.04*(w.t-1);I.mats.forEach(m=>{if(m.emissive){m.emissive.setHex(sp.col||0xffffff);m.emissiveIntensity=em}});
  // trails follow the real blade
  if(I.trail&&!I.isBeads){const L=I.len;const tx=x+Math.cos(ang)*L,ty=y+Math.sin(ang)*L,bx=x+Math.cos(ang)*L*.35,by=y+Math.sin(ang)*L*.35;
   if(w.swing>0&&(kind!=='smash'||w.swing<.18))I.trail.push(bx,by,tx,ty,S.time);I.trail.update(S.time)}
  // ambient element particles
  if(Math.random()<.07+.03*w.t){const L=I.len*rnd(.2,1);const px=x+Math.cos(ang)*L,py=y+Math.sin(ang)*L;
   if(sp.el==='fire')G.particle(px,py,Math.random()<.5?'#ff6a1a':'#ffb13a',rnd(-10,10),-rnd(20,60),rnd(.3,.6),rnd(2,4),{g:-40,drag:1.5,hdr:2.4});
   else if(sp.el==='ice')G.particle(px,py,'#d8f8ff',rnd(-8,8),rnd(5,25),rnd(.4,.8),rnd(1.5,3),{drag:1});
   else if(sp.el==='thunder'&&key==='thunder'&&Math.random()<.25){const a2=ang+rnd(-.4,.4);G.bolt([{x:px,y:py},{x:px+Math.cos(a2+1.5)*rnd(8,18),y:py+Math.sin(a2+1.5)*rnd(8,18)}],'#b98cff',.08,1.5)}
   else if(sp.el==='soul'&&Math.random()<.5)G.particle(x+rnd(-4,30),y-rnd(20,60),Math.random()<.5?'#b36bff':'#e4c8ff',rnd(-10,10),-rnd(15,40),rnd(.5,1),rnd(2,5),{drag:1,hdr:1.8});
   else if(sp.el==='light'&&Math.random()<.4){const a=rnd(0,TAU);G.particle(x+Math.cos(a)*22,y+Math.sin(a)*22,'#ffe58a',-Math.sin(a)*30,Math.cos(a)*30,.4,2.2,{drag:1})}
   else if(key==='flysword'&&Math.random()<.3)G.particle(px,py,'#cfefff',0,0,.3,2,{drag:2})}
  // bagua beam
  if(key==='bagua'&&w.beamT>0){
   if(!w._beam){w._beam=new THREE.Mesh(new THREE.PlaneGeometry(1,1).translate(.5,0,0),beamMat());w._beam.frustumCulled=false;fScene.add(w._beam);
    w._ring=new THREE.Sprite(new THREE.SpriteMaterial({map:TEX_BAGUA,color:new THREE.Color(0xffd76a).multiplyScalar(1.5),blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false}));fScene.add(w._ring)}
   const len=S.beamLen(w),wd=S.beamW(w)*1.15*(0.85+0.15*Math.sin(S.time*50));const k=Math.min(1,(S.beamDur(w)-w.beamT)/.08)*Math.min(1,w.beamT/.1);
   w._beam.position.set(x,-y,0);w._beam.rotation.z=-w.beamDir;w._beam.scale.set(len,wd,1);w._beam.material.uniforms.uA.value=k;w._beam.visible=true;
   w._ring.position.set(x,-y,0);w._ring.scale.setScalar(62+8*Math.sin(S.time*20));w._ring.material.rotation=S.time*3;w._ring.material.opacity=k;w._ring.visible=true;
   const ex=x+Math.cos(w.beamDir)*len,ey=y+Math.sin(w.beamDir)*len;if(Math.random()<.6)G.particle(ex,ey,'#fff3b0',rnd(-80,80),rnd(-80,80),.25,rnd(3,6));
   if(Math.random()<.5){const d=rnd(0,len);G.particle(x+Math.cos(w.beamDir)*d,y+Math.sin(w.beamDir)*d,'#ffe58a',rnd(-30,30),rnd(-30,30),.3,rnd(2,4))}
  }else if(w._beam){w._beam.visible=false;w._ring.visible=false}
 });
 for(const [w,I] of wInst)if(!seen.has(w)){killInstance(I);wInst.delete(w);if(w._beam){fScene.remove(w._beam);fScene.remove(w._ring);w._beam=null}}
 // projectiles
 const bseen=new Set();
 (S.bullets||[]).forEach(b=>{let I=bInst.get(b);
  if(!I){I={};if(b.k==='fly'){I.m=makeInstance('flyone',true);I.trail=new Ribbon(0x9fe4ff,14,.12)}
   else if(b.k==='tal'){I.m=makeInstance('talisman',true)}
   else if(b.k==='qi'){I.f=new THREE.Mesh(new THREE.PlaneGeometry(1,1),fxMat('fx_qi',0xbff6ff));I.f.frustumCulled=false;fScene.add(I.f);I.trail=new Ribbon(0x7fe8ff,10,.12)}
   else if(b.k==='drg'){const N=40,g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array((N+1)*2*3),3));const uv=new Float32Array((N+1)*2*2);
     for(let i=0;i<=N;i++){const u=1-i/N;uv.set([u,1,u,0],i*4)}g.setAttribute('uv',new THREE.BufferAttribute(uv,2));const ix=[];for(let i=0;i<N;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}g.setIndex(ix);
     I.f=new THREE.Mesh(g,fxMat(TEX('fx_dragon2')?'fx_dragon2':'fx_dragon',0xd8f0ff));I.f.frustumCulled=false;fScene.add(I.f);I.hist=[];I.N=N;if(G.DRAGON){I.dr=makeDragon();mScene.add(I.dr.outer)}}
   else if(b.k==='man'){I.f=new THREE.Mesh(new THREE.PlaneGeometry(1,1),fxMat('fx_mantra',0xffe9a0));I.f.frustumCulled=false;fScene.add(I.f);I.trail=new Ribbon(0xffc040,12,.18,1)}
   else if(b.k==='palm'){I.f=new THREE.Mesh(new THREE.PlaneGeometry(1,1),fxMat('fx_palm',0xffe7a0));I.f.frustumCulled=false;fScene.add(I.f);
    I.seal=new THREE.Mesh(new THREE.PlaneGeometry(1,1),fxMat('fx_mantra',0xffd76a));I.seal.frustumCulled=false;fScene.add(I.seal)}
   else if(b.k==='vtx'){I.f=new THREE.Mesh(new THREE.PlaneGeometry(1,1),vortexMat());I.f.frustumCulled=false;fScene.add(I.f)}
   else if(b.k==='rsw'){I.m=makeInstance('flyone',true);I.trail=new Ribbon(0xcfefff,10,.12)}
   else if(b.k==='jav'){I.m=makeInstance('javelin',true);I.trail=new Ribbon(0xffd23c,14,.14)}
   else if(b.k==='boom'&&BASE.boomaxe){I.m=makeInstance('boomaxe',true);I.trail=new Ribbon(0x9fffcf,16,.18)}
   else if(b.k==='soul'){I.s=new THREE.Sprite(new THREE.SpriteMaterial({map:TEX_GLOW,color:new THREE.Color(0xb36bff).multiplyScalar(1.0),blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false}));fScene.add(I.s);
    I.c=new THREE.Sprite(new THREE.SpriteMaterial({map:TEX_GLOW,color:new THREE.Color(0xffffff).multiplyScalar(1.4),blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false}));fScene.add(I.c);I.trail=new Ribbon(0x7a40d0,14,.2,1)}
   bInst.set(b,I)}
  bseen.add(b);
  if(b.k==='fly'&&I.m){const a=Math.atan2(b.vy,b.vx);placeInst(I.m,b.x-Math.cos(a)*20,b.y-Math.sin(a)*20,a,S.time*10,1,b.y+40);I.m.glowMat.uniforms.uI.value=1.4;
   const nx=-Math.sin(a)*4,ny=Math.cos(a)*4;I.trail.push(b.x-Math.cos(a)*14+nx,b.y-Math.sin(a)*14+ny,b.x-Math.cos(a)*14-nx,b.y-Math.sin(a)*14-ny,S.time);I.trail.update(S.time)}
  else if(b.k==='tal'&&I.m){placeInst(I.m,b.x,b.y,b.rot,b.rot*.7,1.1,b.y+80);I.m.glowMat.uniforms.uI.value=1.6;if(Math.random()<.7)G.particle(b.x,b.y,'#ffe55c',rnd(-20,20),rnd(-20,20),.35,rnd(2,4))}
  else if(b.k==='qi'&&I.f){const a=Math.atan2(b.vy,b.vx);I.f.position.set(b.x,-b.y,0);I.f.rotation.z=-a+Math.PI/2;const w2=b.r*3.2;I.f.scale.set(w2,w2,1);I.f.material.uniforms.uA.value=Math.min(1,b.life*4);
   const nx=-Math.sin(a)*b.r*.8,ny=Math.cos(a)*b.r*.8;I.trail.push(b.x-Math.cos(a)*10+nx,b.y-Math.sin(a)*10+ny,b.x-Math.cos(a)*10-nx,b.y-Math.sin(a)*10-ny,S.time);I.trail.update(S.time)}
  else if(b.k==='drg'&&I.f){ // body follows the exact path the head travelled → it slithers like a real loong
   const H=I.hist;H.unshift({x:b.x,y:b.y});const L=b.r*11,wid=b.r*2.3;let acc=0;const pos=I.f.geometry.attributes.position,N=I.N;
   const pts=[];let j=0;for(let i=0;i<=N;i++){const want=i/N*L;while(j<H.length-1&&acc+Math.hypot(H[j+1].x-H[j].x,H[j+1].y-H[j].y)<want){acc+=Math.hypot(H[j+1].x-H[j].x,H[j+1].y-H[j].y);j++}
     let x,y;if(j<H.length-1){const seg=Math.hypot(H[j+1].x-H[j].x,H[j+1].y-H[j].y)||1,f=(want-acc)/seg;x=H[j].x+(H[j+1].x-H[j].x)*f;y=H[j].y+(H[j+1].y-H[j].y)*f}else{const a=Math.atan2(b.vy,b.vx);const ex=want-acc;x=H[H.length-1].x-Math.cos(a)*ex;y=H[H.length-1].y-Math.sin(a)*ex}pts.push(x,y)}
   if(H.length>400)H.length=400;
   for(let i=0;i<=N;i++){const px=pts[i*2],py=pts[i*2+1],qx=pts[Math.min(N,i+1)*2]-pts[Math.max(0,i-1)*2],qy=pts[Math.min(N,i+1)*2+1]-pts[Math.max(0,i-1)*2+1],l=Math.hypot(qx,qy)||1;
     const t=i/N,w=wid*(t<.12?.85+t:1-.75*Math.pow(t,1.6))*(1+.06*Math.sin(S.time*14-i*.6));const left=(b.vx<0);const nx=-qy/l*w*(left?-1:1),ny=qx/l*w*(left?-1:1);
     pos.setXYZ(i*2,px+nx,-(py+ny),0);pos.setXYZ(i*2+1,px-nx,-(py-ny),0)}
   pos.needsUpdate=true;I.f.geometry.computeBoundingSphere();I.f.position.set(0,0,0);I.f.rotation.set(0,0,0);I.f.scale.set(1,1,1);
   I.f.material.uniforms.uA.value=Math.min(1,b.life*3)*(I.dr?.28:(0.9+.1*Math.sin(S.time*30)));
   if(I.dr){const d=I.dr,D=G.DRAGON,Ls=b.r*10.5,H=I.hist;
    const at=(sd)=>{let acc=0;for(let j=0;j<H.length-1;j++){const sl=Math.hypot(H[j+1].x-H[j].x,H[j+1].y-H[j].y);if(acc+sl>=sd&&sl>1e-6){const f=(sd-acc)/sl;return{x:H[j].x+(H[j+1].x-H[j].x)*f,y:H[j].y+(H[j+1].y-H[j].y)*f,a:Math.atan2(-(H[j].y-H[j+1].y),H[j].x-H[j+1].x)}}acc+=sl}
      const a0=Math.atan2(-b.vy,b.vx),l=H[H.length-1],ex=sd-acc;return{x:l.x-Math.cos(a0)*ex,y:l.y+Math.sin(a0)*ex,a:a0}};
    const sOf=x=>(D.xHead-x)*Ls,r=at(sOf(D.xRoot));const left=Math.cos(r.a)<0,sg=left?-1:1;
    d.flip.rotation.y=left?Math.PI:0;d.outer.rotation.z=left?r.a-Math.PI:r.a;d.model.scale.setScalar(Ls);d.model.position.set(0,-.12*Ls,0);
    d.outer.position.set(r.x,-r.y,b.y+60);d.outer.visible=b.life>0;
    const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));const bend={};let prev=r.a;
    for(const n of D.chain){const p=at(sOf(D.meta[n].x));bend[n]=-sg*DSG*wrap(p.a-prev);prev=p.a}
    prev=r.a;for(const n of D.neck){const p=at(sOf(D.meta[n].x));bend[n]=sg*DSG*wrap(p.a-prev);prev=p.a}
    const sc=Math.min(1,(1.2-b.life)*6+.2,b.life*4);d.outer.scale.setScalar(Math.max(.01,sc));poseDragon(d,dt,Math.hypot(b.vx,b.vy),bend)}}
  else if(b.k==='man'&&I.f){I.f.position.set(b.x,-b.y,0);I.f.rotation.z=b.rot;I.f.scale.setScalar(30);const a=Math.atan2(b.vy,b.vx),nx=-Math.sin(a)*6,ny=Math.cos(a)*6;I.trail.push(b.x+nx,b.y+ny,b.x-nx,b.y-ny,S.time);I.trail.update(S.time)}
  else if(b.k==='palm'&&I.f){const pre=Math.min(1,b.t/b.delay),post=b.t>b.delay?(b.t-b.delay)/.35:0;const r=b.r;
   const sc=post>0?r*2.3*(1+post*.25):r*(4.2-1.9*pre*pre);I.f.position.set(b.x,-(b.y-r*.35*(1-pre)),0);I.f.scale.set(sc,sc,1);I.f.material.uniforms.uA.value=post>0?Math.max(0,1-post):pre;
   I.seal.position.set(b.x,-b.y,0);I.seal.scale.set(r*2.4,r*1.5,1);I.seal.rotation.z=S.time*1.5;I.seal.material.uniforms.uA.value=post>0?.8*(1-post):.35*pre}
  else if(b.k==='vtx'&&I.f){const k=b.t/b.dur;I.f.position.set(b.x,-b.y,0);I.f.scale.set(b.r*2.6,b.r*1.8,1);I.f.material.uniforms.uA.value=Math.min(1,b.t*5)*Math.min(1,(1-k)*5);I.f.material.uniforms.uR.value=S.time}
  else if(b.k==='rsw'&&I.m){placeInst(I.m,b.x,b.y,Math.PI/2,0,1,b.ty+60);I.m.glowMat.uniforms.uI.value=1.2;if(b.t>0){I.trail.push(b.x-5,b.y-30,b.x+5,b.y-30,S.time);I.trail.update(S.time)}I.m.outer.visible=b.t>0}
  else if(b.k==='boom'&&I.m){placeInst(I.m,b.x,b.y,b.rot,.25*Math.sin(S.time*7),1.15,b.y+40);I.m.glowMat.uniforms.uI.value=1.1;if(I.trail){const c=Math.cos(b.rot),s2=Math.sin(b.rot);I.trail.push(b.x+c*12,b.y+s2*12,b.x+c*26,b.y+s2*26,S.time);I.trail.update(S.time)}}
  else if(b.k==='jav'&&I.m){const a=Math.atan2(b.vy,b.vx);placeInst(I.m,b.x-Math.cos(a)*30,b.y-Math.sin(a)*30,a,S.time*12,1,b.y+40);I.m.glowMat.uniforms.uI.value=1.3;
   const nx=-Math.sin(a)*3,ny=Math.cos(a)*3;I.trail.push(b.x-Math.cos(a)*34+nx,b.y-Math.sin(a)*34+ny,b.x-Math.cos(a)*34-nx,b.y-Math.sin(a)*34-ny,S.time);I.trail.update(S.time);if(Math.random()<.3)G.particle(b.x,b.y,'#ffe55c',rnd(-30,30),rnd(-30,30),.2,2)}
  else if(b.k==='soul'){const pulse=1+.2*Math.sin(S.time*20+b.wob);I.s.position.set(b.x,-b.y,0);I.s.scale.setScalar(24*pulse);I.c.position.set(b.x,-b.y,0);I.c.scale.setScalar(9);
   const a=Math.atan2(b.vy,b.vx),nx=-Math.sin(a)*7,ny=Math.cos(a)*7;I.trail.push(b.x+nx,b.y+ny,b.x-nx,b.y-ny,S.time);I.trail.update(S.time);
   if(Math.random()<.5)G.particle(b.x,b.y,'#c58cff',rnd(-20,20),rnd(-20,20),.4,rnd(2,4),{drag:2})}
 });
 for(const [b,I] of bInst)if(!bseen.has(b)){if(I.m)killInstance(I.m);if(I.dr)mScene.remove(I.dr.outer);if(I.f){fScene.remove(I.f);I.f.material.dispose()}if(I.seal)fScene.remove(I.seal);if(I.s){fScene.remove(I.s);fScene.remove(I.c)}
  if(I.trail){const tr=I.trail;const t0=S.time;FX_TRAILS.push({tr,t0})}bInst.delete(b)}
 for(let i=FX_TRAILS.length-1;i>=0;i--){const f=FX_TRAILS[i];f.tr.update(S.time);if(S.time-f.t0>.4){f.tr.dispose();FX_TRAILS.splice(i,1)}}
 updateFx(dt);updateParticles(dt);
}
const FX_TRAILS=[];
function vortexMat(){return new THREE.ShaderMaterial({uniforms:{uR:{value:0},uA:{value:1}},transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`uniform float uR;uniform float uA;varying vec2 vUv;void main(){vec2 p=vUv-.5;float r=length(p)*2.;float a=atan(p.y,p.x);float t=mod(uR,100.);
  float arms=.5+.5*sin(a*3.+r*9.-t*7.);float ring=smoothstep(1.,.75,r)*smoothstep(.0,.25,r);float core=exp(-r*r*12.);
  vec3 c=mix(vec3(.45,.25,1.),vec3(.9,.8,1.),arms*arms)*arms*ring*1.1+vec3(.7,.5,1.)*core*1.2;gl_FragColor=vec4(c*uA,1.);}`})}
let bellMesh=null;
let bell3=null,bellOn=false,bellT0=0;
G.bell=(x,y,k,on)=>{if(!G.ready)return;
 if(BASE.gbell){ // Daniel's golden temple bell drops over the hero as a translucent golden shell
  if(!bell3){const b=BASE.gbell;
   const solid=new THREE.Group();solid.rotation.order='YXZ';const m1=b.grp.clone();const mats=[];m1.children.forEach(c=>{const mm=c.material.clone();mm.transparent=true;mm.opacity=.4;mm.depthWrite=false;mm.side=THREE.FrontSide;mm.emissive=new THREE.Color(0xffb020);mm.emissiveIntensity=.25;c.material=mm;mats.push(mm)});solid.add(m1);mScene.add(solid);
   const rim=new THREE.Group();rim.rotation.order='YXZ';const m2=b.grp.clone();const mat=rimMat(0xffc040);m2.children.forEach(c=>c.material=mat);rim.add(m2);fScene.add(rim);bell3={solid,rim,mat,mats}}
  const on2=on;bell3.solid.visible=bell3.rim.visible=on2;if(!on){bellOn=false;return}if(!bellOn){bellOn=true;bellT0=performance.now()}
  const el=(performance.now()-bellT0)/1000;const d=Math.min(1,el/.28);const drop=(1-d*d)*170;const land=el>.28?Math.exp(-(el-.28)*9)*Math.sin((el-.28)*38)*.06:0;
  const sc=112*(1+land);for(const g of [bell3.solid,bell3.rim]){g.position.set(x,-(y+8)+drop,y+60);g.scale.set(sc*(1-land*.5),sc,sc*(1-land*.5));g.rotation.set(.3,el*.6,0)}
  const fade=Math.min(1,k*4);bell3.mats.forEach(m=>{m.opacity=.42*fade;m.emissiveIntensity=.2+.6*Math.max(0,1-el*2.5)});bell3.mat.uniforms.uI.value=(.22+.05*Math.sin(el*9)+.35*Math.max(0,1-el*3))*fade;
  if(bellMesh)bellMesh.visible=false;if(Math.random()<.25){const a=rnd(0,TAU);G.particle(x+Math.cos(a)*50,y-rnd(0,90),'#ffe08a',0,-rnd(10,40),.6,rnd(2,3.5),{drag:1})}return}if(!bellMesh){bellMesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),fxMat('w_gbell',0xffd27a));bellMesh.frustumCulled=false;fScene.add(bellMesh)}
 bellMesh.visible=on;if(!on)return;const s=130*(1+.05*Math.sin(k*30));bellMesh.position.set(x,-(y-30),0);bellMesh.scale.set(s,s,1);bellMesh.material.uniforms.uA.value=.55*Math.min(1,k*6)};
G.clearArena=()=>{for(const [k,T] of TOR){fScene.remove(T.g)}TOR.clear();if(bellMesh)bellMesh.visible=false;if(bell3){bell3.solid.visible=bell3.rim.visible=false}bellOn=false;for(const [w,I] of wInst){killInstance(I);if(w._beam){fScene.remove(w._beam);fScene.remove(w._ring);w._beam=null}}wInst.clear();
 for(const [b,I] of bInst){if(I.m)killInstance(I.m);if(I.dr)mScene.remove(I.dr.outer);if(I.f)fScene.remove(I.f);if(I.seal)fScene.remove(I.seal);if(I.s){fScene.remove(I.s);fScene.remove(I.c)}if(I.trail)I.trail.dispose()}bInst.clear();
 FX.forEach(f=>fScene.remove(f.m));FX.length=0;pts.length=0;FX_TRAILS.forEach(f=>f.tr.dispose());FX_TRAILS.length=0};
G._fs=()=>fScene;
G.drawModels=(ctx,cw,ch,layer)=>{if(!G.ready)return;
 if(layer){for(const I of wInst.values())I.outer.visible=(layer==='back')===!!I.back;for(const I of bInst.values())if(I.m)I.m.outer.visible=layer==='front'}
 R.setRenderTarget(null);R.setClearColor(0x000000,0);R.clear();R.render(mScene,cam);ctx.drawImage(R.domElement,0,0,cw,ch);
 if(layer){for(const I of wInst.values())I.outer.visible=true;for(const I of bInst.values())if(I.m)I.m.outer.visible=true}};
G.drawFx=(ctx,cw,ch)=>{if(!G.ready)return;try{
 R.setRenderTarget(null);R.setClearColor(0x000000,1);R.clear();R.render(fScene,cam);
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.drawImage(R.domElement,0,0,cw,ch);
 // glow: a second tiny renderer draws the same effects at 1/5 size; stretched back up it blurs into a halo
 if(!R2&&!G._noGlow){try{R2=new THREE.WebGLRenderer({antialias:false,alpha:false,powerPreference:'low-power'});R2.setPixelRatio(1);R2.outputColorSpace=THREE.SRGBColorSpace}catch(e){G._noGlow=1}}
 if(R2){const D=5,gw=Math.max(8,Math.round(W/D)),gh=Math.max(8,Math.round(H/D));if(R2.domElement.width!==gw||R2.domElement.height!==gh)R2.setSize(gw,gh,false);
  const um=G._pmat.uniforms.uScale,base=um.value;um.value=base/D*1.8;R2.setClearColor(0x000000,1);R2.clear();R2.render(fScene,cam);um.value=base;
  ctx.imageSmoothingEnabled=true;ctx.globalAlpha=.7;ctx.drawImage(R2.domElement,0,0,cw,ch);ctx.globalAlpha=.35;ctx.drawImage(R2.domElement,-cw*.02,-ch*.02,cw*1.04,ch*1.04)}
 ctx.restore()}catch(e){ctx.restore&&ctx.restore();if(!G._de){G._de=1;console.error('G3D fx',e)}}};

/* ---------- 3D previews for shop / popups ---------- */
const PV={};
G.preview=(key,canvas,t,glowCol)=>{
 if(!G.ready||!BASE[key])return false;let p=PV[key];
 if(!p){const b=BASE[key];const holder=new THREE.Group();const m=b.grp.clone();m.children.forEach(c=>{c.material=c.material.clone();if(b.spec.wave)injectWave(c.material,b.spec.wave)});
  // centre & normalise; orient 'face' to camera
  const box=new THREE.Box3().setFromObject(m);const c=box.getCenter(new THREE.Vector3()),sz=box.getSize(new THREE.Vector3());m.position.copy(c).multiplyScalar(-1);
  const inner=new THREE.Group();inner.add(m);const f=V3(...b.spec.face);inner.quaternion.setFromUnitVectors(f,V3(0,0,1));
  const s=1.55/Math.max(sz.x,sz.y,sz.z);inner.scale.setScalar(s);holder.add(inner);p=PV[key]={holder,isWeapon:!!b.spec.tip&&!b.spec.split};}
 pScene.add(p.holder);p.holder.rotation.set(p.isWeapon?.25:.18,t*.9,p.isWeapon?.5:0);p.holder.position.y=Math.sin(t*2)*.04;
 const S=canvas.width;R.setRenderTarget(null);R.setScissorTest(true);R.setViewport(0,0,S/pr,S/pr);R.setScissor(0,0,S/pr,S/pr);R.setClearColor(0,0);R.clear();R.render(pScene,pCam);
 R.setScissorTest(false);R.setViewport(0,0,W,H);
 const g=canvas.getContext('2d');g.clearRect(0,0,S,S);g.drawImage(R.domElement,0,R.domElement.height-S,S,S,0,0,S,S);pScene.remove(p.holder);return true};

init().catch(e=>{console.error(e);G.failed=true});

/* =========================================================
   CHARACTERS — Daniel's rigged Tripo models (Mixamo skeleton)
   Pose driver: per bone, world = D * bindWorld (D in the
   character frame), local = parentWorld^-1 * world.
   Ghost gets a custom skeleton + weights built here.
   ========================================================= */
import {clone as skClone} from 'three/addons/utils/SkeletonUtils.js';
const Q=()=>new THREE.Quaternion(), E2Q=(x,y,z,o)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z,o||'XYZ'));
const DOWN=V3(0,-1,0), UP=V3(0,1,0), FWD=V3(0,0,1);
const CH_OPTS={
 c_warrior:{weapon:'R'},
 c_chibi:{weapon:'R'},
 c_sage:{weapon:'R',staff:1,reach:.15,holdL:1,backZ:-.06},
 c_skeleton:{weapon:'R'},
 c_skking:{weapon:'L',staff:1,backZ:-.05},
 c_demonwarrior:{weapon:'R',reach:.13,backZ:-.05},
 c_zombie:{hop:1},c_wolf:{beast:1},c_imp:{reach:.1},c_purple:{weapon:'R',reach:.13},c_emperor:{reach:.14},
 c_ghost:{ghost:1},
 c_monk:{monk:1,reach:.12},
 c_axe:{weapon:'R',reach:.12,tone:0xb8c4bc,dangles:[
   {name:'DHair',parent:'Head',root:[0,.86,-.03],w:(x,y,z)=>y>.8&&z<-.03?ss01(.04,.16,Math.hypot(x,y-.86,z+.03)):0,k:15,z:.22,lag:1},
   {name:'DBand',parent:'Head',root:[.17,.69,-.05],w:(x,y,z)=>y>.56&&y<.78&&x>.19?ss01(.19,.27,x):0,k:12,z:.16,lag:1.3,flut:1},
   {name:'DCape',parent:'Spine2',root:[0,.5,-.1],w:(x,y,z)=>z<-.06&&y<.5&&y>.08&&Math.abs(x)<.24?ss01(.47,.3,y):0,k:9,z:.32,lag:.8,flut:.6}]},
 c_bloodlord:{weapon:'R',reach:.12,wingRig:1},
 c_bloodgen:{weapon:'R',reach:.12,wreach:.07,tipUp:1,caps:[{a:[-.25,0,.07],b:[-.315,.96,.17],r:.05,bone:'RightHand'}]},
};
G.CHARS={};let charsReady=false;
const DRIVEN=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot','Tail1','Tail2','Tail3'];
const bn=n=>'mixamorig'+n;

function bindToModel(sm){sm.updateMatrixWorld(true);const b=sm.skeleton.bones[0];// bind-pose skinning matrix (dequantisation lives in the inverse binds)
 return new THREE.Matrix4().copy(sm.matrixWorld).multiply(sm.bindMatrixInverse).multiply(b.matrixWorld).multiply(sm.skeleton.boneInverses[0]).multiply(sm.bindMatrix)}
function modelPos(sm){const P=sm.geometry.attributes.position,out=new Float32Array(P.count*3),v=new THREE.Vector3(),M=bindToModel(sm);
 for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(M);out[i*3]=v.x;out[i*3+1]=v.y;out[i*3+2]=v.z}return out}
function skinOf(root){let sm=null;root.traverse(o=>{if(o.isSkinnedMesh)sm=o});return sm}
function boneIndex(sm){const m={};sm.skeleton.bones.forEach((b,i)=>m[b.name.replace('mixamorig','')]=i);return m}
function setW(si,sw,v,idx){si.setXYZW(v,idx,0,0,0);sw.setXYZW(v,1,0,0,0)}

/* ---- Daniel's Tripo Demon Lord: the wings were skinned to the head; give each wing its own bone off the chest ---- */
function addWingBones(sm){
 sm.updateMatrixWorld(true);const sk=sm.skeleton,B={};sk.bones.forEach(b=>B[b.name.replace('mixamorig','')]=b);const sp=B.Spine2;
 const MP=modelPos(sm),g=sm.geometry,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,P=g.attributes.position;
 const si2=sk.bones.indexOf(sp),deq=new THREE.Matrix4().copy(sp.matrixWorld).multiply(sk.boneInverses[si2]);
 const mk=(name,x)=>{const b=new THREE.Bone();b.name=name;const w=V3(x,.6,-.13);sp.add(b);sp.updateMatrixWorld(true);b.position.copy(sp.worldToLocal(w.clone()));b.updateMatrixWorld(true);return b};
 const bL=mk('WingL',.13),bR=mk('WingR',-.13);
 const bones=[...sk.bones,bL,bR],inv=[...sk.boneInverses,new THREE.Matrix4().copy(bL.matrixWorld).invert().multiply(deq),new THREE.Matrix4().copy(bR.matrixWorld).invert().multiply(deq)];
 const iL=bones.length-2,iR=bones.length-1;let n=0;
 const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
 for(let i=0;i<P.count;i++){const x=MP[i*3],y=MP[i*3+1],z=MP[i*3+2],ax=Math.abs(x);if(y<.42||y>.95)continue;
  let w=0;if(z<0)w=Math.max(w,ss(.12,.2,ax));if(z<-.12)w=Math.max(w,ss(.07,.15,ax)*ss(-.1,-.14,z));if(w<=0)continue;n++;
  const id=[0,1,2,3].map(k=>si.getComponent(i,k)),wt=[0,1,2,3].map(k=>sw.getComponent(i,k)*(1-w));let m=0;for(let k=1;k<4;k++)if(wt[k]<wt[m])m=k;
  id[m]=x>0?iL:iR;wt[m]=w;const sum=wt.reduce((a,b)=>a+b,0)||1;si.setXYZW(i,...id);sw.setXYZW(i,...wt.map(v=>v/sum))}
 si.needsUpdate=sw.needsUpdate=true;sm.bind(new THREE.Skeleton(bones,inv),sm.bindMatrix);return n}
function fixWeights(sm,o){
 const g=sm.geometry,P=g.attributes.position,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,B=boneIndex(sm),bones=sm.skeleton.bones,MP=modelPos(sm);
 sm.updateMatrixWorld(true);const bp=n=>bones[B[n]].getWorldPosition(new THREE.Vector3());
 const v=new THREE.Vector3(),mark=new Uint8Array(P.count);let nW=0,nD=0;
 // 1. weapons owned by the wrong bone -> hand
 for(let i=0;i<P.count;i++){v.fromArray(MP,i*3);
  for(const c of (o.caps||[])){const a=V3(...c.a),b=V3(...c.b);const ab=b.clone().sub(a),t=Math.max(0,Math.min(1,v.clone().sub(a).dot(ab)/ab.lengthSq()));if(v.distanceTo(a.clone().addScaledVector(ab,t))<c.r){setW(si,sw,i,B[c.bone]);mark[i]=1;nW++;break}}
  if(!mark[i])for(const bx of (o.boxes||[])){if(v.x>=bx.min[0]&&v.x<=bx.max[0]&&v.y>=bx.min[1]&&v.y<=bx.max[1]&&v.z>=bx.min[2]&&v.z<=bx.max[2]){setW(si,sw,i,B[bx.bone]);mark[i]=1;nW++;break}}}
 // 2. arm-owned verts far from the arm (horns, wings, capes, hair) -> head / chest
 const reach=o.reach||.11,neckY=bp('Neck').y;
 const chains={};for(const s of ['Left','Right']){const sh=bp(s+'Shoulder'),ar=bp(s+'Arm'),fa=bp(s+'ForeArm'),ha=bp(s+'Hand');const tip=ha.clone().add(ha.clone().sub(fa).multiplyScalar(.7));chains[s]=[sh,ar,fa,ha,tip]}
 const segD=(p,pts)=>{let d=1e9;for(let k=0;k<pts.length-1;k++){const a=pts[k],ab=pts[k+1].clone().sub(a);const t=Math.max(0,Math.min(1,p.clone().sub(a).dot(ab)/Math.max(1e-9,ab.lengthSq())));d=Math.min(d,p.distanceTo(a.clone().addScaledVector(ab,t)))}return d};
 const armIdx={},handIdx={};for(const n in B){const m=n.match(/^(Left|Right)(Shoulder|Arm|ForeArm|Hand)(.*)$/);if(m){armIdx[B[n]]=m[1];if(m[2]==='Hand')handIdx[B[n]]=m[1]}}
 const wSide=o.weapon==='L'?'Left':o.weapon==='R'?'Right':null;
 // weapon = far, weapon-arm-owned vertices CONNECTED to the hand (welded mesh flood fill) — horns/hair on that side are excluded
 const isWeapon=new Uint8Array(P.count);
 if(wSide){const cand=new Uint8Array(P.count);const hp=bp(wSide+'Hand');
  for(let i=0;i<P.count;i++){let bi=-1,bw=-1;for(let k=0;k<4;k++){const w=sw.getComponent(i,k);if(w>bw){bw=w;bi=si.getComponent(i,k)}}
   if(armIdx[bi]!==wSide)continue;v.fromArray(MP,i*3);if(segD(v,chains[wSide])>(o.wreach||.085)||handIdx[bi])cand[i]=1}
  // weld by position
  const key=i=>Math.round(MP[i*3]*2e3)+','+Math.round(MP[i*3+1]*2e3)+','+Math.round(MP[i*3+2]*2e3);const wid=new Int32Array(P.count),map=new Map();
  for(let i=0;i<P.count;i++){const k=key(i);if(!map.has(k))map.set(k,map.size);wid[i]=map.get(k)}
  const adj=Array.from({length:map.size},()=>[]);const idx=g.index.array;
  for(let t=0;t<idx.length;t+=3){const a=idx[t],b=idx[t+1],c=idx[t+2];if(cand[a]&&cand[b]){adj[wid[a]].push(wid[b]);adj[wid[b]].push(wid[a])}if(cand[b]&&cand[c]){adj[wid[b]].push(wid[c]);adj[wid[c]].push(wid[b])}if(cand[a]&&cand[c]){adj[wid[a]].push(wid[c]);adj[wid[c]].push(wid[a])}}
  const seen=new Uint8Array(map.size),q=[];for(let i=0;i<P.count;i++){if(!cand[i])continue;v.fromArray(MP,i*3);if(v.distanceTo(hp)<.09&&!seen[wid[i]]){seen[wid[i]]=1;q.push(wid[i])}}
  while(q.length){const n=q.pop();for(const m of adj[n])if(!seen[m]){seen[m]=1;q.push(m)}}
  for(let i=0;i<P.count;i++)if(cand[i]&&seen[wid[i]])isWeapon[i]=1}
 for(let i=0;i<P.count;i++){if(mark[i])continue;v.fromArray(MP,i*3);
  // dominant bone
  let bi=-1,bw=-1;for(let k=0;k<4;k++){const w=sw.getComponent(i,k);if(w>bw){bw=w;bi=si.getComponent(i,k)}}
  const dSide=armIdx[bi];
  // held weapon: owned by the weapon arm but far from it -> rigid in the hand
  if(isWeapon[i]){if(!handIdx[bi]||bw<.98){setW(si,sw,i,B[wSide+'Hand']);nW++}continue}
  // anything else far from an arm loses that arm's influence (hair, horns, wings, capes, talismans)
  let far={};for(let k=0;k<4;k++){const w=sw.getComponent(i,k);if(w<=0)continue;const side=armIdx[si.getComponent(i,k)];if(!side)continue;
   if(side===wSide&&handIdx[si.getComponent(i,k)])continue;if(o.holdL&&side==='Left'&&handIdx[si.getComponent(i,k)])continue;
   if(far[side]===undefined)far[side]=segD(v,chains[side])>reach||(o.backZ!==undefined&&v.z<o.backZ&&!handIdx[si.getComponent(i,k)]);if(!far[side])continue;
   const to=v.y>neckY-.01?B.Head:B.Spine2;let merged=false;for(let k2=0;k2<4;k2++)if(k2!==k&&si.getComponent(i,k2)===to){sw.setComponent(i,k2,sw.getComponent(i,k2)+w);sw.setComponent(i,k,0);merged=true}
   if(!merged)si.setComponent(i,k,to);nD++}}
 si.needsUpdate=sw.needsUpdate=true;return{weapon:nW,detached:nD}}

/* ---- custom ghost rig ---- */
function buildGhost(gltf){
 const old=skinOf(gltf.scene);const g0=old.geometry,geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(modelPos(old),3));
 {const N=g0.attributes.normal,nm=new THREE.Matrix3().getNormalMatrix(bindToModel(old)),arr=new Float32Array(N.count*3),v=new THREE.Vector3();for(let i=0;i<N.count;i++){v.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();arr[i*3]=v.x;arr[i*3+1]=v.y;arr[i*3+2]=v.z}geo.setAttribute('normal',new THREE.Float32BufferAttribute(arr,3))}
 {const U=g0.attributes.uv,arr=new Float32Array(U.count*2);for(let i=0;i<U.count;i++){arr[i*2]=U.getX(i);arr[i*2+1]=U.getY(i)}geo.setAttribute('uv',new THREE.Float32BufferAttribute(arr,2))}
 geo.setIndex(g0.index.clone());const P=geo.attributes.position,UVa=geo.attributes.uv;
 // texture luma lookup (hair is the dark material)
 let lum=null;const img=old.material.map&&old.material.map.image;
 if(img){const c=document.createElement('canvas');c.width=256;c.height=256;const x=c.getContext('2d');x.drawImage(img,0,0,256,256);const d=x.getImageData(0,0,256,256).data;
  lum=(u,v)=>{const px=Math.min(255,Math.max(0,Math.floor(u*256))),py=Math.min(255,Math.max(0,Math.floor(v*256)));const k=(py*256+px)*4;return(d[k]*.3+d[k+1]*.55+d[k+2]*.15)/255}}
 const J={Hips:[0,.30,.08],Spine:[0,.36,.08],Spine1:[0,.41,.08],Spine2:[0,.46,.07],Neck:[0,.50,.06],Head:[0,.53,.06],HeadTop_End:[0,.99,.05],
  LeftShoulder:[.04,.47,.07],LeftArm:[.08,.47,.08],LeftForeArm:[.13,.42,.11],LeftHand:[.175,.37,.15],LeftHand_End:[.19,.34,.16],
  RightShoulder:[-.04,.47,.07],RightArm:[-.08,.47,.08],RightForeArm:[-.13,.42,.11],RightHand:[-.175,.37,.15],RightHand_End:[-.19,.34,.16],
  Tail1:[0,.23,.08],Tail2:[0,.14,.06],Tail3:[0,.06,.03],Tail_End:[-.01,0,0]};
 const PARENT={Spine:'Hips',Spine1:'Spine',Spine2:'Spine1',Neck:'Spine2',Head:'Neck',HeadTop_End:'Head',LeftShoulder:'Spine2',LeftArm:'LeftShoulder',LeftForeArm:'LeftArm',LeftHand:'LeftForeArm',LeftHand_End:'LeftHand',
  RightShoulder:'Spine2',RightArm:'RightShoulder',RightForeArm:'RightArm',RightHand:'RightForeArm',RightHand_End:'RightHand',Tail1:'Hips',Tail2:'Tail1',Tail3:'Tail2',Tail_End:'Tail3'};
 const names=Object.keys(J),bones={},list=[];
 names.forEach(n=>{const b=new THREE.Bone();b.name=bn(n);bones[n]=b;list.push(b)});
 names.forEach(n=>{const p=V3(...J[n]);if(PARENT[n]){bones[PARENT[n]].add(bones[n]);p.sub(V3(...J[PARENT[n]]))}bones[n].position.copy(p)});
 const I=n=>names.indexOf(n);
 const sI=new Uint16Array(P.count*4),sW=new Float32Array(P.count*4);const v=new THREE.Vector3();
 const sstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
 const put=(i,pairs)=>{let tot=0;pairs.forEach(p=>tot+=p[1]);pairs.slice(0,4).forEach((p,k)=>{sI[i*4+k]=I(p[0]);sW[i*4+k]=p[1]/tot})};
 for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);const ax=Math.abs(v.x),side=v.x>0?'Left':'Right';
  const dark=lum&&UVa?lum(UVa.getX(i),UVa.getY(i))<.3:false;
  if(dark&&v.y>.2){const h=sstep(.36,.56,v.y);put(i,[['Head',h+.001],['Spine2',1-h+.001]]);continue}
  if(v.y>.515){put(i,[['Head',1]]);continue}
  if(v.y>.485&&ax<.07){const h=sstep(.485,.515,v.y);put(i,[['Head',h+.001],['Neck',1-h+.001]]);continue}
  // arms (sleeves + hands)
  if(ax>.095&&v.y>.31&&v.y<.5){const t=(ax-.085)/(.2-.085);const a=1-sstep(.35,.55,t),h=sstep(.65,.85,t),f=Math.max(0,1-a-h);
   const sp=1-sstep(.095,.12,ax);put(i,[[side+'Arm',a*(1-sp)+.001],[side+'ForeArm',f*(1-sp)],[side+'Hand',h*(1-sp)],['Spine2',sp]].filter(p=>p[1]>0));continue}
  // torso & robe
  if(v.y>=.22){const y=v.y;const w=[['Hips',1-sstep(.28,.36,y)],['Spine',sstep(.28,.36,y)*(1-sstep(.38,.42,y))],['Spine1',sstep(.38,.42,y)*(1-sstep(.43,.46,y))],['Spine2',sstep(.43,.46,y)]].filter(p=>p[1]>.001);put(i,w);continue}
  // tail
  const y=v.y;put(i,[['Hips',sstep(.17,.24,y)+.001],['Tail1',sstep(.1,.17,y)*(1-sstep(.17,.24,y))+.001],['Tail2',sstep(.04,.1,y)*(1-sstep(.1,.17,y))],['Tail3',1-sstep(.04,.1,y)]].filter(p=>p[1]>0))}
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(sI,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sW,4));
 const mesh=new THREE.SkinnedMesh(geo,old.material);const root=new THREE.Group();root.add(bones.Hips);root.add(mesh);root.updateMatrixWorld(true);
 mesh.bind(new THREE.Skeleton(list));return root}

function prepChar(key,gltf){
 const o=CH_OPTS[key]||{};let root=gltf.scene;let info={};
 if(o.ghost)root=buildGhost(gltf);else{const sm=skinOf(root);info=fixWeights(sm,o);if(o.tone&&sm.material&&sm.material.color){sm.material.color.setHex(o.tone)}if(o.wingRig)info.wing=addWingBones(sm);if(o.dangles)info.dangle=addDangles(sm,o.dangles)}
 root.updateMatrixWorld(true);const sm=skinOf(root);const B={};sm.skeleton.bones.forEach(b=>B[b.name.replace('mixamorig','')]=b);
 const bindW={},bindPos={};for(const n in B){bindW[n]=B[n].getWorldQuaternion(Q());bindPos[n]=B[n].getWorldPosition(new THREE.Vector3())}
 // parent info for driven bones
 const drv=DRIVEN.filter(n=>B[n]),order=[];sm.skeleton.bones.forEach(b=>{const n=b.name.replace('mixamorig','');if(drv.includes(n))order.push(n)});
 const meta={};order.forEach(n=>{const b=B[n];const p=b.parent;const pn=p&&p.isBone?p.name.replace('mixamorig',''):null;let src=null,q=p;
  while(q&&q.isBone){const qn=q.name.replace('mixamorig','');if(drv.includes(qn)){src=qn;break}q=q.parent}
  meta[n]={pn,src,parentW:pn?bindW[pn]:p.getWorldQuaternion(Q())}});
 const hipsParentInv=new THREE.Matrix4().copy(B.Hips.parent.matrixWorld).invert();
 const dirOf=(a,b)=>bindPos[b].clone().sub(bindPos[a]).normalize();
 const arm={};for(const s of ['Left','Right']){if(!B[s+'Arm'])continue;
  const up=dirOf(s+'Arm',s+'ForeArm'),fo=dirOf(s+'ForeArm',s+'Hand');arm[s]={qU:Q().setFromUnitVectors(up,DOWN),qF:Q().setFromUnitVectors(fo,DOWN),fore:fo}}
 // weapon tip: farthest vertex carried (>=.55) by the weapon hand or its children
 let blade=null;if(o.weapon){const hand=(o.weapon==='L'?'Left':'Right')+'Hand';const hb=B[hand];const ids=new Set();hb.traverse(c=>{const i=sm.skeleton.bones.indexOf(c);if(i>=0)ids.add(i)});
  const g=sm.geometry,P=g.attributes.position,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,MP=modelPos(sm);let best=0,tip=null;const hp=bindPos[hand];const v=new THREE.Vector3();
  for(let i=0;i<P.count;i++){let w=0;for(let k=0;k<4;k++)if(ids.has(si.getComponent(i,k)))w+=sw.getComponent(i,k);if(w<.55)continue;v.fromArray(MP,i*3);if(o.tipUp&&v.y<hp.y+.05)continue;const d=v.distanceTo(hp);if(d>best){best=d;tip=v.clone()}}
  if(tip&&best>.12){const inv=new THREE.Matrix4().copy(hb.matrixWorld).invert();const mid=hp.clone().lerp(tip,.45);
   blade={dir:tip.clone().sub(hp).normalize(),len:best,hand,tipLocal:tip.clone().applyMatrix4(inv),midLocal:mid.applyMatrix4(inv)}}}
 G.CHARS[key]={key,root,o,bindW,bindPos,meta,order,arm,blade,hipsParentInv,info,hipsBind:B.Hips.position.clone()};
 return G.CHARS[key]}

/* ---- pose channels ---- */
const ZERO_ARM={fwd:0,out:.12,tw:0,el:.25,wr:0},ZERO_LEG={fwd:0,out:0,kn:0};
function newPose(){return{hipY:0,hipRx:0,hipRy:0,hipRz:0,spRx:0,spRy:0,spRz:0,hdRx:0,hdRy:0,hdRz:0,aR:{...ZERO_ARM},aL:{...ZERO_ARM},lR:{...ZERO_LEG},lL:{...ZERO_LEG},aim:.45,tail:0,staffUp:0}}
const _e=new THREE.Euler(),_q1=Q(),_q2=Q(),_q3=Q(),_v1=new THREE.Vector3(),_v2=new THREE.Vector3();
const eq=(x,y,z,q)=>(q||Q()).setFromEuler(_e.set(x,y,z,'YXZ'));
function applyPose(inst,p){
 const C=inst.base,B=inst.bones,D={};
 const Hd=eq(p.hipRx,p.hipRy,p.hipRz);D.Hips=Hd;
 const sp=f=>Hd.clone().multiply(eq(p.spRx*f,p.spRy*f,p.spRz*f));D.Spine=sp(.4);D.Spine1=sp(.7);D.Spine2=sp(1);const Ch=D.Spine2;
 const hq=eq(p.hdRx,p.hdRy,p.hdRz);D.Neck=Ch.clone().multiply(Q().slerp(hq,.4));D.Head=Ch.clone().multiply(hq);
 for(const s of ['Left','Right']){const a=C.arm[s];if(!a)continue;const ch=s==='Right'?p.aR:p.aL,sg=s==='Right'?-1:1;
  const E=Q().setFromEuler(_e.set(0,0,sg*ch.out,'XYZ')).multiply(eq(-ch.fwd,0,0)).multiply(eq(0,sg*ch.tw,0));
  const base=Ch.clone().multiply(E);
  D[s+'Arm']=base.clone().multiply(a.qU);
  D[s+'ForeArm']=base.clone().multiply(eq(-ch.el,0,0)).multiply(a.qF);
  let hand=base.clone().multiply(eq(-ch.el-ch.wr,0,0)).multiply(a.qF);
  // the blade must lead the strike
  if(C.blade&&C.blade.hand===s+'Hand'){const cur=_v1.copy(C.blade.dir).applyQuaternion(hand);
   let want;if(C.o.staff){want=_v2.set(0,1,0).applyQuaternion(Ch).normalize();want.y+=1.2;want.normalize();if(p.staffUp)want.lerp(_v2.clone().copy(a.fore).applyQuaternion(D[s+'ForeArm']).normalize(),0).normalize()}
   else{const fore=a.fore.clone().applyQuaternion(D[s+'ForeArm']);want=fore.multiplyScalar(.8).add(FWD.clone().applyQuaternion(Ch)).add(_v2.set(0,.2,0)).normalize()}
   const fix=Q().setFromUnitVectors(cur.normalize(),want);hand=Q().slerp(fix,p.aim).multiply(hand)}
  D[s+'Hand']=hand}
 for(const s of ['Left','Right']){const l=s==='Right'?p.lR:p.lL,sg=s==='Right'?-1:1;const th=eq(0,p.hipRy,0).multiply(Q().setFromEuler(_e.set(0,0,sg*l.out,'XYZ'))).multiply(eq(-l.fwd,0,0));
  D[s+'UpLeg']=th;D[s+'Leg']=th.clone().multiply(eq(l.kn,0,0));D[s+'Foot']=th}
 if(B.Tail1){const t=p.tail;D.Tail1=Hd.clone().multiply(eq(.15+Math.sin(t)*.12,0,Math.sin(t*.8)*.35));D.Tail2=D.Tail1.clone().multiply(eq(.15,0,Math.sin(t-.9)*.4));D.Tail3=D.Tail2.clone().multiply(eq(.15,0,Math.sin(t-1.8)*.5))}
 // write locals, parents first
 for(const n of C.order){const m=C.meta[n],b=B[n];if(!b)continue;const d=D[n]||(m.src?D[m.src]:null)||_q3.identity();
  const world=_q1.copy(d).multiply(C.bindW[n]);
  const pd=m.src?(D[m.src]||_q3.identity()):_q3.identity();const pw=_q2.copy(pd).multiply(m.parentW);
  b.quaternion.copy(pw.invert().multiply(world));
  if(m.src&&!D[n])D[n]=pd}
 // hips height
 const hp=C.bindPos.Hips.clone();hp.y+=p.hipY;hp.applyMatrix4(C.hipsParentInv);B.Hips.position.copy(hp)}

/* ---- instances ---- */
const cInst=new Map(),dying=[];
function makeChar(key){const C=G.CHARS[key];if(!C)return null;const model=skClone(C.root);const B={};let sm=null;
 model.traverse(o=>{if(o.isBone)B[o.name.replace('mixamorig','')]=o;if(o.isSkinnedMesh){sm=o;o.frustumCulled=false;o.material=o.material.clone();o.material.emissive=new THREE.Color(0)}});
 const outer=new THREE.Group(),yaw=new THREE.Group();outer.add(yaw);yaw.add(model);mScene.add(outer);
 return{key,base:C,bones:B,model,yaw,outer,mat:sm.material,p:newPose(),sm:{},yawV:0,t:Math.random()*10,seed:Math.random()}}
const OMEGA={hipY:22,hipRx:18,hipRy:18,hipRz:18,spRx:16,spRy:16,spRz:16,hdRx:9,hdRy:9,hdRz:9,aim:14,tail:30,staffUp:12};
const OMEGA_ARM={fwd:16,out:16,tw:16,el:12,wr:10},OMEGA_LEG={fwd:24,out:24,kn:22};
function springPose(I,b,dt,boost){const a=I.p;if(!I.v)I.v=newPose(),zeroPose(I.v);const v=I.v,Z=.72;
 const step=(o,vo,key,w)=>{w*=boost;const x=o[key],t=b[key]!==undefined?b[key]:x;let vv=vo[key];const acc=w*w*(t-x)-2*Z*w*vv;vv+=acc*dt;o[key]=x+vv*dt;vo[key]=vv};
 for(const key in OMEGA)step(a,v,key,OMEGA[key]);
 for(const g of ['aR','aL'])for(const k in OMEGA_ARM){const sub=b[g];const o=a[g],vo=v[g];const w=OMEGA_ARM[k]*boost;const x=o[k];let vv=vo[k];vv+=(w*w*(sub[k]-x)-2*Z*w*vv)*dt;o[k]=x+vv*dt;vo[k]=vv}
 for(const g of ['lR','lL'])for(const k in OMEGA_LEG){const sub=b[g];const o=a[g],vo=v[g];const w=OMEGA_LEG[k]*boost;const x=o[k];let vv=vo[k];vv+=(w*w*(sub[k]-x)-2*Z*w*vv)*dt;o[k]=x+vv*dt;vo[k]=vv}}
function clampPose(p){const c=(v,a)=>Math.max(-a,Math.min(a,v));for(const k in p){if(typeof p[k]==='object'){for(const kk in p[k])p[k][kk]=c(p[k][kk],kk==='el'||kk==='kn'||kk==='fwd'?3.3:2.2)}else if(k!=='tail')p[k]=c(p[k],k==='hipY'?.2:1.6)}}
function zeroPose(p){for(const k in p){if(typeof p[k]==='object')for(const kk in p[k])p[k][kk]=0;else p[k]=0}}
function lerpPose(a,b,k){for(const key in b){const v=b[key];if(typeof v==='object'){for(const kk in v)a[key][kk]+=(v[kk]-a[key][kk])*k}else a[key]+=(v-a[key])*k}}
function angTo(a,b,k){let d=((b-a+Math.PI*3)%TAU)-Math.PI;return a+d*k}

/* pose library — returns target pose for an actor at time t */
function targetPose(I,A,t){const p=newPose();const C=I.base,o=C.o;const sp=A.speed||0,mv=sp>8;
 const run=ph=>{ // contact > down > push > peak; arms widest at peak; chest counter-rotates hips; head stays level
  const s=Math.sin(ph),c=Math.cos(ph),ph0=Math.PI/2+.35,bob=-Math.cos(2*(ph-ph0));
  p.lR.fwd=.68*s;p.lL.fwd=-.68*s;p.lR.kn=.22+Math.max(0,c)*1.15+Math.max(0,-bob)*.12;p.lL.kn=.22+Math.max(0,-c)*1.15+Math.max(0,-bob)*.12;
  const sa=Math.sin(ph-.25);p.aR.fwd=-.6*sa;p.aL.fwd=.6*sa;p.aR.el=1.15+.25*Math.max(0,sa);p.aL.el=1.15+.25*Math.max(0,-sa);p.aR.out=p.aL.out=.16;
  p.hipY=.018*bob-.01;p.hipRy=.13*s;p.hipRz=.04*Math.sin(2*(ph-ph0));p.spRx=.2;p.spRy=-.26*s;p.hdRy=.13*s;p.hdRx=-.07+.03*Math.cos(2*(ph-ph0)-.6);p.aim=.45};
 const idle=()=>{const b=Math.sin(t*2.2);p.hipY=b*.005;p.spRx=.02+b*.015;p.aR.out=p.aL.out=.17;p.aR.el=p.aL.el=.35+b*.04;p.hdRx=-b*.02;p.aim=.45;p.lR.kn=p.lL.kn=.06};
 if(o.ghost){const b=Math.sin(t*2);p.hipY=.0;p.spRx=.1+b*.04;p.spRz=Math.sin(t*1.3)*.06;p.aR.fwd=p.aL.fwd=.85+b*.1;p.aR.el=p.aL.el=.55;p.aR.wr=p.aL.wr=-.5;p.aR.out=p.aL.out=.12;p.hdRz=Math.sin(t*1.1)*.08;p.hdRx=.08;p.tail=t*3+(mv?t*2:0)}
 else if(A.hop!==undefined&&o.hop){const z=A.hop;p.aR.fwd=p.aL.fwd=1.5;p.aR.el=p.aL.el=.05;p.aR.wr=p.aL.wr=.25;p.aR.out=p.aL.out=.06;p.lR.kn=p.lL.kn=z>1?.05:.55;p.hipY=z>1?0:-.04;p.spRx=z>1?-.05:.15;p.hdRx=z>1?-.08:.1}
 else if(mv)run(t*Math.min(16,6+sp*.07));else idle();
 // weapon guard
 const wR=o.weapon==='R',wL=o.weapon==='L';
 if(o.weapon&&!mv&&!o.staff){const a=wR?p.aR:p.aL;a.fwd=.55;a.el=1.0;a.out=.22;a.wr=.1}
 if(o.staff){const a=wR?p.aR:p.aL;a.fwd=.35;a.el=1.2;a.out=.3;p.aim=.75}
 // actions
 const act=A.act,k=A.actK;
 if(act==='swing'||act==='claw'){const arm=wL?p.aL:p.aR,other=wL?p.aR:p.aL;
  if(k<.38){const e=k/.38;arm.fwd=.6+2.0*e;arm.out=.35;arm.el=.6+.9*e;arm.wr=-.7*e;p.spRy=(wL?-1:1)*.35*e;p.spRx=-.08*e;p.hdRx=-.06}
  else if(k<.62){const e=(k-.38)/.24;arm.fwd=2.6-2.3*e;arm.el=1.5-1.3*e;arm.wr=-.7+1.3*e;arm.out=.35-.2*e;p.spRy=(wL?-1:1)*(.35-.75*e);p.spRx=.05+.3*e;p.hdRx=.12*e}
  else{const e=(k-.62)/.38;arm.fwd=.3+.3*e;arm.el=.2+.6*e;arm.wr=.6-.5*e;p.spRy=(wL?-1:1)*(-.4+.4*e);p.spRx=.35-.3*e}
  other.fwd=.5;other.el=1.4;p.aim=1;p.lR.fwd=.25;p.lL.fwd=-.2;p.lR.kn=.25;p.lL.kn=.35;p.hipY=-.015}
 else if(act==='cast'){const e=Math.sin(Math.min(1,k)*Math.PI);const arm=wL?p.aR:p.aL;const a2=wL?p.aL:p.aR;
  arm.fwd=.4+1.1*e;arm.el=.9-.8*e;arm.wr=-.3*e;arm.out=.2;p.spRx=.12*e;p.spRy=(wL?1:-1)*.2*e;if(o.staff){a2.fwd=.6+1.4*e;a2.el=1.0-.6*e}else{a2.fwd=.3;a2.el=1.2}p.aim=.7}
 else if(act==='raise'){const e=Math.min(1,k*3);p.aR.fwd=p.aL.fwd=2.8*e;p.aR.out=p.aL.out=.5;p.aR.el=p.aL.el=.3;p.spRx=-.18*e;p.hdRx=-.35*e;p.aim=.6}
 else if(act==='spread'){p.aR.out=p.aL.out=1.35;p.aR.fwd=p.aL.fwd=.3;p.aR.el=p.aL.el=.15;p.spRx=-.1;p.hdRx=-.15;p.hipY=.01}
 else if(act==='crouch'){p.lR.kn=p.lL.kn=.95;p.lR.fwd=p.lL.fwd=.45;p.hipY=-.08;p.spRx=.35;p.aR.fwd=p.aL.fwd=2.7;p.aR.el=p.aL.el=.9;p.aim=1}
 else if(act==='air'){p.lR.kn=p.lL.kn=1.25;p.lR.fwd=p.lL.fwd=.9;p.spRx=-.12;p.aR.fwd=p.aL.fwd=2.9;p.aR.el=p.aL.el=.5;p.aR.out=p.aL.out=.3;p.aim=1}
 else if(act==='smash'){p.lR.kn=p.lL.kn=.75;p.lR.fwd=.6;p.lL.fwd=-.3;p.hipY=-.07;p.spRx=.55;p.aR.fwd=p.aL.fwd=.7;p.aR.el=p.aL.el=.15;p.hdRx=.2;p.aim=1}
 else if(act==='windup'){p.spRx=-.2;p.lR.kn=p.lL.kn=.5;p.lR.fwd=.3;p.lL.fwd=-.35;p.hipY=-.04;const a=wL?p.aL:p.aR;a.fwd=2.7;a.el=1.1;a.wr=-.6;(wL?p.aR:p.aL).fwd=.6;p.aim=1}
 else if(act==='charge'){run(t*18);p.spRx=.5;p.hdRx=-.25;const a=wL?p.aL:p.aR;a.fwd=1.2;a.el=.3;a.wr=.3;p.aim=.8}
 else if(act==='dash'){p.spRx=.55;p.hdRx=-.3;p.aR.fwd=p.aL.fwd=-.9;p.aR.el=p.aL.el=.3;p.lR.fwd=.8;p.lL.fwd=-.7;p.lR.kn=.6;p.lL.kn=.9;p.aim=.5}
 if(o.monk)monkPose(p,A,t,mv);
 if(o.beast)beastPose(p,A,t,mv);
 if(A.hurt>0){const h=Math.min(1,A.hurt*4);p.spRx-=.3*h;p.hdRx-=.35*h;p.hdRz+=.25*h*(I.seed>.5?1:-1);p.aR.out+=.4*h;p.aL.out+=.4*h}
 return p}

/* ---- 慧觉 monk: unarmed martial body language (prayer hand, palm strikes, horse stance) ---- */
const sm01=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function prayR(p,t,bob){p.aR.fwd=.62+bob;p.aR.el=1.95;p.aR.out=-.12;p.aR.tw=.35;p.aR.wr=.15}
function monkPose(p,A,t,mv){const act=A.act,k=A.actK||0;
 if(!act||act==='dash'){
  if(mv){prayR(p,t,.06*Math.sin(t*12));p.spRy*=.6}
  else{const b=Math.sin(t*2.2);prayR(p,t,.02*b);p.aL.fwd=.12;p.aL.el=.45+.05*b;p.aL.out=.14;p.aL.wr=.1;p.spRz=Math.sin(t*.9)*.02;p.hdRz=Math.sin(t*.7)*.03}
  return}
 const R=p.aR,L=p.aL;const keep=mv?[{...p.lR},{...p.lL},p.hipY,p.hipRy]:null;
 if(act==='palm'){ // 如来神掌: coil -> explosive lunge -> hold -> recover
  const w=sm01(0,.3,k),s=sm01(.3,.42,k),r=sm01(.72,1,k);
  R.fwd=.3-.55*w+(1.8*s)*(1-r*.7);R.el=.9+1.1*w-1.95*s*(1-r*.5);R.out=.1+.25*w-.38*s;R.wr=-.2*w+1.35*s*(1-r);R.tw=0;
  L.fwd=.4+.6*w-.6*s;L.el=1.2+.5*w-.3*s;L.out=.2;
  p.spRy=-.5*w+.85*s*(1-r*.8);p.spRx=.08*w+.25*s*(1-r);p.hdRx=.1*s*(1-r);p.hdRy=.3*w-.4*s*(1-r);
  p.lR.fwd=.1*w+.6*s*(1-r);p.lR.kn=.35*w+.5*s*(1-r);p.lL.fwd=-.15*w-.45*s*(1-r);p.lL.kn=.4*w+.15*s;p.hipY=-.03*w-.05*s*(1-r);p.hipRy=.2*s*(1-r);p.aim=0}
 else if(act==='pray'){ // 六字真言: palms meet, bow, chant, then fling the seals outward
  const g=sm01(0,.25,k),o=sm01(.62,.78,k),r=sm01(.85,1,k);const ch=Math.sin(t*28)*.03*(1-o);
  for(const a of [R,L]){a.fwd=.7+ch;a.el=2.0;a.out=-.3;a.tw=-.9;a.wr=.1}
  if(o>0)for(const a of [R,L]){a.fwd=.7+.85*o;a.el=2.0-1.75*o;a.out=-.3+.75*o;a.tw=-.9+.9*o;a.wr=.1+1.2*o}
  p.hdRx=.32*g*(1-o)-.15*o;p.spRx=.15*g*(1-o)-.12*o;p.lR.kn=p.lL.kn=.15*g;p.hipY=-.012*g;
  if(r>0){R.fwd+=(.62-R.fwd)*r;R.el+=(1.95-R.el)*r;R.out+=(-.12-R.out)*r}}
 else if(act==='bell'){ // 金钟罩: sink into horse stance, palms press the dome outward
  const d=sm01(0,.3,k),u=sm01(.3,.55,k),r=sm01(.85,1,k)*0;
  p.lR.out=p.lL.out=.42*d;p.lR.kn=p.lL.kn=.85*d;p.lR.fwd=p.lL.fwd=.42*d;p.hipY=-.075*d;p.spRx=.05*d-.12*u;p.hdRx=-.1*u;
  for(const a of [R,L]){a.fwd=.7+.25*d-.2*u;a.el=1.9-1.5*u;a.out=-.15+1.05*u;a.wr=.1+1.1*u;a.tw=.2}}
 else if(act==='vsmash'){ // 降魔杵: rise, both fists overhead, slam the ground
  const up=sm01(0,.38,k),dn=sm01(.38,.5,k),r=sm01(.8,1,k);
  const fwd=.3+2.6*up-(2.0)*dn;R.fwd=L.fwd=fwd*(1-r)+.3*r;R.el=L.el=.9-.5*up-.3*dn;R.out=L.out=.25-.18*up;R.wr=L.wr=-.3*up+.4*dn;
  p.spRx=-.32*up+(.95)*dn*(1-r);p.hdRx=-.3*up+.25*dn*(1-r);p.hipY=.025*up*(1-dn)-.085*dn*(1-r);
  p.lR.kn=p.lL.kn=.12*up*(1-dn)+.95*dn*(1-r);p.lR.fwd=.65*dn*(1-r);p.lL.fwd=-.35*dn*(1-r);p.lR.out=p.lL.out=.15*dn}
 else if(act==='flick'){ // 佛珠: left hand casts the rosary in a wide arc
  const a=sm01(0,.22,k),f=sm01(.22,.5,k),r=sm01(.75,1,k);prayR(p,t,0);
  L.fwd=.4+.7*a-.3*f;L.el=1.6*a*(1-f)+.25*f;L.out=-.3*a+1.45*f*(1-r)+.14*r;L.wr=-.5*a+.6*f;
  p.spRy=-.35*a+.55*f*(1-r);p.hdRy=.25*f*(1-r);p.lL.fwd=.2*f*(1-r);p.lR.kn=.15*f}
 if(keep){Object.assign(p.lR,keep[0]);Object.assign(p.lL,keep[1]);p.hipY=keep[2];p.hipRy=keep[3]}
}

/* ---- wolf king: predator body language (hunched prowl, claw rakes, pounce, howl) ---- */
function beastPose(p,A,t,mv){const act=A.act,k=A.actK||0,R=p.aR,L=p.aL;
 if(!act){p.spRx+=.22;p.hdRx-=.12;for(const [a,s] of [[R,1],[L,-1]]){a.out=.35;a.el=Math.max(a.el,.9);a.fwd+=.25;a.wr=.5}
  if(!mv){const b=Math.sin(t*2.6);p.spRx+=.04*b;p.hipY=-.02;p.lR.kn=p.lL.kn=.35;p.lR.out=p.lL.out=.12}return}
 if(act==='windup'){p.spRx=.55;p.hdRx=-.35;p.hipY=-.06;p.lR.kn=p.lL.kn=1.0;p.lR.fwd=.55;p.lL.fwd=-.35;for(const a of [R,L]){a.fwd=-.6;a.el=1.1;a.out=.45;a.wr=.6}}
 else if(act==='charge'){p.spRx=.75;p.hdRx=-.5;for(const a of [R,L]){a.fwd=1.5;a.el=.25;a.out=.3;a.wr=-.6}}
 else if(act==='crouch'){p.spRx=.65;p.hdRx=-.45;p.hipY=-.09;p.lR.kn=p.lL.kn=1.35;p.lR.fwd=p.lL.fwd=.75;p.lR.out=p.lL.out=.2;for(const a of [R,L]){a.fwd=-.35;a.el=1.3;a.out=.5;a.wr=.7}}
 else if(act==='air'){p.spRx=.35;p.hdRx=-.3;p.lR.kn=p.lL.kn=1.5;p.lR.fwd=p.lL.fwd=1.0;for(const a of [R,L]){a.fwd=2.2;a.el=.5;a.out=.55;a.wr=-.8}}
 else if(act==='smash'){p.spRx=.85;p.hdRx=-.2;p.hipY=-.1;p.lR.kn=p.lL.kn=1.4;p.lR.fwd=.85;p.lL.fwd=.3;p.lR.out=p.lL.out=.3;for(const a of [R,L]){a.fwd=1.0;a.el=.2;a.out=.35;a.wr=.4}}
 else if(act==='swing'){ // alternating claw rake: cock high, rip down & across
  const left=(Math.floor((A.actK||0)*0)+(A.side||0))%2,w=Math.min(1,k/.3),st=Math.max(0,Math.min(1,(k-.3)/.35));const a=R,o=L;
  a.fwd=.4+2.4*w-2.6*st;a.el=1.6*w*(1-st)+.25*st;a.out=.6*w-.35*st;a.wr=-.6*w+1.2*st;a.tw=-.4*st;
  o.fwd=.6;o.el=1.3;o.out=.4;p.spRy=.55*w-.9*st;p.spRx=.15+.45*st;p.hdRx=-.2*w+.1*st;p.hdRy=-.2*w+.3*st;p.lR.fwd=.45*st;p.lR.kn=.4+.4*st;p.lL.fwd=-.3*st}
 else if(act==='raise'){ // howl at the sky
  const u=Math.min(1,k*2.5);p.hdRx=-.75*u;p.spRx=-.32*u;p.hipY=-.02*u;for(const a of [R,L]){a.fwd=.2+.3*u;a.el=.6;a.out=.25+.9*u;a.wr=.6}p.lR.out=p.lL.out=.25*u;p.lR.kn=p.lL.kn=.3*u}
 else if(act==='cast'){p.spRx=.3;p.hdRx=-.35;R.fwd=1.3;R.el=.4;R.out=.2;R.wr=-.4;L.fwd=-.3;L.el=1.2;L.out=.4}
}

/* ---- demon wings: bat-wing membrane with finger bones, flapped procedurally ---- */
let WING_TEX=null;
function wingTex(){if(WING_TEX)return WING_TEX;const c=document.createElement('canvas');c.width=256;c.height=256;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,256,256,0);g.addColorStop(0,'#2a0006');g.addColorStop(.5,'#7a0c18');g.addColorStop(1,'#c8202e');x.fillStyle=g;x.fillRect(0,0,256,256);
 x.strokeStyle='rgba(255,120,120,.35)';x.lineWidth=2;for(let i=0;i<26;i++){x.beginPath();let px=0,py=256;x.moveTo(px,py);for(let s=0;s<6;s++){px+=rnd(20,50);py-=rnd(20,50);x.lineTo(px,py)}x.stroke()}
 WING_TEX=new THREE.CanvasTexture(c);WING_TEX.colorSpace=THREE.SRGBColorSpace;return WING_TEX}
function wingMesh(col){ // right wing in +x; root at origin. Fingers fan out; scalloped membrane between them
 const tips=[[1.05,.62],[1.18,.18],[.95,-.22],[.55,-.45]],arm=[.42,.38];
 const sh=new THREE.Shape();sh.moveTo(0,0);sh.lineTo(arm[0],arm[1]);sh.lineTo(tips[0][0],tips[0][1]);
 for(let i=1;i<tips.length;i++){const a=tips[i-1],b=tips[i];const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;const ix=mx-(mx-arm[0])*.38,iy=my-(my-arm[1])*.38;sh.quadraticCurveTo(ix,iy,b[0],b[1])}
 sh.quadraticCurveTo(.2,-.25,0,-.05);sh.lineTo(0,0);
 const geo=new THREE.ShapeGeometry(sh,10);const uv=geo.attributes.uv,P=geo.attributes.position;for(let i=0;i<P.count;i++)uv.setXY(i,(P.getX(i)+.1)/1.3,(P.getY(i)+.5)/1.2);
 const mat=new THREE.MeshStandardMaterial({map:wingTex(),color:col||0xffffff,side:THREE.DoubleSide,roughness:.55,metalness:.1,emissive:new THREE.Color(0x300004)});
 const g=new THREE.Group();const mem=new THREE.Mesh(geo,mat);g.add(mem);
 const bm=new THREE.MeshStandardMaterial({color:0x1a0a08,roughness:.4,metalness:.3});
 const bone=(a,b,r)=>{const v=new THREE.Vector3(b[0]-a[0],b[1]-a[1],0),l=v.length();const m=new THREE.Mesh(new THREE.CylinderGeometry(r*.6,r,l,6),bm);m.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,.004);m.rotation.z=Math.atan2(v.y,v.x)-Math.PI/2;g.add(m)};
 bone([0,0],arm,.035);for(const t of tips)bone(arm,t,.018);
 const claw=new THREE.Mesh(new THREE.ConeGeometry(.04,.14,6),bm);claw.position.set(arm[0]+.02,arm[1]+.07,0);g.add(claw);
 return{g,mats:[mat,bm]}}
function attachWings(I,col){const W={L:new THREE.Group(),R:new THREE.Group()};const r=wingMesh(col),l=wingMesh(col);W.R.add(r.g);l.g.scale.x=-1;W.L.add(l.g);
 W.root=new THREE.Group();W.root.add(W.L,W.R);I.yaw.add(W.root);W.ph=Math.random()*6;I.wings=W}
const _wv=new THREE.Vector3();
function updateWings(I,A,dt,sc){const W=I.wings,o=A.wings;const b=I.bones.Spine2||I.bones.Spine1;if(!b)return;
 b.getWorldPosition(_wv);I.yaw.worldToLocal(_wv);W.root.position.set(_wv.x,_wv.y+sc*.03,_wv.z-sc*.09);
 const fly=o.fly,act=A.act;const rate=fly?9:act==='spread'?5:2.2;W.ph+=dt*rate;const s=Math.sin(W.ph);
 let open,beat;if(fly||act==='spread'||act==='air'){open=1;beat=.55*s}else if(act==='raise'){open=.9;beat=.2*s}else{open=.35+.06*s;beat=.06*s}
 W.open=(W.open||0)+(open-(W.open||0))*Math.min(1,dt*6);const sz=sc*(.4+.16*W.open);
 for(const [g,sg] of [[W.R,1],[W.L,-1]]){g.scale.setScalar(sz);g.rotation.set(0,0,0);g.rotation.order='YZX';
  g.rotation.y=sg*(-1.15+.95*W.open);g.rotation.z=sg*(.15+beat);g.rotation.x=-.25}}

function flapBones(I,A,dt){const C=I.base;if(!C.wingAx){const qi=C.bindW.Spine2.clone().invert();C.wingAx={z:V3(0,0,1).applyQuaternion(qi),y:V3(0,1,0).applyQuaternion(qi),x:V3(1,0,0).applyQuaternion(qi)}}
 const o=A.wings||{},act=A.act,fly=o.fly;const W=I.wst||(I.wst={ph:Math.random()*6,open:0});
 const rate=fly?8.5:act==='spread'?5:act==='raise'?3.5:1.6;W.ph+=dt*rate;const s=Math.sin(W.ph),c=Math.cos(W.ph);
 const tgt=fly||act==='spread'||act==='air'?1:act==='raise'||act==='charge'?.7:act==='crouch'||act==='windup'?.5:.15;W.open+=(tgt-W.open)*Math.min(1,dt*5);
 // downstroke is fast & powerful, upstroke slower: skew the sine
 const beat=(fly?.75:act==='spread'?.45:.08)*(s>0?s:s*.6)*W.open+.04*Math.sin(W.ph*.5);
 for(const [n,sg] of [['WingL',1],['WingR',-1]]){const b=I.bones[n];if(!b)continue;
  const q=Q().setFromAxisAngle(C.wingAx.z,sg*(beat+.25*W.open-.05)).multiply(Q().setFromAxisAngle(C.wingAx.y,-sg*(.55*(1-W.open)-.15*W.open+.12*c*W.open*(fly?1:0)))).multiply(Q().setFromAxisAngle(C.wingAx.x,-.1*W.open));
  b.quaternion.copy(q)}}

/* ---- secondary motion: extra spring bones for hair, headband tails and cape ---- */
const clampD=(v,a,b)=>Math.max(a,Math.min(b,v));
const ss01=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function addDangles(sm,defs){
 sm.updateMatrixWorld(true);const sk=sm.skeleton,B={};sk.bones.forEach(b=>B[b.name.replace('mixamorig','')]=b);
 const MP=modelPos(sm),g=sm.geometry,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,P=g.attributes.position;
 const bones=[...sk.bones],inv=[...sk.boneInverses];const out=[];
 for(const d of defs){const par=B[d.parent];const pi=sk.bones.indexOf(par);const deq=new THREE.Matrix4().copy(par.matrixWorld).multiply(sk.boneInverses[pi]);
  const b=new THREE.Bone();b.name=d.name;par.add(b);par.updateMatrixWorld(true);b.position.copy(par.worldToLocal(V3(...d.root)));b.updateMatrixWorld(true);
  bones.push(b);inv.push(new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(deq));d.idx=bones.length-1;out.push(d.name)}
 let n=0;for(let i=0;i<P.count;i++){const x=MP[i*3],y=MP[i*3+1],z=MP[i*3+2];let best=null,bw=0;for(const d of defs){const w=d.w(x,y,z);if(w>bw){bw=w;best=d}}if(!best||bw<=0)continue;n++;
  const id=[0,1,2,3].map(k=>si.getComponent(i,k)),wt=[0,1,2,3].map(k=>sw.getComponent(i,k)*(1-bw));let m=0;for(let k=1;k<4;k++)if(wt[k]<wt[m])m=k;id[m]=best.idx;wt[m]=bw;const sum=wt.reduce((a,b)=>a+b,0)||1;si.setXYZW(i,...id);sw.setXYZW(i,...wt.map(v=>v/sum))}
 si.needsUpdate=sw.needsUpdate=true;sm.bind(new THREE.Skeleton(bones,inv),sm.bindMatrix);return n}
const _dv=new THREE.Vector3(),_dq=new THREE.Quaternion();
function updateDangles(I,A,dt){const C=I.base,o=C.o;if(!o.dangles)return;
 if(!C.dAx){C.dAx={};for(const d of o.dangles){const qi=C.bindW[d.parent].clone().invert();C.dAx[d.name]={x:V3(1,0,0).applyQuaternion(qi),z:V3(0,0,1).applyQuaternion(qi)}}}
 const st=I.dst||(I.dst={});dt=Math.min(dt,1/20);const t=performance.now()/1000;
 // character velocity in its own facing frame (forward / sideways), from frame-to-frame motion
 const yaw=I.yaw.rotation.y,px=A.x,py=A.y;if(st.px===undefined){st.px=px;st.py=py;st.vf=0;st.vl=0;st.yaw=yaw}
 const vx=(px-st.px)/Math.max(dt,1e-3),vy=(py-st.py)/Math.max(dt,1e-3);st.px=px;st.py=py;
 const fwdX=Math.sin(yaw),fwdY=Math.cos(yaw);const vf=vx*fwdX+vy*fwdY,vl=vx*fwdY-vy*fwdX;const af=(vf-st.vf)/Math.max(dt,1e-3),al=(vl-st.vl)/Math.max(dt,1e-3);st.vf+= (vf-st.vf)*.5;st.vl+=(vl-st.vl)*.5;
 let wy=(yaw-st.yaw);wy=Math.atan2(Math.sin(wy),Math.cos(wy))/Math.max(dt,1e-3);st.yaw=yaw;
 const act=A.act,burst=act==='swing'||act==='spread'||act==='charge'||act==='dash'?1:0;
 for(const d of o.dangles){const b=I.bones[d.name];if(!b)continue;const s_=st[d.name]||(st[d.name]={p:0,pv:0,r:0,rv:0});
  const sp=Math.min(1,Math.abs(vf)/260);
  // trailing: moving forward swings it back (pitch), turning / strafing swings it sideways (roll); acceleration kicks it
  let tp=-(.55*sp+clampD(af*.0009,-.5,.5))*d.lag-(burst?.25*d.lag:0),tr=clampD(-vl*.0016-wy*.07,-.7,.7)*d.lag;
  if(d.flut){tp+=d.flut*(.05+.14*sp)*Math.sin(t*(11+d.k*.3)+d.k);tr+=d.flut*(.04+.12*sp)*Math.sin(t*9.3+d.k*.7)}
  const w=d.k,ze=d.z;s_.pv+=(-w*w*(s_.p-tp)-2*ze*w*s_.pv)*dt;s_.p+=s_.pv*dt;s_.rv+=(-w*w*(s_.r-tr)-2*ze*w*s_.rv)*dt;s_.r+=s_.rv*dt;
  s_.p=clampD(s_.p,-1.1,.6);s_.r=clampD(s_.r,-.8,.8);const ax=C.dAx[d.name];
  b.quaternion.setFromAxisAngle(ax.x,-s_.p*DSIGN).multiply(_dq.setFromAxisAngle(ax.z,s_.r))}}
let DSIGN=1;G._dsign=v=>DSIGN=v;

/* ---- live 3D tornado: layered twisting funnel shells + rising debris ---- */
const TOR=new Map();let torGeo=null;
function torMat(col,speed,dens,alpha){return new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
 uniforms:{uT:{value:0},uC:{value:new THREE.Color(col)},uA:{value:alpha},uS:{value:speed},uD:{value:dens},uSeed:{value:Math.random()*50}},
 vertexShader:`uniform float uT,uS,uSeed;varying vec2 vUv;varying float vF;void main(){vUv=uv;vec3 p=position;float h=p.y+.5;
  float sway=sin(h*4.2-uT*2.3+uSeed)*.16*h+sin(h*9.-uT*4.1)*.04*h;p.x+=sway;p.z+=cos(h*3.7-uT*1.9+uSeed)*.08*h;
  vec4 mv=modelViewMatrix*vec4(p,1.);vec3 n=normalize(normalMatrix*normal);vF=1.-abs(n.z);gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform float uT,uS,uD,uA,uSeed;uniform vec3 uC;varying vec2 vUv;varying float vF;
  float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
  void main(){float h=vUv.y;vec2 q=vec2(vUv.x*uD+h*4.8-uT*uS,h*2.4-uT*.7);
   q.x=mod(q.x,uD);float n=vn(vec2(q.x*2.,q.y*1.3))*.55+vn(vec2(q.x*5.,q.y*4.+uSeed))*.3+vn(vec2(q.x*11.,q.y*9.))*.15;
   float streak=smoothstep(.36,.74,n);float edge=smoothstep(0.,.12,h)*smoothstep(1.,.72,h);
   float a=streak*edge*(.35+.65*vF)*uA;vec3 c=mix(uC,vec3(1.),smoothstep(.7,.95,n)*.6);gl_FragColor=vec4(c*a,a);}`})}
function makeTornado(col){if(!torGeo){torGeo=new THREE.CylinderGeometry(1,1,1,40,28,true);const P=torGeo.attributes.position;for(let i=0;i<P.count;i++){const y=P.getY(i),h=y+.5,r=.1+.9*Math.pow(h,1.7);const x=P.getX(i),z=P.getZ(i),l=Math.hypot(x,z)||1;P.setXYZ(i,x/l*r,y,z/l*r)}torGeo.computeVertexNormals()}
 const g=new THREE.Group(),inner=new THREE.Group();g.add(inner);inner.rotation.x=.3;
 const shells=[[1.0,2.6,6,.95],[.72,4.2,9,.8],[1.22,1.5,4,.45],[.45,6.5,7,.7]].map(([sc,sp,de,al])=>{const m=new THREE.Mesh(torGeo,torMat(col,sp,de,al));m.scale.set(sc,1,sc);m.position.y=.5;m.frustumCulled=false;inner.add(m);return m});
 const N=70,pg=new THREE.BufferGeometry(),pp=new Float32Array(N*3),seed=[];for(let i=0;i<N;i++)seed.push({a:Math.random()*6.28,h:Math.random(),s:.7+Math.random()*.6});pg.setAttribute('position',new THREE.BufferAttribute(pp,3));
 const pm=new THREE.PointsMaterial({color:new THREE.Color(col).lerp(new THREE.Color(0xffffff),.4),size:5,sizeAttenuation:false,map:TEX_GLOW,transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending});
 const pts=new THREE.Points(pg,pm);pts.frustumCulled=false;inner.add(pts);fScene.add(g);return{g,inner,shells,pts,seed,t:Math.random()*9}}
G.tornadoes=(list,dt)=>{if(!G.ready)return;const seen=new Set();
 for(const o of list){let T=TOR.get(o.key);if(!T){T=makeTornado(o.col);TOR.set(o.key,T)}seen.add(o.key);T.t+=dt;
  T.g.position.set(o.x,-o.y,o.y+50);T.g.scale.set(o.r,o.h,o.r);T.shells.forEach(m=>{m.material.uniforms.uT.value=T.t;m.material.uniforms.uA.value=(m.material.uniforms.uA.value0??(m.material.uniforms.uA.value0=m.material.uniforms.uA.value))*o.a});
  T.inner.rotation.y=T.t*.5;const P=T.pts.geometry.attributes.position;
  T.seed.forEach((d,i)=>{d.h+=dt*.45*d.s;if(d.h>1){d.h=0;d.a=Math.random()*6.28}d.a+=dt*(7.5-4*d.h)*d.s;const rr=(.1+.9*Math.pow(d.h,1.7))*1.05,hh=d.h,sw=Math.sin(hh*4.2-T.t*2.3)*.16*hh;
   P.setXYZ(i,Math.cos(d.a)*rr+sw,hh,Math.sin(d.a)*rr)});P.needsUpdate=true;T.pts.material.opacity=o.a}
 for(const [k,T] of TOR)if(!seen.has(k)){fScene.remove(T.g);T.shells.forEach(m=>m.material.dispose());T.pts.geometry.dispose();TOR.delete(k)}};

G.charsReady=()=>charsReady;
G.lowQuality=()=>{if(G._low)return;G._low=true;pr=1;R.setPixelRatio(1);resize();console.log('G3D: low quality mode')};
G.hasChar=k=>!!G.CHARS[k];
G.syncChars=(S)=>{
 if(!charsReady)return;const seen=new Set();const dt=S.dt||.016;
 for(const A of S.actors){let I=cInst.get(A.obj);if(!I){I=makeChar(A.key);if(!I)continue;cInst.set(A.obj,I);I.yawV=A.yaw||0;I.p=newPose()}
  seen.add(A.obj);
  if(!A.frozen)I.t+=dt*(A.animRate||1);
  const tp=targetPose(I,A,I.t);if(!A.frozen){const sdt=Math.min(dt,1/20),n=Math.ceil(sdt/(1/120));for(let q=0;q<n;q++)springPose(I,tp,sdt/n,A.act?1.7:1);clampPose(I.p);I.p.tail=tp.tail}
  applyPose(I,I.p);
  I.yawV=angTo(I.yawV,A.yaw,Math.min(1,dt*(A.act==='charge'||A.act==='dash'?20:10)));
  const sc=A.size;I.outer.position.set(A.x,-(A.y-(A.z||0)),A.y);
  if(I.base.o&&I.base.o.dangles)updateDangles(I,A,dt);
  if(A.wings){if(I.bones.WingL)flapBones(I,A,dt);else{if(!I.wings)attachWings(I,A.wings.col);updateWings(I,A,dt,sc)}}
  if(A.tint&&!I.tinted){I.tinted=1;I.mat.color.setHex(A.tint)}I.outer.rotation.x=.3+(A.tilt||0);I.yaw.rotation.y=I.yawV+(A.spin||0);
  I.model.scale.set(sc*(A.sx||1),sc*(A.sy||1),sc*(A.sx||1));
  const m=I.mat;const fl=A.flash||0;
  if(fl>0)m.emissive.setRGB(fl,fl,fl);else if(A.frozen)m.emissive.setRGB(.15,.35,.5);else if(A.burn)m.emissive.setRGB(.35*Math.random()+.1,.08,0);else if(A.enrage)m.emissive.setRGB(.25+.1*Math.sin(S.time*10),0,0);else m.emissive.setRGB(0,0,0);
  if(A.alpha!==undefined&&A.alpha<1){m.transparent=true;m.opacity=A.alpha}else if(m.transparent){m.transparent=false;m.opacity=1}
  if(C_TIP&&I.base.blade&&A.trail&&!window.__noTrail&&A.act!=='charge')weaponTrail(I,A,S.time)}
 for(const [obj,I] of cInst)if(!seen.has(obj)){cInst.delete(obj);if(obj.dead&&dying.length<40){I.dieT=0;dying.push(I)}else mScene.remove(I.outer);if(I.trail)I.trail.dispose()}
 for(let i=dying.length-1;i>=0;i--){const I=dying[i];I.dieT+=dt;const k=Math.min(1,I.dieT/.42);
  const p=I.p;p.spRx=-.3*k;p.hdRx=-.4*k;p.lR.kn=p.lL.kn=.9*k;p.aR.out=p.aL.out=.6+.6*k;p.aR.fwd=p.aL.fwd=.3;applyPose(I,p);
  I.outer.rotation.x=.3-1.25*k*k;I.mat.emissive.setRGB(.5*(1-k),.5*(1-k),.5*(1-k));
  if(I.dieT>.42){const f=Math.min(1,(I.dieT-.42)/.25);I.mat.transparent=true;I.mat.opacity=1-f;I.model.scale.multiplyScalar(1-.02)}
  if(I.dieT>.67){mScene.remove(I.outer);dying.splice(i,1)}}
};
const C_TIP=true;
function weaponTrail(I,A,time){const bl=I.base.blade;const hb=I.bones[bl.hand];if(!hb)return;
 if(!I.trail)I.trail=new Ribbon(A.trailCol||0xffd0a0,16,.15);
 hb.updateWorldMatrix(true,false);const t2=bl.tipLocal.clone().applyMatrix4(hb.matrixWorld),b2=bl.midLocal.clone().applyMatrix4(hb.matrixWorld);
 if(A.act==='swing'||A.act==='claw'||A.act==='smash')I.trail.push(b2.x,-b2.y,t2.x,-t2.y,time);I.trail.update(time)}
G.clearChars=()=>{for(const [o,I] of cInst){mScene.remove(I.outer);if(I.trail)I.trail.dispose()}cInst.clear();dying.forEach(I=>mScene.remove(I.outer));dying.length=0};

/* ---- loading ---- */
const CHAR_FILES=['c_warrior','c_chibi','c_sage','c_monk','c_axe','c_bloodlord','c_bloodgen','c_zombie','c_wolf','c_ghost','c_skeleton','c_imp','c_purple','c_demonwarrior','c_skking','c_emperor'];
G.charProgress=0;
async function loadChars(){
 while(!G.ready&&!G.failed)await new Promise(r=>setTimeout(r,200));if(G.failed)return;
 const L=new GLTFLoader();L.setMeshoptDecoder(MeshoptDecoder);let n=0;
 await Promise.all(CHAR_FILES.map(f=>fetch('chars/'+f+'.json').then(r=>{if(!r.ok)throw 0;return r.text()}).then(t=>L.parseAsync(t,'chars/')).then(g=>{prepChar(f,g);G.charProgress=++n/CHAR_FILES.length}).catch(e=>console.warn('char',f,e))));
 charsReady=Object.keys(G.CHARS).length>0;
}
loadChars();
/* ---- Daniel's rigged Tripo loong: a travelling wave runs head→tail down the spine chain ---- */
G.DRAGON=null;let DSG=-1;G._dsg=v=>DSG=v;
(async()=>{try{const L=new GLTFLoader();L.setMeshoptDecoder(MeshoptDecoder);const t=await (await fetch('chars/c_dragon.json')).text();const g=await L.parseAsync(t,'chars/');
 const root=g.scene;root.updateMatrixWorld(true);const sm=skinOf(root);const B={};sm.skeleton.bones.forEach(b=>B[b.name.replace(/^tripo::|^tripo/,'')]=b);
 const bw={};for(const n in B)bw[n]=B[n].getWorldQuaternion(Q());const ax=(n,v)=>v.clone().applyQuaternion(bw[n].clone().invert());
 const chain=['Spine_0','Spine_1','Spine_2','Spine_3','Spine_4','Spine_5','Tail_0','Tail_1','Tail_2','Tail_3'].filter(n=>B[n]);
 const neck=['Head_0','Head_1','Head_2','Head_3','Head_4'].filter(n=>B[n]);
 const limbs=['0_Right_Limb_0','0_Left_Limb_0','1_Right_Limb_0','1_Left_Limb_0'].filter(n=>B[n]);
 const knees=['0_Right_Limb_1','0_Left_Limb_1','1_Right_Limb_1','1_Left_Limb_1'].filter(n=>B[n]);
 const whisk=Object.keys(B).filter(n=>/^bone_(1[6-9]|2\d|3[0-7])$/.test(n));
 const meta={};for(const n of [...chain,...neck,...limbs,...knees,...whisk])meta[n]={q0:B[n].quaternion.clone(),side:ax(n,V3(0,0,1)),up:ax(n,V3(0,1,0)),x:B[n].getWorldPosition(V3()).x};
 const xRoot=B.Root?B.Root.getWorldPosition(V3()).x:0,xHead=B.Head_5?B.Head_5.getWorldPosition(V3()).x+.04:.48;
 root.traverse(o=>{if(o.isMesh){o.frustumCulled=false;if(o.material){o.material.envMapIntensity=1.2;o.material.emissive=new THREE.Color(0x0a2030)}}});
 G.DRAGON={root,chain,neck,limbs,knees,whisk,meta,xRoot,xHead}}catch(e){console.warn('dragon',e)}})();
function makeDragon(){const D=G.DRAGON;const model=skClone(D.root);const B={};model.traverse(o=>{if(o.isBone)B[o.name.replace(/^tripo::|^tripo/,'')]=o});
 const tilt=new THREE.Group(),flip=new THREE.Group(),outer=new THREE.Group();tilt.add(model);flip.add(tilt);outer.add(flip);tilt.rotation.x=.38;return{outer,flip,tilt,model,B,ph:Math.random()*6,ang:null}}
function poseDragon(I,dt,spd,bend){const D=G.DRAGON,M=D.meta,B=I.B;I.ph+=dt*(6+spd*.01);const ph=I.ph,_q=Q();bend=bend||{};
 const rot=(n,axis,a)=>{const b=B[n];if(!b)return;b.quaternion.copy(M[n].q0).multiply(_q.setFromAxisAngle(M[n][axis],a))};
 const rot2=(n,a1,a2)=>{const b=B[n];if(!b)return;b.quaternion.copy(M[n].q0).multiply(_q.setFromAxisAngle(M[n].side,a1)).multiply(Q().setFromAxisAngle(M[n].up,a2))};
 // body: vertical S-wave travelling down the body + a softer lateral sway, amplitude grows toward the tail
 D.chain.forEach((n,i)=>{const k=i/(D.chain.length-1);rot2(n,(bend[n]||0)+(.07+.05*k)*Math.sin(ph-i*.75),(.1+.1*k)*Math.sin(ph*.7-i*.6))});
 // neck counters the wave so the head stays level and locked on its prey
 D.neck.forEach((n,i)=>rot2(n,(bend[n]||0)-.05*Math.sin(ph+.5-i*.3),-.05*Math.sin(ph*.5)));
 // legs paddle through the clouds, front and rear pairs in opposition; knees fold on the recovery stroke
 D.limbs.forEach((n,i)=>{const p=ph*1.0+(i%2?Math.PI:0)+(i>1?Math.PI*.5:0);rot(n,'side',.55*Math.sin(p))});
 D.knees.forEach((n,i)=>{const p=ph*1.0+(i%2?Math.PI:0)+(i>1?Math.PI*.5:0);rot(n,'side',-.45*Math.max(0,Math.cos(p)))});
 D.whisk.forEach((n,i)=>rot(n,'side',.18*Math.sin(ph*1.3-i*.4)))}
const PVC={};
G.previewChar=(key,canvas,t,pose)=>{if(!charsReady||!G.CHARS[key])return false;let I=PVC[key];
 if(!I){const C=G.CHARS[key];const model=skClone(C.root);const B={};model.traverse(o=>{if(o.isBone)B[o.name.replace('mixamorig','')]=o;if(o.isSkinnedMesh)o.frustumCulled=false});
  const holder=new THREE.Group();const yaw=new THREE.Group();holder.add(yaw);yaw.add(model);model.position.y=-.5;I=PVC[key]={base:C,bones:B,model,yaw,outer:holder,p:newPose(),seed:.3}}
 const tp=targetPose(I,pose||{},t);if(pose&&pose.ovr)for(const k in pose.ovr){if(typeof pose.ovr[k]==='object')Object.assign(tp[k],pose.ovr[k]);else tp[k]=pose.ovr[k]}applyPose(I,tp);I.yaw.rotation.y=pose&&pose.yawV!==undefined?pose.yawV:Math.sin(t*.6)*.5;
 if(pose&&pose.dang&&I.base.o.dangles){const C=I.base;updateDangles(I,{x:0,y:0},.016);for(const d of C.o.dangles){const bb=I.bones[d.name],ax=C.dAx[d.name];if(bb)bb.quaternion.setFromAxisAngle(ax.x,-pose.dang.p*DSIGN).multiply(Q().setFromAxisAngle(ax.z,pose.dang.r))}}
 if(pose&&pose.wings){if(I.bones.WingL){I.wst={ph:(pose.t||0)*8.5,open:0};for(let q=0;q<30;q++)flapBones(I,pose,0.0);I.wst.ph=(pose.t||0)*8.5+1.2;flapBones(I,pose,0)}else{if(!I.wings)attachWings(I,pose.wings.col);I.outer.updateMatrixWorld(true);for(let q=0;q<20;q++)updateWings(I,pose,.05,1)}}
 if(pose&&pose.tint&&!I.tinted){I.tinted=1;I.model.traverse(o=>{if(o.isSkinnedMesh){o.material=o.material.clone();o.material.color.setHex(pose.tint)}})}
 pScene.add(I.outer);const S=canvas.width;R.setRenderTarget(null);R.setScissorTest(true);R.setViewport(0,0,S/pr,S/pr);R.setScissor(0,0,S/pr,S/pr);R.setClearColor(0,0);R.clear();
 pCam.position.set(0,.02,2.05);pCam.lookAt(0,0,0);R.render(pScene,pCam);R.setScissorTest(false);R.setViewport(0,0,W,H);pCam.position.set(0,.15,3.2);pCam.lookAt(0,0,0);
 const c=canvas.getContext('2d');c.clearRect(0,0,S,S);c.drawImage(R.domElement,0,R.domElement.height-S,S,S,0,0,S,S);pScene.remove(I.outer);return true};
G._info=()=>Object.fromEntries(Object.entries(G.CHARS).map(([k,c])=>[k,{fix:c.info,blade:c.blade?{len:+c.blade.len.toFixed(2),hand:c.blade.hand,dir:c.blade.dir.toArray().map(x=>+x.toFixed(2))}:null}]));
G._debugChar=(key,pose)=>{const I=makeChar(key);return I};
G._applyPose=(I,p)=>applyPose(I,p);G._newPose=newPose;G._targetPose=targetPose;G._mScene=()=>mScene;G._R=()=>R;G._cam=()=>cam;
