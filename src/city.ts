import * as T from 'three';
import type {Circuit} from './circuit';
import {batch,box,grit,lit,surface,texture} from './world';

function facade(id:number,neon:string){
  const map=texture(512,1024,c=>{
    c.fillStyle=['#11182d','#241f26','#0c1d27'][id];c.fillRect(0,0,512,1024);
    for(let y=0;y<1024;y+=64){
      c.fillStyle='#050814';c.fillRect(0,y,512,5);
      for(let x=0;x<512;x+=48){
        const light=Math.random();
        c.fillStyle=light<.68?'#19293e':light<.83?'#6895aa':light<.97?'#e8b989':neon;
        c.fillRect(x+4,y+8,39,38);
        c.fillStyle='#090e20aa';
        c.fillRect(x+4,y+8,39,Math.random()*30);
        c.fillRect(x+22,y+8,2,38);
        for(let r=0;r<38;r+=6)c.fillRect(x+4,y+r+8,39,1);
      }
    }
    for(let x=0;x<512;x+=96){
      c.fillStyle='#080a13';c.fillRect(x,0,6,1024);
      c.fillStyle='#354050';c.fillRect(x,0,2,1024);
    }
    c.shadowColor=c.fillStyle=neon;c.shadowBlur=20;
    c.fillRect(0,883,512,4);c.fillRect(9,0,4,884);
  });
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.63,metalness:.32,roughness:.36});
}

