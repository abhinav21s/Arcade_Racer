import * as T from 'three';
import { Circuit } from './circuit';
import { Driver, contact } from './driving';
import { cars, vehicle } from './motor';
import { box, lit, surface, texture } from './world';

export type Outcome='Finished'|'Caught'|'Escaped'|'Crashed';
export const prices=cars.map(car=>car.price);
export const reputation=[0,125,400];
export const kits=[
  {name:'Nitro injectors',price:1800,rep:0,tip:'Longer boost · more heat'},
  {name:'Heat reducer',price:2500,rep:0,tip:'25% less heat'},
  {name:'Brakes & grip',price:3500,rep:90,tip:'Stronger braking and traction'},
  {name:'Reinforced bumper',price:2700,rep:60,tip:'Half impact damage'},
  {name:'Oil slick',price:4200,rep:150,tip:'Q · Spin out pursuers'},
  {name:'EMP pulse',price:6400,rep:240,tip:'R · Cut pursuit power for 3 s'}
];
export const wallet=()=>({cash:0,rep:0,owned:[0],damage:cars.map(()=>0),mods:[] as number[],
  glow:'#00e9ff',trail:'#ff4218',wing:false});
export type Wallet=ReturnType<typeof wallet>;
const clamp=T.MathUtils.clamp;
const colors=['#eef2ff','#b2bbc5','#624389','#ca5a16','#126996'];
type Unit={car:Driver,kind:'civilian'|'patrol'|'block',active:boolean,lane:number,pace:number,stunned:number,light?:T.PointLight};

export class Streets {
  units:Unit[]=[];
  police:Unit[]=[];
  heat=0;
  peak=0;
  damage=0;
  style=0;
  passes=0;
  drift=0;
  highSpeed=0;
  arrest=0;
  outOfSight=0;
  spotted=false;
  scraping=false;
  lastBlock=-1;
  escape=false;
  outcome?:Outcome;
  notice='';
  ttl=0;
  streak=0;
  stage=0;
  time=0;
  cooldown=0;
  emp=0;
  oil=0;
  slickM=0;
  slickX=0;
  nextBlock=0;
  oilMark=new T.Mesh(new T.PlaneGeometry(2.8,5),new T.MeshStandardMaterial({color:0x12102a,metalness:.93,roughness:.04,transparent:true,opacity:.92}));
  private seen=new Set<Driver>();
  constructor(public course:Circuit,public wallet:Wallet,public tier:number,public expert:boolean){
    this.oilMark.visible=false;
    this.oilMark.rotation.x=-Math.PI/2;
    course.world.add(this.oilMark);
  }
  async populate() {
    // Reuse the detailed garage meshes and shared geometry cache for street cars.
    for(let i=0;i<9;i++){
      const civilian=i<5;
      const model=await vehicle(civilian?i%2:1,civilian?colors[i]:'#080f1c');
      const lane=[-4.6,4.8,-2.1,2,-4.8][i%5];
      const car=new Driver(model,civilian?i%2:1,125+i*116,lane,i+4);
      const unit:Unit={car,kind:civilian?'civilian':i===8?'block':'patrol',
        active:civilian,lane,pace:[16,20,23,18,26][i%5],stunned:0};
      if(!civilian) {
        const mount=surface(0x151820);
        box(model.body,mount,0,1.43,0,1.16,.055,.23);
        for(const side of [-1,1]){
          const diode=lit(side<0?0xff002d:0x0089ff);
          const led=box(model.body,diode,side*.295,1.49,0,.53,.08,.2);
          led.name=side<0?'red':'blue';
        }
        const decal=texture(512,128,c=>{
          c.fillStyle='white';c.fillRect(0,0,512,128);
          c.fillStyle='#090f26';c.font='italic 900 94px Arial';c.textAlign='center';
          c.fillText('POLICE',256,98);
        });
        const livery=new T.MeshBasicMaterial({map:decal});
        for(const side of [-1,1]){
          const panel=new T.Mesh(new T.PlaneGeometry(1.84,.45),livery);
          panel.position.set(side*.996,.72,0);panel.rotation.y=side*Math.PI/2;
          model.body.add(panel);
        }
        unit.light=new T.PointLight(0x0055ff,0,10);
        unit.light.position.y=1.74;
        model.root.add(unit.light);
      }
      car.speed=unit.pace;
      car.rememberPose();
      model.root.visible=false;
      this.course.world.add(model.root);
      this.units.push(unit);
      if(!civilian)this.police.push(unit);
    }
  }

