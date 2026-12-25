import type { Driver } from './driving';
import type { Streets } from './streets';

export const contracts=[
  {name:'Clean getaway',goal:'Finish both laps',risk:'Low',cash:700,rep:35,unlock:0},
  {name:'Cash courier',goal:'Escape with $2,000 before bonus',risk:'Medium',cash:1600,rep:70,unlock:0},
  {name:'Glass cargo',goal:'Finish with at most 15% damage',risk:'Medium',cash:2100,rep:95,unlock:35},
  {name:'Interception',goal:'Spin out Vega before lap 2',risk:'High',cash:3200,rep:130,unlock:90},
  {name:'Sideways',goal:'Slide through 3 police gates',risk:'High',cash:4000,rep:165,unlock:150},
  {name:'Most wanted',goal:'Hold 90+ heat for 20 seconds',risk:'Extreme',cash:5500,rep:220,unlock:260}
];

export class Mission {
  gates=0;
  seconds=0;
  down=false;
  missed=false;
  next=0;
  constructor(public id:number){}
  get job(){return contracts[this.id]}
  get progress(){
    if(this.id===3)return this.down?'Vega disabled':this.missed?'Deadline missed':'Target · Vega';
    if(this.id===4)return this.gates+' / 3';
    if(this.id===5)return Math.floor(this.seconds)+' / 20 s';
    return '';
  }
  update(dt:number,s:Streets,p:Driver){
    if(s.heat>=90)this.seconds+=dt;
    else if(this.seconds<20)this.seconds=0;
    if(p.z>=s.course.length&&!this.down)this.missed=true;
    if(this.id!==4||this.gates>=3)return;
    const spacing=s.course.length/5;
    if(!this.next)this.next=spacing;
    if(p.z>=this.next){
      if(p.slide){
        this.gates++;
        s.message('CHECKPOINT  /  '+this.gates+' OF 3');
      }else s.message('MISSED  /  SLIDE UNDER THE LIGHTS');
      this.next+=spacing;
    }
  }
  reward(s:Streets,cash:number){
    const finish=s.outcome==='Finished';
    const escaped=s.outcome==='Escaped';
    const met=[finish,escaped&&cash>=2000,finish&&s.damage<=15,this.down,this.gates>=3,this.seconds>=20];
    return (finish||escaped)&&met[this.id];
  }
}
