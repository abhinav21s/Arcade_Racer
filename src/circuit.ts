import {city} from './city';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {v,scene,lit,texture,grit,surface,box,batch} from './world';

export const tracks=[
  {name:'Pulse District',location:'DOWNTOWN',sky:['#020415','#0b1328','#15233e'],grass:0x2a324a,rock:'#182242',sun:0xaffaff,
   path:[[0,0,150],[0,0,-110],[40,4,-200],[190,9,-215],[256,7,-120],[205,2,-32],[177,0,60],[250,4,175],[140,1,235],[15,0,212]]},
  {name:'Freight Line',location:'INDUSTRIAL',sky:['#020415','#0b1328','#15233e'],grass:0x2a324a,rock:'#182242',sun:0xff8c52,
   path:[[0,0,140],[0,0,-90],[-83,9,-175],[-60,14,-278],[90,22,-298],[165,21,-220],[130,15,-93],[233,11,-60],[305,5,-135],[398,0,-69],[383,0,105],[265,6,190],[136,8,120],[57,3,238],[4,0,210]]},
  {name:'Blackwater',location:'DOCKLANDS',sky:['#020415','#0b1328','#15233e'],grass:0x2a324a,rock:'#182242',sun:0xb087ff,
   path:[[0,0,150],[0,0,-130],[70,4,-230],[203,8,-180],[292,0,-272],[422,3,-220],[436,10,-75],[330,11,-14],[154,4,-56],[95,0,36],[221,7,138],[267,9,268],[118,4,295],[5,0,223]]}
];
export class Circuit {
  world=scene();
  animateCity:(time:number,m:number)=>void;
  keyLight=new T.DirectionalLight();
  private overhead=new T.PointLight(0xf7d6af,0,23,2);

