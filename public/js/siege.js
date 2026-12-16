import {impactTime} from './cutin-timing.js';
// 城破短片使用与进步卡相同的时钟，所有碎片轨迹可暂停、回放。
const W=1600,H=900;
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>1-(1-clamp(x))**3;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const random=i=>(Math.sin(i*134.52+31)*43853.45%1+1)%1;

// 沿门中缝分开两扇门，再用垂直平分线分割成不规则的刚性碎块。
function fracture(side){
  const rand=i=>random(i+(side>0?287:0));
  const seeds=Array.from({length:26},(_,i)=>[800+side*(i%5+rand(i))*160,
    (Math.floor(i/5)+rand(51+i))*168]);
  return seeds.map(([x,y],i)=>{
    let poly=[[800,0],[800+side*800,0],[800+side*800,H],[800,H]];
    for(const [u,v] of seeds){
      if(u===x&&v===y)continue;
      const distance=([a,b])=>(a-(u+x)/2)*(u-x)+(b-(v+y)/2)*(v-y);
      const clipped=[];
      poly.forEach((a,j)=>{
        const b=poly[(j+1)%poly.length],da=distance(a),db=distance(b);
        if(da<=0)clipped.push(a);
        if((da>0)!==(db>0)){
          const f=da/(da-db);
          clipped.push([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])]);
        }
      });
      poly=clipped;
    }
    const path=new Path2D();
    for(const [a,b] of poly)path.lineTo(a,b);
    path.closePath();
    const reach=Math.hypot(x-800,y-570);
    return {x,y,path,delay:reach*.00023,spin:side*(rand(i+9)-.45)*4,
      vx:side*(340+rand(i+19)*940),vy:(y-600)*.81-260*rand(i+36)};
  });
}
const stones=[...fracture(-1),...fracture(1)];

function light(c,x,y,r,strength){
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha=clamp(strength);
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#ffdc79');g.addColorStop(.3,'#ff5b1e9c');g.addColorStop(1,'#ff340000');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore();
}

function breach(c,img,dt){
  c.save();
  const zoom=1.02+.26*clamp(1+dt)**2+.68*ease(dt/.86);
  c.translate(800,505);c.scale(zoom,zoom);c.translate(-800,-505);
  if(dt<0){
    c.drawImage(img,0,0,W,H);
    const heat=smooth((dt+.76)/.75);
    c.shadowBlur=25;c.shadowColor='#ff4d00';c.fillStyle='#fff4b2';
    c.fillRect(800-heat*3,847-heat*521,6*heat,521*heat);
    light(c,800,590,490,heat*.8);
  }else{
    for(const s of stones){
      const f=Math.max(0,dt-s.delay);
      const x=s.x+f*s.vx,y=s.y+f*s.vy+f*f*1580;
      if(y>1190||x< -280||x>1880)continue;
      c.save();c.translate(x,y);c.rotate(s.spin*f);c.translate(-s.x,-s.y);
      c.clip(s.path);c.drawImage(img,0,0,W,H);
      c.strokeStyle='rgba(255,152,66,'+clamp(1-f*4)+')';
      c.lineWidth=2;c.stroke(s.path);c.restore();
    }
  }
  c.restore();
}

function ash(c,t){
  for(let i=1;i<=176;i++){
    const z=random(i),f=(random(i+209)+t*(.2+z*.31))%1;
    const x=random(i+451)*2000-330+f*350+45*Math.sin(t*3+i);
    const y=930-f*987;
    c.globalAlpha=Math.sin(f*Math.PI)*(.45+z*.55);
    c.fillStyle=i%3?'#ff8326':'#fff1a6';
    c.beginPath();c.ellipse(x,y,1+z*5,1+z,-1.16,0,Math.PI*2);c.fill();
  }
  c.globalAlpha=1;
}

