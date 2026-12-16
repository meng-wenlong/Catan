// 同一顶红缨盔从铁匠手中交到将军臂弯。以面甲为切镜参照，不变形人物。
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=(t,d)=>Math.exp(-((t/d)**2));

export function drawSmith(c,images,t,levels,sprite,glow){
  const shot=(img,z,x,y)=>c.drawImage(img,x*(1-z),y*(1-z),1600*z,900*z);
  if(t<2.15){
    const enter=ease(t/1.14);
    const offer=ease((t-1.03)/1.12);
    shot(images.forge,1.19-.16*enter,320,488);
    glow(c,173,462,533,'#ff7826',.34+.08*Math.sin(21*t));
    // 从炉火移到原版立绘，递盔时推近至下一镜的交接位置。
    const w=1200+206*enter+274*offer;
    sprite(c,images.smith,853+877*(1-enter)+233*offer,w/3-2,w);
  }else if(t<4.94){
    const dt=t-2.15;
    const z=1+.78*(1-ease(dt/1.75))+.054*ease((dt-1.68)/1.03);
    shot(images.smithHandover,z,825,470);
    const f=clamp((dt-.26)/.86);
    glow(c,825+(f-.5)*220*z,470-67*z,112,'#ffe6ad',.75*Math.sin(f*Math.PI));
  }else{
    const dt=t-4.94;
    shot(images.smithOath,1+.21*(1-ease(dt/1.76)),831,353);
    // 沿用原有的骑士晋升提示，放在披风前，避开头盔和人物。
    levels.forEach((level,i)=>{
      const f=ease((dt-.4-i*.16)/.37);
      if(!f)return;
      const x=318+(i-(levels.length-1)/2)*125;
      glow(c,x,597,119,'#ffba59',.65*f);
      sprite(c,images['piece-knight'+level+'-white'],x,664-67*f,127*f);
    });
  }

  c.save();
  c.globalCompositeOperation='lighter';
  for(let i=1;i<=98;i++){
    const f=(i*.618+t*(.18+i%7*.039))%1;
    const x=(i*379+f*286+25*Math.sin(8*f+i))%1750-75;
    c.globalAlpha=.8*Math.sin(f*Math.PI);
    c.fillStyle=i%3?'#ff8632':'#ffe4a1';
    c.beginPath();c.ellipse(x,940-f*1000,2+i%6,1+i%2,-1.17,0,Math.PI*2);c.fill();
  }
  c.restore();
  glow(c,808,428,970,'#ffbd6b',.52*pulse(t-2.15,.12));
  glow(c,389,206,1750,'#ffe6b5',pulse(t-4.94,.17));
  c.fillStyle='rgba(18,6,5,'+Math.max(1-ease(t/.36),clamp((t-6.72)/.28))+')';
  c.fillRect(0,0,1600,900);
}
