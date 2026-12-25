import type {Streets} from './streets';
import type {Driver} from './driving';

function clip(name:string,volume:number,loop=false){
  const audio=new Audio('./'+name+'.mp3');
  audio.volume=volume;audio.loop=loop;
  return audio;
}
function play(audio:HTMLAudioElement){
  audio.currentTime=0;
  audio.play().catch(()=>{});
}
const rain=clip('rain',.18,true),skid=clip('skid',.25,true),siren=clip('siren',.19,true);
const alarm=clip('alarm',.2),impact=clip('impact',.44),boost=clip('boost',.33);
const radio=[0,1,2,3].map(i=>clip('radio'+i,.62));
let stage=0,lastDamage=0,boosting=false,searching=false;
export function silence(){
  for(const sound of [rain,skid,siren,alarm,impact,boost,...radio])sound.pause();
}
export function begin(s:Streets){
  stage=0;lastDamage=s.damage;boosting=searching=false;
}
export function effects(s:Streets,p:Driver){
  if(rain.paused)play(rain);
  skid.volume=Math.min(.54,.1+p.slip*.75+p.speed*.001);
  skid.playbackRate=.76+Math.min(.64,p.speed*.005+p.slip*.55);
  if(p.slide && skid.paused)play(skid);
  if(!p.slide)skid.pause();
  if(s.pursuit&&s.emp<=15){
    if(siren.paused)play(siren);
    siren.volume=.22-s.outOfSight*.045;
  }else siren.pause();
  if(s.damage>lastDamage)play(impact);
  if(p.boosting&&!boosting)play(boost);
  const lost=s.outOfSight>1;
  if(s.stage>stage || (lost&&!searching)){
    radio.forEach(a=>a.pause());
    if(!lost)play(alarm);
    play(radio[lost?3:s.stage-1]);
  }
  lastDamage=s.damage;boosting=p.boosting;stage=s.stage;searching=lost;
}
