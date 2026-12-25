import * as T from 'three';
import type {Circuit} from './circuit';
import type {Driver} from './driving';
import {texture,v} from './world';

export class Weather {
  private rubber=new T.InstancedMesh(new T.PlaneGeometry(.22,.85),
    new T.MeshBasicMaterial({color:0x080913,transparent:true,opacity:.67,depthWrite:false}),
    480);
  private cursor=0;
  private last=-100;
  private drops=new Float32Array(6*950);
  private rain=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({
    color:0xb7daff,transparent:true,opacity:.26,depthWrite:false
  }));
  private spray=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({
    size:.28,transparent:true,opacity:.24,depthWrite:false,blending:T.AdditiveBlending,
    map:texture(32,32,c=>{
      const g=c.createRadialGradient(16,16,0,16,16,16);
      g.addColorStop(0,'white');g.addColorStop(1,'#ffffff00');
      c.fillStyle=g;c.fillRect(0,0,32,32);
    })
  }));
  private water=new Float32Array(3*240);
  private bands:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[]=[];
  constructor(private road:Circuit,color:string){
    for(let i=0;i<this.drops.length;i+=6){
      this.drops[i]=Math.random()*32-16;
      this.drops[i+1]=Math.random()*18-3;
      this.drops[i+2]=Math.random()*40-20;
    }
    this.rubber.count=0;
    this.rubber.frustumCulled=false;
    road.world.add(this.rubber);
    this.rain.geometry.setAttribute('position',new T.BufferAttribute(this.drops,3));
    this.spray.geometry.setAttribute('position',new T.BufferAttribute(this.water,3));
    for(const side of [-1,1]){
      const geometry=new T.PlaneGeometry(1,1,1,32);
      const material=new T.MeshBasicMaterial({color,side:T.DoubleSide,depthWrite:false,
        transparent:true,blending:T.AdditiveBlending,map:texture(16,128,c=>{
          const gradient=c.createLinearGradient(0,0,0,128);
          gradient.addColorStop(0,'white');gradient.addColorStop(1,'#ffffff00');
          c.fillStyle=gradient;c.fillRect(0,0,16,128);
        })});
      material.opacity=0;
      const band=new T.Mesh(geometry,material);
      band.userData.side=side;
      this.bands.push(band);
    }
    for(const obj of [this.rain,this.spray,...this.bands]){
      obj.frustumCulled=false;road.world.add(obj);
    }
  }
  update(dt:number,p:Driver,pose:ReturnType<Driver['place']>,t:number,quality:number){
    const {x,z,forward}=pose;
    const a=this.drops;
    this.rain.visible=!this.road.covered(z,x);
    this.rain.position.copy(p.vehicle.root.position);
    this.rain.geometry.setDrawRange(0,[480,1200,1900][quality]);
    const activeDrops=this.rain.visible?this.rain.geometry.drawRange.count*3:0;
    for(let i=0;i<activeDrops;i+=6){
      a[i]=T.MathUtils.euclideanModulo(a[i]+16+dt*(2-forward.x*p.speed),32)-16;
      a[i+1]=T.MathUtils.euclideanModulo(a[i+1]+3-dt*19,18)-3;
      a[i+2]=T.MathUtils.euclideanModulo(a[i+2]+20-dt*forward.z*p.speed,40)-20;
      a[i+3]=a[i]+.04;a[i+4]=a[i+1]-.4;a[i+5]=a[i+2];
    }
    if(activeDrops){
      const attr=this.rain.geometry.attributes.position as T.BufferAttribute;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,activeDrops);
      attr.needsUpdate=true;
    }
    const root=p.vehicle.root;
    if(p.slide&&z-this.last>.48){
      const frame=this.road.frame(z-1.5);
      const mark=new T.Object3D();
      for(const side of [-1,1]){
        mark.position.copy(this.road.point(z-1.5,x+side*.82));
        mark.position.y+=.044;
        mark.rotation.set(frame.pitch-Math.PI/2,frame.yaw-Math.atan2(p.sideSpeed,p.speed),0,'YXZ');
        mark.updateMatrix();
        this.rubber.setMatrixAt(this.cursor,mark.matrix);
        this.cursor=(this.cursor+1)%480;
        this.rubber.count=Math.min(480,this.rubber.count+1);
      }
      this.rubber.instanceMatrix.needsUpdate=true;
      this.last=z;
    }
    this.spray.material.color.set(p.slide?0xeeeeff:0xa5ceff);
    this.spray.material.size=p.slide?.65:.28;
    this.spray.visible=p.speed>7;
    this.spray.position.copy(root.position);
    this.spray.quaternion.copy(root.quaternion);
    this.spray.material.opacity=p.slide?.21:Math.min(.1,p.speed*.0019);
    for(let i=0;i<this.water.length;i+=3){
      const age=(t*4+i*.618)%1;
      this.water[i]=(i%2?1:-1)*(.83+Math.sin(i)*age*.92)-p.sideSpeed*age*.065;
      this.water[i+1]=.11+age*(.55+.5*Math.cos(i));
      this.water[i+2]=1.65+age*Math.min(8,p.speed*.13);
    }
    this.spray.geometry.attributes.position.needsUpdate=true;
    for(const band of this.bands){
      const pos=band.geometry.attributes.position;
      band.material.opacity=T.MathUtils.damp(band.material.opacity,p.slide?Math.min(1,p.slip*3):0,11,dt);
      band.visible=p.slide&&band.material.opacity>.02;
      if(!band.visible)continue;
      for(let i=0;i<=32;i++){
        const d=2+i*.55;
        const point=this.road.point(z-d,x+band.userData.side*.76-p.sideSpeed*d/Math.max(p.speed,14));
        point.y+=.72;
        if(i===0)point.copy(v(band.userData.side*.76,.72,2).applyQuaternion(root.quaternion).add(root.position));
        pos.setXYZ(i*2,point.x,point.y+.065,point.z);
        pos.setXYZ(i*2+1,point.x,point.y-.065,point.z);
      }
      pos.needsUpdate=true;
    }
  }
  dispose(){
    this.road.world.remove(this.rubber);
    this.rubber.dispose();
    this.rubber.geometry.dispose();this.rubber.material.dispose();
    this.spray.material.map?.dispose();
    for(const band of this.bands)band.material.map?.dispose();
    for(const obj of [...this.bands,this.rain,this.spray]){
      this.road.world.remove(obj);obj.geometry.dispose();obj.material.dispose();
    }
  }
}
