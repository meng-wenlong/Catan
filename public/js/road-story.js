// 同一条山路从谷地延伸到林中，结尾再沿地图上的弯道逐段点亮。
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=x=>Math.exp(-x*x);
const {sin,cos,PI}=Math;

function mapRoute(c,t,glow){
  c.save();
  c.lineCap='round';
  c.shadowColor='#ffbd22';c.shadowBlur=12;
  // 从地图下缘的第一个弯道到指尖，再沿路通向山口。
  const sections=[
    [789,807,645,764,864,744,809,713],
    [809,713,657,677,850,684,788,657],
  ];
  sections.forEach(([x,y,a,b,d,e,u,v],i)=>{
    const f=clamp((t-i*.38)/.38);
    if(!f)return;
    c.beginPath();c.moveTo(x,y);
    for(let j=1;j<=24;j++){
      const p=j*f/24,q=1-p;
      c.lineTo(q**3*x+3*q*q*p*a+3*q*p*p*d+p**3*u,q**3*y+3*q*q*p*b+3*q*p*p*e+p**3*v);
    }
    c.strokeStyle='#de8621';c.lineWidth=13;c.stroke();
    c.strokeStyle='#fffbc2';c.lineWidth=6;c.stroke();
    if(f===1)glow(c,u,v,46,'#ffdc56',.88);
  });
  c.restore();
}

export function drawRoadStory(c,images,t,sprite,glow){
  const shot=(image,z,x,y)=>c.drawImage(image,x*(1-z),y*(1-z),1600*z,900*z);
  if(t<1.15){
    const f=ease(t/1.15);
    shot(images.valley,1+.14*f,556,485);
    const w=1300+162*f;
    sprite(c,images.roadBuilding,1063-178*f,w/3-2,w);
  }else if(t<3.12){
    // 先看铺路石，随后抬高视线，跟着探险家的目光找到林间绿光。
    const dt=t-1.15, lift=ease(dt/1.15);
    const z=1+.84*(1-lift)+.28*ease((dt-1.14)/.96);
    shot(images.roadPaving,z,780+587*lift,777-623*lift);
    const age=dt-.22;
    if(age>0 && age<.7){
      c.save();
      c.globalAlpha=.58*(1-age/.7);c.fillStyle='#ffdc98';
      for(let i=0;i<54;i++){
        const x=790+(i%2?1:-1)*(173+(i*157%500)*age);
        const y=790-((i*53)%465)*age+625*age*age;
        c.beginPath();c.arc(x,y,2+i%6,0,2*PI);c.fill();
      }
      c.restore();
    }
    glow(c,1367,154,336,'#63ff98',.82*ease((dt-.84)/1.04));
  }else if(t<4.92){
    const dt=t-3.12;
    shot(images.roadGlimmer,1+.58*(1-ease(dt/1.5)),450,327);
    glow(c,450,327,190,'#a6ff54',.32+.18*cos(dt*6));
    for(let i=0;i<30;i++){
      const f=(t*.63+i*.381)%1,a=f*PI*4+i*.08;
      glow(c,450+cos(a)*147,510-f*315+sin(a)*21,14,'#d2ff62',sin(f*PI));
    }
  }else{
    const dt=t-4.92,z=1+.22*(1-ease(dt/1.4));
    c.save();
    c.translate(800*(1-z),691*(1-z));c.scale(z,z);
    c.drawImage(images.roadEncounter,0,0,1600,900);
    mapRoute(c,dt-.08,glow);
    c.restore();
  }
  c.save();
  for(let i=0;i<43;i++){
    const f=(i*.381+t*(.11+.028*(i%4)))%1;
    c.globalAlpha=.7*sin(f*PI);c.fillStyle=t>2.25?'#ceff8a':'#ffec9b';
    c.beginPath();c.arc((i*283+60*sin(t+i)+72)%1600,938-f*982,1+i%4,0,PI*2);c.fill();
  }
  c.restore();
  glow(c,860,302,1580,'#bcff97',.92*pulse((t-3.12)/.16));
  glow(c,1130,126,1280,'#ffdc91',.66*pulse((t-4.92)/.13));
  c.fillStyle='rgba(7,18,13,'+Math.max(1-ease(t/.32),clamp((t-6.72)/.28))+')';
  c.fillRect(0,0,1600,900);
}
