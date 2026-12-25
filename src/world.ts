import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
export const renderer = new T.WebGLRenderer({canvas:document.querySelector('canvas')!,antialias:true,powerPreference:'high-performance'});
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
const pmrem = new T.PMREMGenerator(renderer);
const room = new RoomEnvironment();
const env = pmrem.fromScene(room,.025).texture;
room.dispose();
pmrem.dispose();

export function scene() {
  const s = new T.Scene();
  s.environment = env;
  s.environmentIntensity = .69;
  s.background = new T.Color(0x101217);
  s.add(new T.HemisphereLight(0xaccbff,0x493a78,.56));
  return s;
}

export function texture(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
  const c = document.createElement('canvas');
  c.width=w; c.height=h;
  draw(c.getContext('2d')!);
  const map = new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  return map;
}

export function grit(gray:number,strength:number) {
  return texture(512,512,ctx=>{
    const pix = ctx.createImageData(512,512);
    for(let i=0;i<pix.data.length;i+=4) {
      const n=gray+(Math.random()-.5)*strength;
      pix.data.set([n,n,n+3,255],i);
    }
    ctx.putImageData(pix,0,0);
  });
}

export function box(parent:T.Object3D,mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
  const obj=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
  obj.position.set(x,y,z);
  parent.add(obj);
  return obj;
}
export const surface = (color:number,roughness=.55,metalness=.2)=>new T.MeshStandardMaterial({color,roughness,metalness});
export const lit = (color:number)=>new T.MeshBasicMaterial({color,toneMapped:false});

export function batch(parent:T.Object3D) {
  const groups=new Map<T.Material,T.BufferGeometry[]>();
  for (const child of [...parent.children]) {
    if (!(child instanceof T.Mesh) || Array.isArray(child.material)) continue;
    child.updateMatrix();
    const list=groups.get(child.material) ?? [];
    list.push(child.geometry.clone().applyMatrix4(child.matrix));
    groups.set(child.material,list);
    parent.remove(child);
  }
  for (const [material,items] of groups) {
    const geometry=mergeGeometries(items);
    parent.add(new T.Mesh(geometry,material));
    items.forEach(i=>i.dispose());
  }
}

export function showroom() {
  const hall=scene();
  hall.environmentIntensity=.28;
  const shell=new T.Group();
  hall.add(shell);
  const steel=surface(0x101422,.41,.67);
  const rib=surface(0x222733,.49,.6);
  const lamp=lit(0x35ecff);
  const amber=lit(0xff5224);
  const concrete=grit(119,82);
  concrete.repeat.set(14,14);
  const floor=new T.Mesh(new T.PlaneGeometry(64,64),new T.MeshStandardMaterial({
    map:concrete,color:0x101323,metalness:.65,roughness:.21,transparent:true,opacity:.88
  }));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-.003;
  hall.add(floor);
  const base=surface(0x12151a);
  box(shell,base,0,-3,0,55,.1,55);
  box(shell,base,0,6,0,36,.3,36);
  for (let i=-10;i<=10;i++){
    box(shell,steel,i*1.25,5.72,0,.16,.56,32);
    if (i%2===0) box(shell,lamp,i*1.25+.12,5.43,0,.075,.025,20);
  }
  for(let side=0;side<4;side++){
    const wall=new T.Group();
    wall.rotation.y=side*Math.PI/2;
    hall.add(wall);
    box(wall,steel,0,3,-10,21,7,.3);
    for(let i=-60;i<=60;i++){
      box(wall,rib,i*.17,3,-9.79,.055,6,.16);
    }
    for(let i=-3;i<=3;i++){
      box(wall,base,i*3,3,-9.5,.36,6,.5);
      box(wall,lamp,i*3,2.6,-9.22,.066,4.3,.03);
    }
    for (const y of [.14,.26,4.95]) box(wall,y===.26?amber:lamp,0,y,-9.1,20,.037,.04);
    for(let i=-2;i<=2;i++){
      box(wall,steel,i*3,2.6,-9.08,2.88,3.7,.11);
      for(let k=0;k<6;k++) box(wall,k===3?amber:rib,i*3,1.15+k*.58,-9,2.86,.023,.06);
    }
    batch(wall);
  }
  for(let i=-4;i<=4;i++){
    box(shell,steel,i*2.8,0,0,.011,.004,30);
    box(shell,steel,0,0,i*2.8,30,.004,.011);
  }
  for (const r of [3.42,3.48,3.88]) {
    const ring=new T.Mesh(new T.RingGeometry(r,r+(r===3.48?.035:.012),160),r===3.48?amber:rib);
    ring.rotation.x=-Math.PI/2;
    ring.position.y=.006;
    hall.add(ring);
  }
  const backdrop=texture(2048,512,c=>{
    c.fillStyle='#161a22';c.fillRect(0,0,2048,512);
    c.fillStyle='#ff4d1a';
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(80+i*112,392);c.lineTo(189+i*112,124);c.lineTo(265+i*112,124);c.lineTo(156+i*112,392);c.fill();
    }
    c.font='italic 900 204px Arial';c.fillStyle='#cbd3df';
    c.fillText('HIDEOUT',565,275,1390);
    c.font='bold 63px Arial';c.fillText('U N D E R G R O U N D    /    P I T   0 7',575,371,1370);
    c.fillStyle='#ff4d1a';c.fillRect(0,496,2048,16);
  });
  for(const side of [-1,1]){
    const banner=new T.Mesh(new T.PlaneGeometry(6.8,1.7),new T.MeshBasicMaterial({map:backdrop}));
    banner.position.set(side*1.7,2.73,side*8.84);
    banner.rotation.y=side>0?Math.PI:0;
    hall.add(banner);
  }
  // Overhead cable trays, plumbing and amber service lights.
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const pipe=new T.Mesh(new T.CylinderGeometry(.09,.09,18,12),i===1?amber:steel);
      pipe.rotation.x=Math.PI/2;
      pipe.position.set(side*(3.3+i*.32),4.36,0);
      shell.add(pipe);
    }
    for(let i=-4;i<=4;i++){
      box(shell,rib,side*4,4.2,i*2,1.9,.09,.12);
      box(shell,steel,side*4.88,5,i*2,.07,1.6,.07);
      box(shell,steel,side*5,.01,i*2,.56,.02,1.97);
      for(let j=0;j<8;j++)box(shell,rib,side*5,.025,i*2-.85+j*.24,.5,.015,.054);
    }
  }
  batch(shell);
  const key=new T.DirectionalLight(0xff6840,1.15);
  key.position.set(5,7,-4);
  const rim=new T.DirectionalLight(0x11ddff,1.75);
  rim.position.set(-5,3,2);
  const softbox=new T.SpotLight(0xe2eaff,46,16,.88,.74,1.4);
  softbox.position.set(-1.4,5.1,-2.6);
  hall.add(key,rim,softbox,softbox.target);
  return hall;
}
