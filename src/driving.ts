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
  spinTime=0;
  slip=0;
  control=0;
  private driftBias=cars[this.spec].drift;
  private yawSlip=0;
  private throttle=0;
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
  private axles:T.Group[]=[];
  constructor(public vehicle:Vehicle, public spec:number, public z:number, public x:number,public seed:number) {
    // The sprung chassis can roll and pitch while wheel hubs stay on the road.
    vehicle.root.updateMatrixWorld(true);
    for(const wheel of vehicle.wheels){
      const axle=new T.Group();
      wheel.getWorldPosition(axle.position);
      vehicle.root.worldToLocal(axle.position);
      vehicle.root.add(axle);
      axle.attach(wheel);
      this.axles.push(axle);
    }
  }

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
    const ratio=clamp(this.speed/(spec.speed/3.6),0,1);
    const wet=road.covered(this.z,this.x)?.97:.81;
    const surface=wet*(off?.59:1);
    const handbrake=cmd.drift&&this.speed>11;
    const counter=this.yawSlip*cmd.steer<0;
    this.steering=damp(this.steering,cmd.steer,(counter?16:13-6*ratio)*(handbrake?.86:1),dt);
    this.throttle=damp(this.throttle,cmd.gas&&!cmd.brake?1:0,cmd.brake?18:8,dt);
    this.boosting=cmd.boost && this.charge>0 && this.speed>7 && !cmd.brake;
    this.brake=cmd.brake;
    if(this.boosting) this.charge=Math.max(0,this.charge-dt*(this.tuning.includes(0)?.21:.32));
    else if(!cmd.boost) this.charge=Math.min(1,this.charge+dt*(this.slide?.16:.045));
    const health=1-this.damage*.0026;
    const top=spec.speed*health/3.6;
    const gripKit=this.tuning.includes(2);
    const rpm=(this.speed*3.6%47)/47;
    const shift=this.speed>13 && this.speed<78?.17*Math.exp(-rpm*16):0;
    // Pitch shifts axle load. Lateral load consumes the remaining friction budget.
    const load=clamp(this.pitch/.05,-1,1);
    const lateralUse=clamp(Math.abs(this.roll)/.08,0,1);
    const available=surface*Math.sqrt(1-.42*lateralUse*lateralUse);
    const driveLimit=available*18*(1+.17*load)*(this.boosting?1.65:1);
    const brakeLimit=available*(gripKit?31:26)*(1-.1*load);
    const torque=spec.accel*health*(1-shift)*(1-.34*this.speed/top);
    const power=this.throttle*torque+(this.boosting?14:0);
    const thrust=cmd.brake?-brakeLimit:Math.min(power,driveLimit)-(1-this.throttle)*1.7;
    const drag=(this.speed/top)**2*spec.accel*.66;
    const scrub=this.slip*(8-5.6*this.control);
    const acceleration=thrust-drag-(off?6:0)-scrub-road.frame(this.z).pitch*9.81;
    this.speed=clamp(this.speed+dt*acceleration,0,top*1.16);

    const combined=Math.sqrt(1-.32*(thrust/Math.max(1,brakeLimit))**2);
    const grip=spec.grip*surface*(gripKit?1.17:1)*combined*(1-.24*ratio**2);
    const lateralLimit=grip*2.72*(1-.13*Math.abs(load));
    const target=this.steering*clamp(this.speed*.32,0,13)*(1-.16*ratio);
    const demand=(target-this.sideSpeed)*(handbrake?3.4:6.1);
    const curve=clamp(turn*this.speed*this.speed,-33,33);
    const overload=Math.max(0,Math.abs(demand)-lateralLimit);
    // Keep rear slip while balancing the throttle. Counter-steering trims yaw.
    const balance=this.slide&&cmd.gas&&!cmd.brake&&Math.abs(this.steering)<.48;
    const hold=balance?this.yawSlip*.91:0;
    const kick=handbrake?this.steering*this.driftBias:hold;
    const slipTarget=kick+Math.sign(demand)*Math.min(.23,overload*.004*ratio);
    this.yawSlip=damp(this.yawSlip,slipTarget,counter?10:handbrake?6:4,dt);
    this.slip=Math.abs(this.yawSlip);
    this.slide=this.speed>11&&this.slip>(this.slide?.063:.105);
    const clean=this.slide&&!off&&!this.contact&&!cmd.brake;
    const sweetSpot=clamp(1-Math.abs(this.slip-.32)*3,0,1);
    this.control=damp(this.control,clean?sweetSpot*(counter?1:balance?.93:.65):0,7,dt);
    const limit=lateralLimit*(1-.42*this.slip);
    const change=clamp(demand,-limit,limit);
    this.sideSpeed+=dt*(change-curve);
    this.x+=this.sideSpeed*dt;
    const direction=Math.atan2(this.sideSpeed,Math.max(16,this.speed));
    if(!this.spinTime)this.angle=damp(this.angle,direction+this.yawSlip,10,dt);
    if(this.spinTime>0){
      this.spinTime=Math.max(0,this.spinTime-dt);
      this.angle+=dt*Math.PI*2;
      this.speed*=Math.exp(-dt*1.15);
      if(!this.spinTime){
        this.angle-=Math.PI*2;
        this.previous.angle-=Math.PI*2;
      }
    }
    this.pitch=damp(this.pitch,clamp(acceleration*.0024,-.052,.039),7,dt);
    this.roll=damp(this.roll,-change*.00265,7,dt);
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
    this.z+=this.speed*dt*Math.cos(direction);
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
    const {root,body,rear,brakePool}=this.vehicle;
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
    brakePool.material.opacity=this.brake?.85:.24;
    const curveSteer=Math.atan((cars[this.spec].length*.6)*road.turn(z));
    for(const axle of this.axles){
      const front=axle.position.z<0;
      axle.visible=body.visible;
      axle.rotation.set(spin,front?curveSteer-steer*.31:0,0,'YXZ');
    }
    return {z,x,forward:frame.forward};
  }
}

export function contact(a:Driver,b:Driver) {
  const lateral=2.03-Math.abs(a.x-b.x);
  const carA=cars[a.spec],carB=cars[b.spec];
  const longitudinal=(carA.length+carB.length)*.5-Math.abs(a.z-b.z);
  const totalMass=carA.kg+carB.kg;
  if(lateral<=0 || longitudinal<=0) return;
  if (lateral< longitudinal) {
    const side=a.x>b.x?1:-1;
    const impulse=Math.max(0,(b.sideSpeed-a.sideSpeed)*side)*1.28;
    a.x+=side*lateral*carB.kg/totalMass; b.x-=side*lateral*carA.kg/totalMass;
    a.sideSpeed+=side*impulse*carB.kg/totalMass; b.sideSpeed-=side*impulse*carA.kg/totalMass;
    const loss=Math.min(.07,impulse*.007);
    a.speed*=1-loss; b.speed*=1-loss;
  } else {
    const front=a.z>b.z?a:b;
    const back=front===a?b:a;
    const impulse=Math.max(0,back.speed-front.speed)*1.22/totalMass;
    front.speed+=impulse*cars[back.spec].kg;
    back.speed-=impulse*cars[front.spec].kg;
    back.z-=longitudinal;
  }
  a.contact=b.contact=.22;
}