  get multiplier(){return 1+this.peak*.021+this.tier*.42+(this.expert?.48:0)}
  get pursuit(){return this.stage>=2}
  get status(){return ['CLEAR','PATROLS','PURSUIT','LOCKDOWN'][this.stage]}
  message(line:string,t=1.6){this.notice=line;this.ttl=t}
  get escapeCash(){return Math.floor((1150+this.style)*.82*this.multiplier)}
  awards(place:number) {
    const success=this.outcome==='Finished';
    const keep=success?1:this.outcome==='Escaped'?.82:this.outcome==='Caught'?.16:.28;
    const rate=this.multiplier;
    const pot=1150+this.style+(success?[1150,670,340,140][place-1]:0);
    return {cash:this.outcome==='Escaped'?this.escapeCash:Math.floor(pot*keep*rate),rep:Math.round((75+this.style*.07+this.peak*1.4+(success?65:0))*keep)};
  }
  hit(severity:number) {
    if(this.cooldown>0)return;
    this.cooldown=.75;
    const spike=severity>=6?13:4;
    this.heat=Math.min(100,this.heat+spike);
    this.damage=Math.min(100,this.damage+severity*(this.wallet.mods.includes(3)?.5:1));
    this.message('IMPACT   /   +'+spike+' HEAT');
    if(this.damage>=100)this.outcome='Crashed';
  }
  avoidance(r:Driver){
    let distance=Infinity,lane=0;
    for(const unit of this.units){
      if(!unit.active)continue;
      const other=unit.car;
      const gap=this.gap(other.z,r);
      if(gap<0 || gap>distance || gap>Math.max(12,(r.speed-other.speed)*1.65))continue;
      if(Math.abs(other.x-r.x)>3.1)continue;
      distance=gap;
      lane=other.x>0?Math.max(-5,other.x-4.2):Math.min(5,other.x+4.2);
    }
    return distance===Infinity?undefined:{lane,distance};
  }
  private gap(z:number,p:Driver){
    const l=this.course.length;
    return T.MathUtils.euclideanModulo(z-p.z+l/2,l)-l/2;
  }
  private deploy(unit:Unit,z:number,x:number,speed:number){
    Object.assign(unit.car,{z,x,speed,sideSpeed:0,contact:0,steering:0,angle:0});
    unit.car.rememberPose();
    this.seen.delete(unit.car);
    unit.active=true;
  }
  update(dt:number,p:Driver,field:Driver[],useOil:boolean,useEmp:boolean){
    const road=this.course;
    this.time+=dt;
    this.ttl-=dt;
    this.cooldown-=dt;
    this.emp=Math.max(0,this.emp-dt);
    this.oil=Math.max(0,this.oil-dt);
    p.damage=this.damage;
    const shoulder=Math.abs(p.x)>7;
    const wrongLane=p.x<-.3&&p.speed>2;
    const mods=this.wallet.mods;
    this.highSpeed=p.speed>49?this.highSpeed+dt:0;
    let gain=(shoulder&&p.speed>2?4:wrongLane?1.55:0)+(p.boosting?11:0)+(p.slide?4+14*p.slip+p.speed*.045+p.control*3:0)+(this.highSpeed>2?3.4:0);
    if(p.slide){
      this.drift+=dt;
      this.streak+=dt;
      this.style+=dt*clamp(p.speed*(.6+p.slip*3.5),10,145)*(1+p.control*.85);
    }else this.streak=0;
    if(mods.includes(2)&&p.slide)gain*=1.12;
    if(mods.includes(1))gain*=.75;
    if(mods.includes(0)&&p.boosting)gain*=1.25;
    if(this.tier>0 && gain)gain*=1+this.tier*.09;
    this.heat=clamp(this.heat+dt*(gain||-1.15),0,100);
    if(p.contact>.315 && !this.scraping) this.hit(p.contact>.34?7:Math.min(10,2+Math.abs(p.sideSpeed)*1.8));

    this.scraping=p.contact>.31;
    const last=this.stage;
    this.stage=this.heat>=90?3:this.heat>=70||this.pursuit?2:this.heat>=40?1:0;
    if(this.stage!==last){
      this.message(['AREA CLEAR','PATROLS DEPLOYED','CHASE ACTIVE   /   X TO ESCAPE','LOCKDOWN   /   BLOCK AHEAD'][this.stage],2.6);
    }
    this.peak=Math.max(this.heat,this.peak);
    if(this.pursuit && useEmp && mods.includes(5)&&!this.emp){
      this.emp=18;this.heat=Math.min(100,this.heat+7);this.message('EMP   /   INTERCEPTORS STUNNED');
    }
    if(useOil && mods.includes(4) && !this.oil && p.speed>10){
      this.oil=12;this.slickM=p.z-3;this.slickX=p.x;
      this.oilMark.position.copy(road.point(this.slickM,p.x));this.oilMark.position.y+=.055;
      const frame=road.frame(this.slickM);
      this.oilMark.rotation.set(frame.pitch-Math.PI/2,frame.yaw,0,'YXZ');
      this.message('OIL DEPLOYED');this.heat=Math.min(100,this.heat+5);
    }
    this.oilMark.visible=this.oil>5;
    let sight=false, close=false;
    let patrolIndex=0;
    for(const u of this.units) {
      const c=u.car;
      const patrol=u.kind==='patrol';
      const block=u.kind==='block';
      const index=patrol?patrolIndex++:-1;
      if(patrol){
        const enabled=this.stage>=(index===0?1:index===1?2:3);
        if(enabled&&!u.active)this.deploy(u,p.z+(index===0?72:-19-index*4),index===1?-3:3,Math.max(18,p.speed*.91));
        if(!enabled)u.active=false;
        if(enabled&&!this.pursuit&&this.gap(c.z,p)<-100)this.deploy(u,p.z+175,u.lane,u.pace);
      }
      if(block && this.stage===3 && p.z>this.nextBlock){
        this.deploy(u,p.z+165,Math.sign(p.x||1)*2.8,0);
        this.nextBlock=p.z+465;this.lastBlock=c.z;
        this.message('ROADBLOCK   /   '+(c.x>0?'KEEP LEFT':'KEEP RIGHT'));
      }
      if(!u.active)continue;
      c.rememberPose();
      const gap=this.gap(c.z,p);
      if(block && (gap< -30 || this.stage<2)){u.active=false;continue}
      if(!patrol&&!block && gap< -95 && gap> -155 && c.speed<p.speed){
        this.deploy(u,p.z+420+c.seed*26,u.lane,u.pace);
        continue;
      }
      u.stunned=Math.max(0,u.stunned-dt);
      if(this.oilMark.visible && Math.abs(this.gap(c.z,p)-(this.slickM-p.z))<2.6 && Math.abs(c.x-this.slickX)<1.6){
        c.sideSpeed=c.x<0?-7:7;u.stunned=1.7;
      }
      if(!block){
        let lane=u.lane,goal=u.pace;
        if(patrol && this.pursuit){
          const side=index===1?-1:1;
          lane=clamp(p.x+(gap< -6?side*1.65:side*2.05),-6,6);
          if(index===2 && gap>4)lane=p.x;
          const slot=index===0?2:index===1?-2:9;
          goal=clamp(p.speed+(slot-gap)*.48,11,86);
          if(gap>4 && gap<12 && index===2)goal*=.74;
          if(this.emp>15)u.stunned=.2;
          if(Math.abs(gap)<70 && !u.stunned && (!road.covered(p.z,p.x)||Math.abs(gap)<9&&Math.abs(c.x-p.x)<3.5&&p.speed<16) && Math.abs(road.turn(p.z+gap*.5)*gap)<.74)sight=true;
          if(Math.abs(gap)<6.5 && Math.abs(p.x-c.x)<3.65&&!u.stunned)close=true;
        }
        const acceleration=clamp((u.stunned?0:goal)-c.speed,-18,12);
        c.brake=acceleration< -2;
        c.pitch=T.MathUtils.damp(c.pitch,acceleration*.0022,7,dt);
        c.roll=T.MathUtils.damp(c.roll,-c.sideSpeed*.005,6,dt);
        c.steering=T.MathUtils.damp(c.steering,clamp(c.sideSpeed*.11,-1,1),8,dt);
        c.speed+=acceleration*dt;
        c.sideSpeed=T.MathUtils.damp(c.sideSpeed,clamp((lane-c.x)*2.6,-7,7),5,dt);
        c.x=clamp(c.x+c.sideSpeed*dt,-7.8,7.8);
        c.z+=dt*c.speed;
        c.wheelSpin-=c.speed*dt/.34;
        c.angle=T.MathUtils.damp(c.angle,c.sideSpeed*.025,8,dt);
      }
      for(const r of field){
        if(r.finish || Math.abs(this.gap(c.z,r))>7)continue;
        const wrap=c.z-r.z-this.gap(c.z,r);
        c.z-=wrap;
        if(r===p)this.pass(r,c,block?35:21);
        contact(r,c);
        c.z+=wrap;
        if(block)c.speed=0;
        c.contact=Math.max(0,c.contact-dt);
      }
    }
    for(let i=1;i<field.length;i++)this.pass(p,field[i],16);
    if(this.pursuit){
      if(sight&&!this.spotted&&this.outOfSight>.5)this.message('POLICE  /  VISUAL REGAINED');
      this.spotted=sight;
      this.arrest=clamp(this.arrest+dt*(close && p.speed<16?1:-.9),0,3);
      this.outOfSight=clamp(this.outOfSight+dt*(sight||p.speed<5?-1.5:1),0,4);
      if(this.arrest>=3)this.outcome='Caught';
      if(this.outOfSight>=4){
        if(this.escape)this.outcome='Escaped';
        else{
          this.heat=29;this.stage=0;this.outOfSight=0;this.arrest=0;
          this.message('LOST THEM   /   RACE CONTINUES');
        }
      }
    }
  }

