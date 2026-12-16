// 《棋高一着》镜头以原画中的密令、棋子和火漆为焦点，始终等比取景。
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=(x,width)=>Math.exp(-((x/width)**2));

function feather(c,x,y,size,angle,roll){
  c.save();
  c.translate(x,y);c.rotate(angle);c.scale(size,size*roll);
  const g=c.createLinearGradient(0,-25,0,25);
  g.addColorStop(0,'#da99ff');g.addColorStop(.4,'#763591');g.addColorStop(1,'#240e43');
  c.fillStyle=g;
  c.beginPath();c.moveTo(-82,10);c.quadraticCurveTo(-42,-22,8,-22);
  c.lineTo(2,-13);c.lineTo(15,-22);c.quadraticCurveTo(60,-21,81,4);
  c.quadraticCurveTo(62,21,39,18);c.lineTo(24,8);c.lineTo(31,18);
  c.quadraticCurveTo(9,19,-12,12);c.lineTo(-28,4);c.lineTo(-22,11);
  c.quadraticCurveTo(-60,3,-82,10);c.fill();
  c.strokeStyle='#dda1ff';c.lineWidth=1.4;
  c.beginPath();c.moveTo(-77,9);c.quadraticCurveTo(-8,-13,105,10);c.stroke();
  c.restore();
}

export function drawSpy(c,images,t,glow){
  const shot=(img,z,x,y)=>c.drawImage(img,x*(1-z),y*(1-z),1600*z,900*z);
  if(t<1.5){
    const z=1+.33*ease(t/1.8);
    shot(images.spyLetter,z,675,639);
    glow(c,675,639,108,'#ff803d',.54*pulse(t-1.17,.17));
  }else if(t<3){
    shot(images.spyBow,1+.18*(t-1.5),780,310);
  }else if(t<4.5){
    const z=1.06+.66*(1-ease((t-3)/1.46));
    shot(images.spyKnight,z,585,485);
    glow(c,585,485,280,'#ffe5ac',.69*pulse(t-3.12,.14));
  }else{
    const z=1.04+.51*(1-ease((t-4.5)/1.37))+.025*(t-4.5);
    shot(images.spy,z,1155,456);
    glow(c,1155,456,103,'#ff8978',.72*pulse(t-4.81,.18));
  }
  // 漂尘与划过镜头的羽毛分层运动。
  c.save();
  for(let i=1;i<=65;i++){
    const depth=(i*.618)%1;
    c.fillStyle=i%2?'#ffd59f':'#e6d6ff';
    c.globalAlpha=.32+.3*Math.sin(i+t*3);
    c.beginPath();
    c.arc((i*231+t*depth*33)%1600,900-(i*81+t*(15+39*depth))%900,1+depth*2,0,Math.PI*2);
    c.fill();
  }
  c.globalAlpha=1;
  if(t>4.22){
    for(let i=0;i<12;i++){
      const f=(t-4.22-.16*i)/1.86;
      if(f<0||f>1)continue;
      feather(c,(i*461)%1780-275*f+72*Math.sin(6*f+i),1120*f-110,.32+i%4*.23,
        .55+Math.sin(5*f+i),Math.cos(f*9+i));
    }
  }
  // 翻页时两道弯曲纸边掠过画面，书页完全遮住时切到棋子特写。
  if(Math.abs(t-3)<.28){
    for(let i=0;i<2;i++){
      const x=800-(t-3)*9600+i*160;
      const g=c.createLinearGradient(x-1190,0,x+920,0);
      g.addColorStop(0,'#583051');g.addColorStop(.24,'#ffd99b');
      g.addColorStop(.75,'#fff8e3');g.addColorStop(1,'#8b5037');
      c.fillStyle=g;c.strokeStyle='#ffe9ae';c.lineWidth=6;
      c.beginPath();c.moveTo(x-930,0);c.quadraticCurveTo(x-1330,498,x-984,900);
      c.lineTo(x+1110,900);c.quadraticCurveTo(x+795,415,x+936,0);c.closePath();c.fill();c.stroke();
    }
  }
  const sweep=(t-4.5)/.28;
  if(Math.abs(sweep)<1)feather(c,800+2850*sweep,440,-29,-.33,1.34);
  c.fillStyle='rgba(9,3,23,'+Math.max(1-ease(t/.3),clamp((t-6.72)/.28))+')';
  c.fillRect(0,0,1600,900);
  c.restore();
}
