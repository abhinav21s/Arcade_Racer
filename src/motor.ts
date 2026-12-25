import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const cars = [
  { name: '458 Italia', make: 'Ferrari', file: 'ferrari', paint: '#ff3516', speed: 325, accel: 11.8, grip: 12.6, length: 4.53, kg:1485, drift:.44, price:0, wing:false },
  { name: 'M4 Competition', make: 'BMW', file: 'm4', paint: '#39a3ff', speed: 290, accel: 10.9, grip: 13.9, length: 4.79, kg:1725, drift:.56, price:4500, wing:false },
  { name: '458 Apex', make: 'Ferrari', file: 'ferrari', paint: '#f4cb28', speed: 340, accel: 12.8, grip: 13.4, length: 4.53, kg:1380, drift:.38, price:11500, wing:true },
  { name:'M4 Drift Club', make:'BMW', file:'m4', paint:'#811ced', speed:275, accel:12.1, grip:12.1, length:4.79, kg:1550, drift:.73, price:3400, wing:false },
  { name:'M4 Time Attack', make:'BMW', file:'m4', paint:'#c6fa37', speed:313, accel:12.5, grip:15.6, length:4.79, kg:1480, drift:.34, price:9400, wing:true },
  { name:'458 Midnight GT', make:'Ferrari', file:'ferrari', paint:'#24549a', speed:357, accel:13.3, grip:13.6, length:4.53, kg:1420, drift:.41, price:15800, wing:true },
  { name:'Concept 004', make:'Concept', file:'concept', paint:'#b72349', speed:350, accel:14.2, grip:14.7, length:4.71, kg:1590, drift:.39, price:17200, wing:false },
  { name:'004 Clubsport', make:'Concept', file:'concept', paint:'#36d0ab', speed:318, accel:13.7, grip:16.2, length:4.71, kg:1430, drift:.31, price:13600, wing:true }
];
export const paints = ['#ff3516','#ffc126','#00b6bb','#1672fe','#d4d9e4','#23232e'];
const draco = new DRACOLoader().setDecoderPath('./draco/');
const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string,Promise<T.Group>>();
const bounds = (obj:T.Object3D) => new T.Box3().setFromObject(obj,true);
const vec = () => new T.Vector3();

export function softShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64,64,8,64,64,64);
  gradient.addColorStop(0,'#000');
  gradient.addColorStop(.63,'rgba(0,0,0,.88)');
  gradient.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}
const shade = softShadow();

// Both ends of the car cast soft light onto the wet road in one draw call.
function lampFootprint(){
  const canvas=document.createElement('canvas');
  canvas.width=128;canvas.height=256;
  const c=canvas.getContext('2d')!;
  for(let y=0;y<256;y++){
    const t=y/255;
    const width=5+t*41;
    for(const side of [-1,1]){
      const center=64+side*(13+8*t);
      const g=c.createLinearGradient(center-width,0,center+width,0);
      g.addColorStop(0,'transparent');g.addColorStop(.5,'white');g.addColorStop(1,'transparent');
      c.fillStyle=g;c.globalAlpha=(1-t)**1.7;
      c.fillRect(center-width,y,width*2,1);
    }
  }
  return new T.CanvasTexture(canvas);
}
const headPattern=lampFootprint();