  private pass(p:Driver,other:Driver,cost:number) {
    const dz=other.z-p.z,dx=Math.abs(other.x-p.x);
    if(dz>5)this.seen.delete(other);
    if(Math.abs(dz)<4.6 && dx<2.03 && !p.contact)this.hit(Math.min(cost,1+Math.abs(p.speed-other.speed)*.34+Math.abs(p.sideSpeed-other.sideSpeed)*.42));
    if(!this.seen.has(other)&&dz<=0&&dz> -1 && dx>=2.03&&dx<3.03&&p.speed-other.speed>4){
      this.seen.add(other);
      this.heat=Math.min(100,this.heat+9);
      this.style+=185;this.passes++;
      this.message('NEAR MISS　 +185　 /　 +9 HEAT');
    }
  }
  render(player:Driver,alpha:number) {
    for(const unit of this.units){
      const car=unit.car;
      const gap=this.gap(car.z,player);
      car.vehicle.root.visible=unit.active && gap> -17 && gap<137;
      if(!car.vehicle.root.visible)continue;
      car.place(this.course,alpha);
      if(unit.light){
        const red=Math.sin(this.time*20)>0;
        unit.light.color.set(red?0xff071a:0x094bff);
        unit.light.intensity=unit.stunned?0:55;
        car.vehicle.body.getObjectByName('red')!.visible=red;
        car.vehicle.body.getObjectByName('blue')!.visible=!red;
      }
    }
  }
  dispose(){
    this.course.world.remove(this.oilMark);
    this.oilMark.geometry.dispose();
    this.oilMark.material.dispose();
    for(const u of this.units){
      this.course.world.remove(u.car.vehicle.root);
      if(u.light){
        for(const part of u.car.vehicle.body.children){
          if(part instanceof T.Mesh){
            part.geometry.dispose();part.material.map?.dispose();part.material.dispose();
          }
        }
      }
      u.car.vehicle.dispose();
    }
  }
}
