import * as T from 'three';
import { Circuit } from './circuit';
import { cars, Vehicle } from './motor';

export type Commands = { gas:boolean, brake:boolean, steer:number, drift:boolean, boost:boolean };
const clamp=T.MathUtils.clamp;
const damp=T.MathUtils.damp;
export class Driver {
  speed=0;
  tuning:number[]=[];
  damage=0;
  sideSpeed=0;
  angle=0;
  steering=0;
  brake=false;
  slide=false;
  charge=1;
  boosting=false;
  pitch=0;
  roll=0;
  finish=0;
  wheelSpin=0;
  contact=0;
  // Keep simulation coordinates unwrapped across the finish line. Only the
  // renderer interpolates them, so AI and collisions always see exact ticks.
  private previous = {
    z: this.z, x: this.x, angle: 0, pitch: 0, roll: 0, wheelSpin: 0, steering: 0
  };
  constructor(public vehicle:Vehicle, public spec:number, public z:number, public x:number,public seed:number) {}

  rememberPose() {
    const prev=this.previous;
    prev.z=this.z;
    prev.x=this.x;
    prev.angle=this.angle;
    prev.pitch=this.pitch;
    prev.roll=this.roll;
    prev.wheelSpin=this.wheelSpin;
    prev.steering=this.steering;
  }

  drive(dt:number,road:Circuit,cmd:Commands) {
    const spec=cars[this.spec];
    const turn=road.turn(this.z);
    const off=Math.abs(this.x)>6.95;
    this.contact=Math.max(0,this.contact-dt);
    this.steering=damp(this.steering,cmd.steer,cmd.drift?6:12,dt);
    this.slide=cmd.drift && this.speed>12 && Math.abs(this.steering)>.08;
    this.boosting=cmd.boost && this.charge>0 && this.speed>7 && !cmd.brake;
    this.brake=cmd.brake;
    if(this.boosting) this.charge=Math.max(0,this.charge-dt*(this.tuning.includes(0)?.21:.32));
    else if(!cmd.boost) this.charge=Math.min(1,this.charge+dt*(this.slide?.16:.045));
    const health=1-this.damage*.0026;
    const top=spec.speed*health/3.6;
    const gripKit=this.tuning.includes(2);
    const rpm=(this.speed*3.6%47)/47;
    const shift=this.speed>13 && this.speed<78?.17*Math.exp(-rpm*16):0;
    const thrust=cmd.brake?(gripKit?-26:-21):cmd.gas?spec.accel*health*(1-shift)*(1-.34*this.speed/top):-1.7;
    const drag=(this.speed/top)**2 * spec.accel * .66;
    const acceleration=thrust-drag-(off?6:0)-(this.slide?(this.spec===1?1.25:2.35):0)+(this.boosting?14:0)-road.frame(this.z).pitch*9.81;
    this.speed=clamp(this.speed+dt*acceleration,0,top*1.16);

    // In the road frame, a corner pulls a coasting driver toward the outside.
    const grip=spec.grip*(off?.56:1)*(gripKit?1.17:1);
    const sideways=this.steering*clamp(this.speed*.32,0,13)*(this.slide?1.22:1);
    const centrifugal=turn*this.speed*this.speed;
    const response=this.slide?[2.95,2.48,3.2][this.spec]:6.1;
    const change=clamp((sideways-this.sideSpeed)*response,-grip*2,grip*2);
    this.sideSpeed+=dt*(change-clamp(centrifugal,-33,33));
    this.x+=this.sideSpeed*dt;
    this.angle=damp(this.angle,this.sideSpeed*.016+this.steering*(this.slide?.23:.038),8,dt);
    this.pitch=damp(this.pitch,clamp(acceleration*.0018,-.032,.025),7,dt);
    this.roll=damp(this.roll,change*.0017,7,dt);
    if(Math.abs(this.x)>8.32) {
      this.x=Math.sign(this.x)*8.32;
      if(!this.contact) this.speed*=1-Math.min(.4,Math.abs(this.sideSpeed)*.026);
      this.speed*=Math.exp(-dt*.76);
      this.sideSpeed=-Math.sign(this.x)*Math.abs(this.sideSpeed)*.34;
      this.contact=.32;
    }
    for(const stack of road.obstacles){
      const gap=T.MathUtils.euclideanModulo(this.z-stack.m+4,road.length)-4;
      if(gap>2.6 || gap< -2.6 || Math.abs(this.x-stack.x)>1.4)continue;
      const side=Math.sign(stack.x);
      this.x=stack.x-1.42*side;
      this.sideSpeed=-side*Math.max(3,Math.abs(this.sideSpeed)*.52);
      if(!this.contact)this.speed*=.64;
      this.contact=.35;
    }
    this.z+=this.speed*dt*Math.cos(this.angle);
    this.wheelSpin-=this.speed*dt/.34;
  }

