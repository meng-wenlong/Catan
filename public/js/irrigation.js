import {impactTime} from './cutin-timing.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;

function sluice(c,img,dt){
  // 沿两侧立柱提起闸板，水纹从闸下向镜头加速展开。
  const lift=85*ease(dt/.56);
  c.save();
  c.drawImage(img,0,0,1600,900);
  // 直接在逻辑画幅中裁切闸板，升到顶时与原画完全重合。
  c.save();
  c.beginPath();
  c.rect(618,286-lift,432,328);
  c.clip();
  c.drawImage(img,0,85-lift,1600,900);
  c.restore();
  c.strokeStyle='#d8ffff';
  c.lineCap='round';
  for(let i=0;i<145;i++){
    const f=(dt*1.7+i*.618)%1;
    const x=(i*71%137)/68-1;
    const y=530+f*f*400;
    c.globalAlpha=.72*Math.sin(Math.PI*f);
    c.lineWidth=1+i%4;
    c.beginPath();
    c.moveTo(828+x*(205+290*f*f),y);
    c.lineTo(828+x*(210+290*f*f+44*f),y+56*f);
    c.stroke();
  }
  for(let i=0;i<120;i++){
    const f=(dt+i*.381)%1;
    const side=i%2?1:-1;
    c.globalAlpha=.88*(1-f);
    c.fillStyle='#efffff';
    c.beginPath();
    c.arc(810+side*(230+i%65+f*(130+i%17*23)),760-(450+i%23*29)*f+1170*f*f,2+i%6,0,2*Math.PI);
    c.fill();
  }
  c.restore();
}

export function drawIrrigation(c,images,t,count,sprite,glow){
  const shot=(img,z,x,y)=>c.drawImage(img,x*(1-z),y*(1-z),1600*z,900*z);
  const dt=t-impactTime('irrigation');
  if(t<1.82){
    shot(images.canalCommand,1.15-.15*ease(t/2),388,296);
  }else if(dt<0){
    const jolt=t<2.61?0:Math.exp(-12*(t-2.61))*Math.sin(65*(t-2.61));
    shot(images.canalBeam,1+.14*ease((t-1.82)/1.9),1020,665+110*jolt);
  }else if(t<4.94){
    sluice(c,images.canalGate,dt);
    glow(c,820,620,710,'#bcffff',.68*Math.exp(-dt*6));
  }else{
    const f=t-4.94;
    shot(images.canalFields,1+.18*(1-ease(f/2)),910,456);
    glow(c,790,454,1120,'#fff9df',.95*Math.exp(-f*6));
    const scale=ease((t-5.42)/.32);
    if(scale){
      c.save();
      c.translate(1100,535);c.scale(scale,scale);
      c.fillStyle='#152723ef';c.strokeStyle='#ffe19a';c.lineWidth=4;
      c.beginPath();c.roundRect(-120,-57,240,114,57);c.fill();c.stroke();
      sprite(c,images['icon-wheat'],-62,0,98);
      c.fillStyle='#fff5cf';c.textBaseline='middle';c.textAlign='center';c.font='bold 56px Georgia, serif';
      c.fillText('×'+count,43,3,122);
      c.restore();
    }
  }
  c.fillStyle='rgba(3,8,23,'+Math.max(1-ease(t/.32),clamp((t-6.72)/.28))+')';
  c.fillRect(0,0,1600,900);
}