  route:T.CatmullRomCurve3;
  length:number;
  count:number;
  points:T.Vector3[]=[];
  right:T.Vector3[]=[];
  turns:number[]=[];
  lamps:T.MeshBasicMaterial[]=[];
  obstacles:{m:number,x:number}[]=[];
  constructor(public id:number) {
    const track=tracks[id];
    this.route=new T.CatmullRomCurve3(track.path.map(([x,y,z])=>v(x,y,z)),true);
    this.route.arcLengthDivisions=4096;
    this.length=this.route.getLength();
    this.count=Math.ceil(this.length/2.5);
    for(let i=0;i<this.count;i++) {
      const u=i/this.count;
      this.points.push(this.route.getPointAt(u));
      const dir=this.route.getTangentAt(u);
      this.right.push(v(-dir.z,0,dir.x).normalize());
      const a=this.route.getTangentAt(T.MathUtils.euclideanModulo(u-5/this.length,1));
      const b=this.route.getTangentAt((u+5/this.length)%1);
      this.turns.push((a.x*b.z-a.z*b.x)/10);
    }
    new T.TextureLoader().load('./night-city.webp',image=>{
      if(this.disposed){image.dispose();return;}
      const panorama=texture(4096,2048,c=>{
        const y=.71;
        const width=2048;
        const height=Math.round(image.image.height*width/image.image.width);
        const top=1024-Math.round(height*y);
        c.drawImage(image.image,0,0,image.image.width,1,0,0,4096,top);
        c.drawImage(image.image,0,top,width,height);
        c.translate(4096,0);
        c.scale(-1,1);
        c.drawImage(image.image,0,top,width,height);
        c.fillStyle=track.sky[2];
        c.fillRect(0,top+height,4096,2048);
      });
      panorama.mapping=T.EquirectangularReflectionMapping;
      this.world.background=panorama;
      // A smaller environment map avoids convolving the full sky at race start.
      const reflections=texture(1024,512,c=>c.drawImage(panorama.image,0,0,1024,512));
      reflections.mapping=T.EquirectangularReflectionMapping;
      this.world.environment=reflections;
      this.world.environmentIntensity=1.65;
      image.dispose();
    });
    this.world.background=new T.Color(track.sky[1]);
    this.world.fog=new T.FogExp2(track.sky[2],.0055);
    const sun=this.keyLight;
    sun.color.set(track.sun);
    sun.intensity=1.02;
    sun.shadow.mapSize.set(1024,1024);
    Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:30,far:245});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias=-.00016;
    sun.shadow.normalBias=.025;
    this.world.add(sun.target);
    sun.position.set(-80,85,-75);
    this.world.add(sun,this.overhead);
    const asphalt=grit(72,40);
    const ctx=(asphalt.image as HTMLCanvasElement).getContext('2d')!;
    for (let j=0;j<900;j++) {
      const x=256+(Math.random()-.5)*320+(j%2?48:-48);
      ctx.fillStyle='rgba(0,0,0,'+(.014+Math.random()*.032)+')';
      ctx.fillRect(x,0,Math.random()*3,512);
    }
    for (const x of [81,150,362,431]) {
      const path=ctx.createLinearGradient(x-26,0,x+26,0);
      path.addColorStop(0,'#0000');path.addColorStop(.5,'#0003');path.addColorStop(1,'#0000');
      ctx.fillStyle=path;ctx.fillRect(x-26,0,52,512);
    }
    ctx.lineWidth=.7;ctx.strokeStyle='#0007';
    for(let n=0;n<6;n++){
      let x=Math.random()*512,y=Math.random()*430;
      ctx.beginPath();ctx.moveTo(x,y);
      for(let j=0;j<22;j++){x+=Math.random()*12-6;y+=Math.random()*5;ctx.lineTo(x,y)}
      ctx.stroke();
    }
    const moisture=texture(256,512,c=>{
      c.fillStyle='#b5b5b5';c.fillRect(0,0,256,512);
      for(let i=0;i<150;i++){
        const x=Math.random()*256,y=Math.random()*512,r=3+Math.random()*14;
        c.save();c.translate(x,y);c.scale(1,2.7);
        const g=c.createRadialGradient(0,0,0,0,0,r);
        g.addColorStop(0,'#303030');g.addColorStop(1,'#30303000');
        c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);c.restore();
      }
    });
    moisture.colorSpace=T.NoColorSpace;
    asphalt.anisotropy=8;
    this.strip(-7,7,0,new T.MeshStandardMaterial({map:asphalt,roughness:.58,roughnessMap:moisture,metalness:.38,bumpMap:asphalt,bumpScale:.012}),10);
    const terrain=new T.MeshStandardMaterial({color:track.grass,map:grit(187,75),roughness:1});
    this.strip(id===2?-11:-23,23,-.11,terrain,13);
    for (const side of [-1,1]) {
      const width=id===2 && side===-1?11:23;
      this.strip(width*side,(width+6)*side,-.11,terrain,13,-6.2);
    }
    if(id===2){
      const sea=new T.Mesh(new T.PlaneGeometry(400,900),new T.MeshStandardMaterial({color:0x103257,roughness:.31,metalness:.3,bumpMap:grit(131,44),bumpScale:.12}));
      sea.rotation.x=-Math.PI/2;
      sea.position.set(-210,-3.65,0);
      this.world.add(sea);
    }
    const ground=new T.Mesh(new T.PlaneGeometry(4000,4000),terrain);
    ground.rotation.x=-Math.PI/2; ground.position.y=-5.2;
    if(id===2)ground.position.x=1988;
    ground.receiveShadow=true;
    this.world.add(ground);
    const white=surface(0xeeeeee);
    const rail=surface(0xa1acb6,.32,.64);
    const curb=texture(64,256,c=>{
      c.fillStyle='#f54226';c.fillRect(0,0,64,128);
      c.fillStyle='#efefef';c.fillRect(0,128,64,128);
      for(let y=0;y<256;y+=9){c.fillStyle='#0003';c.fillRect(0,y,64,2)}
    });
    for(const side of [-1,1]){
      this.strip(6.62*side,6.83*side,.018,white,8);
      this.strip(7*side,7.95*side,.028,new T.MeshStandardMaterial({map:curb}),5);
      for (const h of [.16,.49,.82]) this.strip(9.5*side,9.5*side,h,rail,4,h+.29);
      this.strip(9.5*side,9.5*side,1.15,rail,4,1.22);
      this.strip(9.5*side,9.5*side,1.26,new T.MeshBasicMaterial({map:texture(64,64,c=>{
        c.strokeStyle='#222831';c.lineWidth=1.24;c.beginPath();c.moveTo(0,0);c.lineTo(64,64);c.moveTo(64,0);c.lineTo(0,64);c.stroke();
      }),alphaTest:.24}),.085,3.1);
    }
    const lane=texture(16,128,c=>{c.fillStyle='#eee';c.fillRect(0,0,16,42)});
    this.strip(-.067,.067,.015,new T.MeshStandardMaterial({map:lane,alphaTest:.5}),12);
    this.animateCity=city(this);
    this.scenery();
    this.grid();
    this.runoff();
  }
  lightAt(point:T.Vector3,quality:number,m:number) {
    // Reuse one nearby street lamp to sweep highlights across moving cars.
    const spacing=20*this.length/this.count;
    const index=Math.round(m/spacing);
    const station=index*spacing;
    const blend=Math.max(0,1-Math.abs(m-station)/(spacing*.5));
    this.overhead.position.copy(this.point(station,index%2?9:-9));
    this.overhead.position.y+=7.8;
    this.overhead.intensity=quality?110*blend*blend:0;
    this.overhead.color.set(index%2?0x9ddaff:0xffcf99);
    this.keyLight.castShadow=quality>0;
    if(this.keyLight.castShadow) {
      this.keyLight.target.position.copy(point);
      this.keyLight.position.copy(point).add(v(-80,85,-75));
      this.keyLight.shadow.normalBias=.028;
    }
  }
  disposed=false;
  private strip(a:number,b:number,y:number,mat:T.Material,repeat:number,top=y) {
    const pos:number[]=[], uv:number[]=[], indices:number[]=[];
    for(let i=0;i<=this.count;i++) {
      const j=i%this.count, p=this.points[j], n=this.right[j];
      pos.push(p.x+a*n.x,p.y+y,p.z+a*n.z,p.x+b*n.x,p.y+top,p.z+b*n.z);
      const t=i/this.count*Math.round(this.length/repeat);
      uv.push(0,t,1,t);
      const k=i*2;
      if(i<this.count) indices.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    mat.side=T.DoubleSide;
    const ribbon=new T.Mesh(geo,mat);
    ribbon.receiveShadow=true;
    this.world.add(ribbon);
  }
  point(m:number,offset=0) {
    const f=T.MathUtils.euclideanModulo(m,this.length)*this.count/this.length;
    const i=Math.floor(f),j=(i+1)%this.count;
    return this.points[i].clone().lerp(this.points[j],f-i).addScaledVector(this.right[i].clone().lerp(this.right[j],f-i),offset);
  }
  covered(z:number,x:number) {
    const m=T.MathUtils.euclideanModulo(z,this.length);
    return (m>this.length*.31 && m<this.length*.31+270) ||
      (m>this.length*.72 && m<this.length*.72+255 && x>3.6);
  }
  turn(m:number) {
    return this.turns[Math.floor(T.MathUtils.euclideanModulo(m,this.length)*this.count/this.length)];
  }
  frame(m:number,span=1) {
    const forward=this.point(m+span).sub(this.point(m-span)).normalize();
    return {forward, yaw:Math.atan2(-forward.x,-forward.z),pitch:Math.asin(forward.y)};
  }
  private checkpoints=new T.Group();
  gates(active:boolean){
    this.checkpoints.visible=active;
    if(!active||this.checkpoints.children.length)return;
    this.world.add(this.checkpoints);
    const blue=lit(0x00ddff),red=lit(0xff1344),steel=surface(0x162239);
    for(let i=1;i<=4;i++){
      const m=this.length*i/5;
      const gate=new T.Group();
      gate.position.copy(this.point(m));
      gate.rotation.y=this.frame(m).yaw;
      for(const side of [-1,1]){
        box(gate,steel,side*9,2.6,0,.28,5.2,.42);
        for(let k=0;k<7;k++)box(gate,side>0?red:blue,side*(k+ .5)*1.26,5.2,0,1.19,.22,.28);
      }
      batch(gate);
      this.checkpoints.add(gate);
    }
  }
  private runoff(){
    const rubber=surface(0x171a20,.86,0);
    const stripe=surface(0xf2491d);
    const marker=texture(128,128,c=>{
      c.fillStyle='#141620';c.fillRect(0,0,128,128);
      c.strokeStyle='#ffecad';c.lineWidth=18;
      c.beginPath();c.moveTo(26,8);c.lineTo(97,64);c.lineTo(26,120);c.stroke();
    });
    const arrow=new T.MeshBasicMaterial({map:marker,side:T.DoubleSide});
    const edge=new T.Group();
    // Soft tire stacks protect the outside of the tightest bends.
    for(let i=0;i<this.count;i++){
      const m=i*this.length/this.count;
      if(Math.abs(this.turn(m))<.012 || m<85 || m>this.length-85)continue;
      const side=-Math.sign(this.turn(m));
      if (this.obstacles.some(o=>m-o.m<120))continue;
      for(let n=0;n<8;n++) {
        const z=m+n*.8;
        const x=side*(8.95-Math.sin(n*Math.PI/7)*1.6);
        this.obstacles.push({m:z,x});
        const point=this.point(z,x);
        for(let y=0;y<4;y++){
          const tyre=new T.Mesh(new T.TorusGeometry(.29,.116,8,20),y===2?stripe:rubber);
          tyre.position.copy(point);tyre.position.y+=.11+y*.225;
          tyre.rotation.x=Math.PI/2;
          edge.add(tyre);
        }
        if(n===3){
          const sign=new T.Mesh(new T.PlaneGeometry(1.2,1.2),arrow);
          sign.position.copy(point);sign.position.y+=1.56;
          sign.rotation.y=this.frame(z).yaw+(side>0?Math.PI:0);
          edge.add(sign);
        }
      }
    }
    batch(edge);
    this.world.add(edge);
  }
  private grid() {
    const start=new T.Group();
    start.position.copy(this.point(0));
    start.rotation.y=this.frame(0).yaw;
    this.world.add(start);
    const black=surface(0x12151d),bright=lit(0xffffff);
    for(const x of [-8.7,8.7]) box(start,black,x,3,0,.45,6,.62);
    box(start,black,0,6,0,18,1.6,.6);
    const banner=texture(1024,96,c=>{
      c.fillStyle='#12151d';c.fillRect(0,0,1024,96);
      c.fillStyle='#ff5428';c.fillRect(0,90,1024,6);
      c.fillStyle='white'; c.font='italic 900 52px Arial'; c.textAlign='center';
      c.fillText('N E O N   /   A R C A D E   R A C E R',512,69,953);
    });
    const flag=new T.Mesh(new T.PlaneGeometry(17,1.52),new T.MeshBasicMaterial({map:banner}));
    flag.position.set(0,6,.32);start.add(flag);
    for(let n=-12;n<12;n++)box(start,bright,n*.55+.275,.035,n%2===0?0:.55,.55,.01,.55);
    batch(start);
    for(let i=0;i<3;i++) {
      const lamp=lit(0x3f1616);
      this.lamps.push(lamp);
      box(start,lamp,(i-1)*.54,4.85,0,.39,.35,.16);
    }
  }

  private scenery() {
    const track=this;
    function scatter(geo:T.BufferGeometry, material:T.Material, items:T.Object3D[]) {
      if(!items.length) return;
      const inst=new T.InstancedMesh(geo,material,items.length);
      items.forEach((item,i)=>{ item.updateMatrix(); inst.setMatrixAt(i,item.matrix); });
      inst.castShadow=items===lamps;
      track.world.add(inst);
    }
    const posts:T.Object3D[]=[],lamps:T.Object3D[]=[];
    const signs:T.Object3D[]=[],reflectors:T.Object3D[]=[],pools:T.Object3D[]=[];
    for(let i=0;i<this.count;i++) {
      const z=i*this.length/this.count;
      const yaw=this.frame(z).yaw;
      for(const side of [-1,1]) {
        const prop=(x:number,y:number)=>{
          const obj=new T.Object3D();
          obj.position.copy(this.point(z,x*side));
          obj.position.y+=y;
          obj.rotation.y=yaw;
          return obj;
        };
        if (i%2===0) posts.push(prop(9.63,1.48));
        if(i%5===0)reflectors.push(prop(9.41,.87));
        if(i%20===0){
          lamps.push(prop(10,0));
          const spill=prop(6,.036);
          spill.rotation.set(this.frame(z).pitch-Math.PI/2,yaw,0,'YXZ');
          pools.push(spill);
        }
        if(i%13===0 && Math.abs(this.turn(z+30))>.009){
          const sign=prop(9.16,1.98);
          sign.rotation.y+=side*.77;
          sign.scale.x=side;
          signs.push(sign);
        }
      }
    }
    scatter(new T.BoxGeometry(.15,3.25,.14),surface(0x495260),posts);
    scatter(new T.BoxGeometry(.14,.09,.28),lit(0xffba68),reflectors);
    const spillMap=texture(128,128,c=>{
      const g=c.createRadialGradient(64,64,0,64,64,64);
      g.addColorStop(0,'#ffffff70');g.addColorStop(.48,'#ffffff28');g.addColorStop(1,'#ffffff00');
      c.fillStyle=g;c.fillRect(0,0,128,128);
    });
    scatter(new T.PlaneGeometry(12,22),new T.MeshBasicMaterial({map:spillMap,color:[0x80baf4,0xffb472,0xb8a3f5][this.id],transparent:true,depthWrite:false,blending:T.AdditiveBlending}),pools);
    const mast = mergeGeometries([
      new T.BoxGeometry(.14,8,.14).translate(0,4,0),
      new T.BoxGeometry(.18,.13,1.7).translate(0,8,0)
    ]);
    scatter(mast,surface(0x303846),lamps);
    scatter(new T.BoxGeometry(.21,.06,1.65).translate(0,7.9,0),lit(0xfff9c2),lamps);
    const arrow=texture(128,128,c=>{
      c.fillStyle='#141418';c.fillRect(0,0,128,128);
      c.strokeStyle='#ffba18';c.lineWidth=24;
      c.beginPath();c.moveTo(91,7);c.lineTo(35,64);c.lineTo(91,121);c.stroke();
    });
    scatter(new T.PlaneGeometry(1.8,1.8),new T.MeshBasicMaterial({map:arrow,side:T.DoubleSide}),signs);
    const sponsors=texture(1024,96,c=>{
      c.fillStyle='#15181e';c.fillRect(0,0,1024,96);
      c.fillStyle='#ff5121';c.fillRect(0,0,130,96);
      c.fillStyle='white';c.textAlign='center';c.font='italic 900 60px Arial';
      c.fillText('///',65,68);c.fillText('AFTER HOURS    /    NIGHT RUN',573,68,822);
    });
    for(const side of [-1,1]){
      for(let i=0;i<6;i++){
        const z=i*this.length/6+32;
        const ad=new T.Mesh(new T.PlaneGeometry(9,1.1),new T.MeshBasicMaterial({map:sponsors}));
        ad.position.copy(this.point(z,side*9.23));
        ad.position.y+=.66;
        ad.rotation.y=this.frame(z).yaw-side*1.5;
        this.world.add(ad);
      }
    }
    this.pits();
  }
  private pits() {
    const pit=new T.Group();
    pit.position.copy(this.point(0));
    pit.rotation.y=this.frame(0).yaw;
    this.world.add(pit);
    const concrete=surface(0x647082,.84,.19);
    concrete.map=grit(170,42);
    const dark=surface(0x25272c);
    const glass=surface(0x2d5068,.13,.6);
    const orange=lit(0xd75b38),steelBeam=surface(0x1b2635),warmTube=lit(0xffdbb6);
    for(let i=-4;i<=4;i++) {
      const z=i*7;
      box(pit,concrete,-18,3,z,10,6.5,6.99);
      box(pit,dark,-12.94,1.6,z,.2,3.4,6.38);
      box(pit,glass,-12.91,5,z,.25,2.1,6.87);
      box(pit,orange,-12.72,3.57,z,.4,.22,6.9);
      for(let r=0;r<7;r++)box(pit,concrete,-12.79,.45+r*.4,z,.05,.05,6.37);
      for(let r=0;r<9;r++)box(pit,r%3?dark:orange,13+r*.84,r*.52,z,1,.54,7);
      box(pit,concrete,17,7.1,z,13,.29,7);
      box(pit,glass,16,6.75,z,.08,.55,6.7);
      box(pit,steelBeam,16.8,6.75,z-2.9,12,.29,.14);
      box(pit,warmTube,14.3,6.89,z,.075,.075,4.8);
      box(pit,dark,20,3.5,z,.24,7,.24);
    }
    batch(pit);
    pit.children.forEach(child=>child.castShadow=true);
  }
}