export async function vehicle(id:number, color:string, kit?:{wing:boolean,glow:string}) {
  const spec = cars[id];
  if (!cache.has(spec.file)) {
    cache.set(spec.file, loader.loadAsync('./'+spec.file+'.glb').then(asset => {
      const model = asset.scene;
      const dims = bounds(model).getSize(vec());
      if (dims.x > dims.z) model.rotation.y = Math.PI / 2;
      model.scale.multiplyScalar(spec.length / Math.max(dims.x,dims.z));
      let rearZ = 0;
      model.traverse(node=>{
        if(node instanceof T.Mesh && /redlight|tail.*glass/i.test(node.material.name)) {

          if (Math.abs(bounds(node).getCenter(vec()).z - bounds(model).getCenter(vec()).z)>Math.abs(rearZ))
            rearZ = bounds(node).getCenter(vec()).z - bounds(model).getCenter(vec()).z;
        }
      });
      if(spec.file==='concept'||rearZ<0) model.rotation.y+=Math.PI;
      const box = bounds(model);
      model.position.sub(box.getCenter(vec()));
      model.position.y += box.getSize(vec()).y / 2;
      model.updateMatrixWorld(true);
      return model;
    }));
  }
  const root = new T.Group();
  const owned = new Set<T.Material>();
  const body = new T.Group();
  const model = (await cache.get(spec.file)!).clone();
  model.updateMatrixWorld(true);
  const wheels:T.Object3D[] = [];
  // The M4 ships with all four rims combined. Split along the vehicle
  // center planes so each assembly spins around its own axle in meters.
  if (spec.file==='m4') {
    const rims:T.Mesh[]=[];
    model.traverse(node=>{
      if(node instanceof T.Mesh && /rim/i.test(node.material.name))rims.push(node);
    });
    const pivots=[new T.Group(),new T.Group(),new T.Group(),new T.Group()];
    const extents=pivots.map(()=>new T.Box3());
    const parts=pivots.map(()=>[] as T.Mesh[]);
    for (const rim of rims) {
      const g=rim.geometry as T.BufferGeometry;
      const vertex=vec();
      const buckets=pivots.map(()=>[] as number[]);
      const index=g.index;
      for(let i=0;i<(index?.count??g.attributes.position.count);i+=3) {
        const a=index?index.getX(i):i;
        vertex.fromBufferAttribute(g.attributes.position,a).applyMatrix4(rim.matrixWorld);
        const n=(vertex.x<0?0:1)+(vertex.z<0?0:2);
        buckets[n].push(a,index?index.getX(i+1):i+1,index?index.getX(i+2):i+2);
        extents[n].expandByPoint(vertex);
      }
      buckets.forEach((indices,n)=>{
        if(!indices.length)return;
        const geo=new T.BufferGeometry();
        for(const key of Object.keys(g.attributes))geo.setAttribute(key,g.attributes[key]);
        geo.setIndex(indices);
        geo.computeBoundingSphere();
        const alloy=new T.MeshStandardMaterial({color:0x767f88,roughness:.23,metalness:.87,vertexColors:true});
        const colors=new Float32Array(g.attributes.position.count*3);
        const hub=extents[n].getCenter(vec());
        for(const k of indices) {
          vertex.fromBufferAttribute(g.attributes.position,k).applyMatrix4(rim.matrixWorld);
          const rubber=Math.hypot(vertex.y-hub.y,vertex.z-hub.z)>.27;
          const brightness=rubber?.065:1;
          colors.fill(brightness,3*k,3*k+3);
        }
        geo.setAttribute('color',new T.BufferAttribute(colors,3));
        owned.add(alloy);
        const piece=new T.Mesh(geo,alloy);
        piece.applyMatrix4(rim.matrixWorld);
        parts[n].push(piece);
      });
      rim.removeFromParent();
    }
    pivots.forEach((pivot,i)=>{
      if(!parts[i].length)return;
      extents[i].getCenter(pivot.position);
      for(const part of parts[i]){

        part.position.sub(pivot.position);
        pivot.add(part);
      }
      wheels.push(pivot);
      body.add(pivot);
    });
  }
  const paint = new T.MeshPhysicalMaterial({color, metalness:.55, roughness:.21, clearcoat:1, clearcoatRoughness:.075, envMapIntensity:1.22});
  const rear = new T.MeshStandardMaterial({color:0x920508, emissive:0xf90003, emissiveIntensity:.65,roughness:.22});

  model.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return;
    const mat = obj.material as T.MeshStandardMaterial;
    if (/body.color|body[0-9]|white[0-9]|^Paint [12] Carmine$/i.test(mat.name)) obj.material = paint;
    if (/livery/i.test(mat.name)) {
      const wrap = mat.clone();
      wrap.color = paint.color;
      wrap.roughness = .23;
      wrap.metalness = .52;
      obj.material = wrap;
      owned.add(wrap);
    }
    if (/rim|chrome|zx[0-9]/i.test(mat.name) || /rim/i.test(obj.name)) {
      obj.material = new T.MeshStandardMaterial({color:id===2 ? 0x282931 : 0x7f8996, metalness:.87,roughness:.23});
    }
    if (/tail.*glass|redlight|^Brakelight$/i.test(mat.name)) obj.material = rear;
    if (spec.file==='m4' && /led[0-9]/i.test(mat.name)) {
      const leds=mat.clone();
      leds.emissiveMap=mat.map;
      leds.emissive.set(0xff2716);
      leds.emissiveIntensity=.8;
      obj.material=leds;
    }
    if (/glass.gr[ae]y|windows1/i.test(mat.name)) {
      obj.material = new T.MeshPhysicalMaterial({color:0x17212d, metalness:.27,roughness:.09,transparent:true,opacity:.68,depthWrite:false});
    }
    if (/headlight|Projector_Glass/i.test(mat.name)) {
      obj.material = new T.MeshStandardMaterial({color:0xcfe7ff,metalness:.65,roughness:.14,emissive:0x677888});
    }
    if (obj.material!==mat) owned.add(obj.material);
  });


  for (const key of ['wheel_fl','wheel_fr','wheel_rl','wheel_rr']) {
    const wheel = model.getObjectByName(key);
    if (wheel) wheels.push(wheel);
  }
  body.add(model);
  if(spec.file==='concept'){
    body.updateMatrixWorld(true);
    for(const name of ['WheelFrontL','WheelFrontR','WheelRearL','WheelRearR']){
      const assembly=model.getObjectByName(name)!;
      const pivot=new T.Group();
      assembly.getWorldPosition(pivot.position);
      body.add(pivot);
      for(const part of [...assembly.children]){
        if(!part.name.endsWith('BrakePad'))pivot.attach(part);
      }
      wheels.push(pivot);
    }
  }
  if (spec.wing || kit?.wing) {
    // Carbon wing with a curved chord, twin uprights and vertical end plates.
    const carbon=new T.MeshStandardMaterial({color:0x15171b,metalness:.6,roughness:.27});
    const wing=new T.Mesh(new T.CatmullRomCurve3([
      vec().set(-.97,1.14,1.87),vec().set(0,1.1,1.96),vec().set(.97,1.14,1.87)
    ]).getPoints(24).reduce((geometry,pt,i)=>{
      const p=geometry.attributes.position;
      p.setXYZ(i,pt.x,pt.y+.048,pt.z+.17);
      p.setXYZ(i+25,pt.x,pt.y,pt.z-.16);
      return geometry;
    },new T.PlaneGeometry(2,.35,24,1)),carbon);
    wing.geometry.computeVertexNormals();
    carbon.side=T.DoubleSide;
    body.add(wing);
    for(const side of [-1,1]){
      const mount=new T.Mesh(new T.BoxGeometry(.04,.39,.105),carbon);
      mount.position.set(side*.54,.93,1.89);
      mount.rotation.x=.25;
      const end=new T.Mesh(new T.BoxGeometry(.022,.18,.41),carbon);
      end.position.set(side*.97,1.13,1.87);
      body.add(mount,end);
    }
  }
  const shadow = new T.Mesh(new T.PlaneGeometry(3.35,6.8),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}));
  shadow.rotation.x = -Math.PI/2;
  shadow.position.y = .012;
  root.add(body,shadow);
  function pool(color:number,length:number,width:number,z:number,reverse=false){
    const material=new T.MeshBasicMaterial({color,map:headPattern,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false,opacity:.44});
    const mesh=new T.Mesh(new T.PlaneGeometry(width,length),material);
    mesh.rotation.set(-Math.PI/2,0,reverse?0:Math.PI);
    mesh.position.set(0,.048,z);
    root.add(mesh);
    return mesh;
  }
  const headPool=pool(0xbadcff,8,6,-spec.length/2-3.8);
  const brakePool=pool(0xff152a,2.6,4,spec.length/2+1.12,true);
  const glow=kit?new T.PointLight(kit.glow,5,3.8):null;
  if(glow){glow.position.y=.18;root.add(glow);}
  function dispose() {
    for(const wheel of wheels) {
      if(spec.file==='m4')wheel.children.forEach(part=>{
        if(part instanceof T.Mesh)part.geometry.dispose();
      });
    }
    for(const material of owned) material.dispose();
    for(const mesh of [headPool,brakePool]){mesh.geometry.dispose();mesh.material.dispose();}
    shadow.material.dispose();
    shadow.geometry.dispose();
    if(spec.wing || kit?.wing) for(const child of body.children) {
      if (child instanceof T.Mesh) {
        child.geometry.dispose();
        child.material.dispose();
      }
    }
  }
  return {root,body,paint,rear,wheels,model,brakePool,dispose};
}
export type Vehicle = Awaited<ReturnType<typeof vehicle>>;