export function city(road:Circuit){
  const {id,length,world}=road;
  const street=new T.Group();
  world.add(street);
  const steel=surface(0x253349,.37,.64),concrete=surface(0x526078),dark=surface(0x090e18);
  concrete.map=grit(156,74);
  const tones=[['#00eaff','#ff461d','#cc39ff','#ffd493'],['#ffd293','#ff6329','#9fefdf','#b2ccff'],['#58bcff','#bc6eff','#ff6256','#ffe1ba']][id];
  const neon=tones.map(c=>lit(new T.Color(c).getHex()));
  const towers=tones.map(c=>facade(id,c));
  const signs=['MIDNIGHT   //   24H','FREIGHT  09','WATERFRONT','駐車場   P','HIDEOUT','LOW   VOLTAGE','TUNNEL   /   EVADE','ALLEY   ↗   EVADE'].map((title,i)=>{
    const map=texture(768,128,c=>{
      c.fillStyle='#060816';c.fillRect(0,0,768,128);
      c.fillStyle=c.shadowColor=i>=6?'#21ffff':tones[i%4];
      c.shadowBlur=15;c.font='italic 900 78px Arial';c.textAlign='center';
      c.fillText(title,384,94,726);
      c.fillRect(0,1,768,4);c.fillRect(0,123,768,4);
    });
    return new T.MeshBasicMaterial({map,toneMapped:false});
  });
  const puddles=tones.map(color=>new T.MeshBasicMaterial({transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,map:texture(128,256,c=>{
      const g=c.createRadialGradient(64,128,1,64,128,114);
      g.addColorStop(0,color+'aa');g.addColorStop(1,color+'00');
      c.fillStyle=g;
      for(let y=0;y<256;y++){
        c.globalAlpha=Math.random()*.75;
        c.fillRect(0,y,128,1);
      }
    })}));
  function part(m:number,x:number,y:number,w:number,h:number,d:number,mat:T.Material,angle=0,tilt=0){
    const obj=box(street,mat,0,0,0,w,h,d);
    obj.position.copy(road.point(m,x));obj.position.y+=y;
    obj.rotation.set(tilt,road.frame(m).yaw+angle,0,'YXZ');
    return obj;
  }
  const crowdMap=new T.TextureLoader().load('./crowd.webp');
  crowdMap.colorSpace=T.SRGBColorSpace;
  const crowd=new T.MeshBasicMaterial({map:crowdMap,alphaTest:.45,side:T.DoubleSide});
  const containers=['#7a2721','#1b4356','#b0782f'].map(color=>new T.MeshStandardMaterial({map:texture(512,128,c=>{
    c.fillStyle=color;c.fillRect(0,0,512,128);
    for(let x=0;x<512;x+=14){
      c.fillStyle='#fff2';c.fillRect(x,2,3,124);c.fillStyle='#0006';c.fillRect(x+5,2,6,124);
    }
    c.strokeStyle='#121820';c.lineWidth=6;c.strokeRect(0,0,512,128);
    c.fillStyle='#eee';c.font='bold 42px Arial';c.fillText('NXR  /  CARGO',45,78);
  })}));
  for(let i=0;i<length/24;i++){
    const m=i*24;
    if(m<39||m>length-39)continue;
    for(const side of [-1,1]){
      const n=(i+(side>0?1:0))%4;
      const parcel=road.point(m,side*24);
      if(road.points.some((pt,j)=>j%3===0&&pt.distanceTo(parcel)<19))continue;
      const quay=id===2&&side<0;
      const height=(id===0?29:id===1?9:14)+(i*19%37);
      if(!quay && (id===0||i%3)){
        part(m,side*24,height/2-3,16,height+6,19,towers[n]);
        part(m,side*24,height,16.6,.53,19.4,steel);
        part(m,side*23,height+1,7,2,9,concrete);
        part(m,side*21,height+4,.14,8,.14,steel);
        part(m,side*21,height+8,.21,.21,.21,neon[1]);
        if(i%6===(side>0?1:4) && !road.covered(m,side*6)){
          const fans=new T.Mesh(new T.PlaneGeometry(2.25,2.36),crowd);
          fans.position.copy(road.point(m,side*11.95));fans.position.y+=1.15;
          fans.rotation.y=road.frame(m).yaw-side*1.05;
          street.add(fans);
        }
        // Give the ground floor a recessed entrance, canopy and mullioned glazing.
        part(m,side*15,2,2,5,18,dark);
        part(m,side*13.9,2.6,.14,1.8,16,towers[(n+1)%4]);
        part(m,side*13.4,3.7,1.65,.22,17.5,steel);
        for(let j=-3;j<=3;j++)part(m+j*2.4,side*13.7,2.35,.16,2.5,.12,steel);
        if(i%2===0){
          part(m+5,side*15.6,9,1.4,1.6,2.4,concrete);
          for(let j=0;j<5;j++)part(m+5,side*14.83,8.55+j*.21,.09,.08,1.95,dark);
        }
        part(m,side*13.9,4,12,2,.16,signs[(n+id)%6],-side*Math.PI/2);
        for(let j=-2;j<=2;j++)part(m+j*3,side*13.7,1.5,.12,2.6,.1,neon[n]);
      }else if(!quay||i%3===0){
        for(let j=0;j<1+i%3;j++)part(m,side*14,1.36+j*2.72,12,2.7,2.5,containers[(n+j)%3],-side*Math.PI/2);
      }
      if(quay&&i%5===0){
        const paint=containers[2];
        for(const offset of [-4,4])part(m+offset,-18,11,1.4,24,1.3,paint);
        part(m,-24,22,26,1.1,1.6,paint);
        part(m,-18,25,.6,7,.65,steel);
        part(m,-32,17,.08,10,.08,steel);
        part(m,-32,12,1,.55,1,neon[1]);
        part(m,-18,29,.3,.3,.3,neon[1]);
      }
      if(id===1){
        for(const h of [5,6])part(m,side*11,h,.68,.65,25,steel);
        part(m,side*11,3,.3,7,.42,concrete);
        if(i%5===2)part(m,0,7,23,.85,1,steel);
      }
      const streak=new T.Mesh(new T.PlaneGeometry(4,13),puddles[n]);
      streak.position.copy(road.point(m,side*4.7));streak.position.y+=.027;
      streak.rotation.set(road.frame(m).pitch-Math.PI/2,road.frame(m).yaw,0,'YXZ');
      street.add(streak);
    }
  }
  for(const alley of [false,true]){
    const start=length*(alley?.72:.31);
    const center=alley?6.6:0;
    const width=alley?7:22;
    part(start-4,center,5.4,alley?7:12,alley?1.2:2,.19,signs[alley?7:6]);
    for(let j=0;j<(alley?255:270);j+=5){
      const m=start+j;
      const tint=neon[alley?2:j%40<20?0:1];
      part(m,center,7,width,1,8,concrete);
      for(const side of alley?[1]:[-1,1]){
        part(m,10*side,3,.55,7,8,steel);
        part(m,9.61*side,3,.2,.15,7,tint);
        part(m,9.42*side,4.7,.28,3.6,.25,concrete);
        part(m,center+width*.32*side,6.4,.22,.15,3,tint);
      }
      if(j%15===0)part(m,center,6.15,width,.18,.32,tint);
    }
  }
  batch(street);
  return (t:number,m:number)=>{
    const pulse=Math.sin(t*59)> .8&&Math.abs(m%24)<5?.57:1;
    for(const sign of signs.slice(0,6))sign.color.setScalar(pulse);
  };
}