  ai(road:Circuit,field:Driver[],expert:boolean,hazard?:{distance:number,lane:number}):Commands {
    const attacker=this.seed===1,technical=this.seed===2;
    const reach=20+this.speed*(technical?1.65:attacker?1.17:1.35);
    let worst=0;
    for(let s=0;s<reach;s+=9) {
      worst=Math.max(worst,Math.abs(road.turn(this.z+s))*(1-s/reach*.53));
    }
    let target=Math.min((expert?84:67)+this.seed*2,Math.sqrt((expert?24:17)/Math.max(.001,worst)));
    let lane=clamp(-road.turn(this.z+29)*154,-3.8,3.8);
    for(const other of field) {
      if(other===this || other.finish) continue;
      const gap=other.z-this.z;
      if(this.seed===3 && gap< -6 && gap> -18 && other.speed>this.speed)lane=clamp(other.x,-4,4);
      if(gap>0 && gap<34 && Math.abs(this.x-other.x)<2.6) {
        lane=other.x>0?-3.2:3.2;
        if(gap<8) target=Math.min(target,other.speed-2);
      }
      if(Math.abs(gap)<6 && Math.abs(this.x-other.x)<3.3) lane=this.x<other.x?-4.4:4.4;
    }
    if(hazard){
      lane=hazard.lane;
      if(hazard.distance<11)target=Math.min(target,21);
    }
    const steer=(lane-this.x)*.29-this.sideSpeed*.079+road.turn(this.z+5)*this.speed**2/75;
    return {gas:this.speed<target,brake:this.speed>target+3,steer:clamp(steer,-1,1),
      boost:(expert||attacker) && worst<.003 && this.charge>(this.boosting?.02:.76),drift:false};
  }

  place(road:Circuit,alpha=1) {
    const {root,body,wheels,rear}=this.vehicle;
    const prev=this.previous;
    const lerp=T.MathUtils.lerp;
    const z=lerp(prev.z,this.z,alpha);
    const x=lerp(prev.x,this.x,alpha);
    const spin=lerp(prev.wheelSpin,this.wheelSpin,alpha);
    const steer=lerp(prev.steering,this.steering,alpha);
    // Span at least one complete road segment in either direction so the
    // heading varies continuously instead of sticking to a single polygon.
    const frame=road.frame(z,road.length/road.count);
    root.position.copy(road.point(z,x));
    root.rotation.set(frame.pitch,frame.yaw-lerp(prev.angle,this.angle,alpha),0,'YXZ');
    body.rotation.set(lerp(prev.pitch,this.pitch,alpha),0,lerp(prev.roll,this.roll,alpha));
    rear.emissiveIntensity=this.brake?3:.48;
    for(const wheel of wheels) {
      if(wheel.parent===body){
        wheel.rotation.set(spin,wheel.position.z<0?-steer*.27:0,0,'YXZ');
      }else wheel.rotation.x=spin;
    }
    return {z,x,forward:frame.forward};
  }
}

export function contact(a:Driver,b:Driver) {
  const lateral=2.03-Math.abs(a.x-b.x);
  const longitudinal=4.6-Math.abs(a.z-b.z);
  if(lateral<=0 || longitudinal<=0) return;
  if (lateral< longitudinal) {
    const side=a.x>b.x?1:-1;
    const impulse=Math.max(0,(b.sideSpeed-a.sideSpeed)*side)*.64;
    a.x+=side*lateral*.51; b.x-=side*lateral*.51;
    a.sideSpeed+=side*impulse; b.sideSpeed-=side*impulse;
    const loss=Math.min(.07,impulse*.007);
    a.speed*=1-loss; b.speed*=1-loss;
  } else {
    const front=a.z>b.z?a:b;
    const back=front===a?b:a;
    const impulse=Math.max(0,back.speed-front.speed)*.61;
    front.speed+=impulse;
    back.speed-=impulse;
    back.z-=longitudinal;
  }
  a.contact=b.contact=.22;
}