// 城门冲击 → 穿过缺口 → 旗帜落下，舰长从右侧进入前景。
export function drawSiege(c,images,t,aspect){
  const dt=t-1.01;
  const shake=dt<0?.14*smooth(t):Math.exp(-dt*5);
  const dx=Math.sin(94*t)*26*shake,dy=Math.cos(68*t)*30*shake;
  c.save();
  c.translate(dx,dy);
  const push=ease(dt/1.4),scale=1.05+.18*push+.014*t;
  c.drawImage(images.siegeCity,800*(1-scale),450*(1-scale),W*scale,H*scale);
  for(let i=0;i<8;i++){
    const x=[92,262,397,582,1042,1248,1390,1510][i];
    light(c,x,596-i%3*55,210,.33+.13*Math.sin(i+13*t)+.09*Math.sin(i*4+t*24));
  }
  if(dt<1.1)breach(c,images.siegeGate,dt);
  if(dt>=0){
    light(c,800,534,1450,Math.exp(-dt*6));
    // 小块碎石先向外抛出，再随重力落下。
    if(dt<1.2)for(let i=1;i<=74;i++){
      const f=dt-random(i)*.14;
      if(f<0)continue;
      const x=800+(random(i+287)-.5)*2700*f;
      const y=540-(190+random(i+72)*1190)*f+1550*f*f;
      const size=3+random(i+453)*16;
      c.save();c.translate(x,y);c.rotate(f*i*.68);c.scale(size,size);
      c.fillStyle='#2a1920';c.beginPath();c.moveTo(-1,-.3);c.lineTo(-.4,-.87);
      c.lineTo(1,-.4);c.lineTo(.6,.56);c.lineTo(-.6,.72);c.closePath();c.fill();
      c.fillStyle='#d77a39';c.fillRect(-.4,-.84,1,.15);c.restore();
    }
    // 烟尘由两侧向上翻卷，随后露出街道。
    if(dt<1.6)for(let i=1;i<=38;i++){
      const f=clamp(dt*.76-random(i)*.19);
      const x=800+(i%2?1:-1)*(140+random(i)*730)*ease(f*2);
      const y=826-random(i+98)*590*f-298*f;
      const r=100+f*260;
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'#472538');g.addColorStop(.55,'#7f4031bd');g.addColorStop(1,'#ed813000');
      c.globalAlpha=(1-f)**2*.88;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
    c.globalAlpha=1;
    // 以实际可见取景框定位，避免窄屏裁掉旗徽或舰长的眼睛。
    const width=Math.min(W,H*aspect), height=Math.min(H,W/aspect);
    const bottom=450+height/2;
    const flag=ease((t-1.46)/1.02);
    const size=Math.min(width*.47,height*.84);
    const lift=Math.max(0,height*.67-size);
    c.save();c.translate(800-width*.49,bottom-lift+(size+lift)*(1-flag)*1.2);
    c.rotate(-.13+.19*flag+.022*Math.sin(t*4));
    if(lift>0){
      c.fillStyle='#1e1010';c.fillRect(.062*size,-6,.028*size,lift+20);
      c.fillStyle='#ac5224';c.fillRect(.062*size,-6,1.5,lift+20);
    }
    c.drawImage(images.siegeFlag,0,-size,size,size);
    c.restore();
    const enter=ease((t-1.82)/1.15);
    const h=Math.min(height*.99,width*1.16)*(1+.04*smooth((t-2.78)/1.25));
    const x=800+.21*width-.44*h+width*(1-enter);
    c.drawImage(images.siegeCaptain,x,bottom-h+8,h*1.5,h);
    light(c,800-width*.13,bottom-height*.26,420,.22+.08*Math.sin(t*8));
  }
  ash(c,t);
  c.restore();
  c.fillStyle='rgba(4,6,12,'+Math.max(1-ease(t/.38),smooth((t-3.86)/.34))+')';
  c.fillRect(0,0,W,H);
}

// 破坏者：守军对切、内应开门、城破、女王受礼。与城市陷落共用城门和余烬。
export function drawBetrayal(c,images,t){
  const impact=t-impactTime('saboteur');
  c.save();
  c.fillStyle='#090911';
  c.fillRect(0,0,W,H);
  if(t<1.6){
    c.drawImage(images.siegeCity,0,0,W,H);
    c.fillStyle='#071125a1';c.fillRect(0,0,W,H);
    // 斜切分镜里保留两张卡的原姿势。
    const cut=1-ease((t-.21)/.64);
    c.drawImage(images.warlord,-420+65*t,-175,1935,1290);
    c.save();
    c.translate(1030*cut,0);
    c.beginPath();c.moveTo(974,0);c.lineTo(654,H);c.lineTo(W,H);c.lineTo(W,0);
    c.closePath();c.clip();
    c.drawImage(images.siegeCity,0,0,W,H);
    c.fillStyle='#0b142578';c.fillRect(0,0,W,H);
    c.drawImage(images.deserter,46-55*t,-35,1710,1140);
    c.beginPath();c.moveTo(974,0);c.lineTo(654,H);
    c.strokeStyle='#ffdb94';c.lineWidth=9;c.stroke();
    c.restore();
    light(c,800,430,620,.55*Math.exp(-(((t-.65)/.17)**2)));
  }else if(t<3.5){
    // 先露出胸前徽记，再拉开到城外的海盗船队。
    const z=1+.68*(1-ease((t-1.6)/2.55));
    const x=720*(1-z),y=510*(1-z);
    c.drawImage(images.betrayal,x,y,W*z,H*z);
    light(c,x+722*z,y+554*z,140,.88*Math.exp(-(((t-2.08)/.21)**2)));
  }else if(t<4.55){
    c.translate(16*Math.sin(t*87),10*Math.cos(t*71));
    c.drawImage(images.siegeCity,-45,-26,W+90,H+52);
    breach(c,images.siegeGate,impact);
    if(impact>=0)light(c,800,500,1500,Math.exp(-impact*6));
  }else{
    const z=1+.28*(1-ease((t-4.55)/1.6))+.012*(t-4.55);
    c.drawImage(images.saboteur,800*(1-z),98*(1-z),W*z,H*z);
    light(c,1377,318,104,.7*Math.exp(-(((t-5.5)/.25)**2)));
  }
  c.restore();
  ash(c,t);
  c.fillStyle='rgba(7,4,10,'+Math.max(1-ease(t/.32),smooth((t-6.7)/.3))+')';
  c.fillRect(0,0,W,H);
}
