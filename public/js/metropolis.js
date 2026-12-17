// 每两秒一小节。前三小节是人物，第四小节的强拍切入全城，尾音留一秒。
const {sin,cos,PI}=Math;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=(x,w)=>Math.exp(-((x/w)**2));

// 以画幅内固定点为推拉中心，特效同原画共用坐标，避免镜头移动时漂移。
const shots={
  science:[[1075,559,1.06,1.34],[1120,530,1.27,1.03],[800,322,1.31,1.01],[967,172,1.39,1]],
  trade:[[688,289,1.24,1.01],[860,540,1.02,1.14],[810,340,1.16,1.01],[802,430,1.31,1]],
  politics:[[989,441,1,1.21],[910,570,1.17,1.02],[638,203,1.24,1],[747,213,1.36,1]],
};
function star(c,x,y,r){
  c.save();c.translate(x,y);c.scale(r,r);c.fillStyle='#fffce1';
  c.beginPath();c.moveTo(0,-1);
  for(let i=0;i<4;i++){c.quadraticCurveTo(.05,-.06,1,0);c.rotate(PI/2)}
  c.fill();c.restore();
}

function laboratory(c,img,i,t,glow){
  if(i===0){
    // 将悬停的原画液滴移入瓶口，瓶颈挡住下落末段。
    const d=clamp((t-.38)/.61)**2;
    c.save();
    c.beginPath();c.ellipse(1079,539,18,32,0,0,2*PI);c.clip();
    c.drawImage(img,39,0,1600,900);
    c.restore();
    c.save();
    c.beginPath();c.rect(1040,500,80,80);c.clip();
    c.translate(0,140*d);
    c.beginPath();c.moveTo(1079,507);
    c.bezierCurveTo(1076,523,1046,567,1079,569);
    c.bezierCurveTo(1112,567,1082,523,1079,507);c.clip();
    c.drawImage(img,0,0,1600,900);
    c.restore();
    glow(c,1077,540+d*190,49+260*ease((t-.9)/.6),'#78ff93',.36+.6*pulse(t-1.2,.32));
    if(t>1)for(let j=0;j<24;j++){
      const p=(t*1.75+j*.27)%1;
      star(c,1075+sin(j*8)*95,806-128*p,7*sin(p*PI));
    }
    return;
  }
  if(i===1){
    glow(c,1230,496,174,'#38cfff',.42+.23*sin(9*t));
    for(let j=0;j<28;j++){
      const p=clamp((t-.53-j%4*.29)/.49),a=j*2.4;
      star(c,866+cos(a)*185*p,796+sin(a)*101*p+102*p*p,10*sin(p*PI));
    }
    return;
  }
  const x=i===2?800:960,y=i===2?355:151;
  glow(c,x,y,320,'#41ffb2',.34+.14*sin(t*6));
  for(let j=0;j<64;j++){
    const p=(j*.637+t*.54)%1,a=j*2.4+t*3,r=50+p*(i===2?355:144);
    star(c,x+r*cos(a),y+104+r*.29*sin(a)-p*284,(4+j%11)*sin(p*PI));
  }
}

function harbor(c,i,t,glow){
  if(i===0||i===3){
    // 船首浪花与远处海面反光分开运动。
    for(let j=0;j<110;j++){
      const p=(t*1.27+j*.423)%1;
      if(i===0){
        c.fillStyle='rgba(231,254,255,'+sin(p*PI)+')';
        c.beginPath();c.arc(1330+326*sin(j*31)-285*p,914-(95+j%7*36)*sin(p*PI),1+j%5,0,2*PI);c.fill();
      }else{
        star(c,(j*317)%1600,512+j*137%388,13*sin(p*PI)**7);
      }
    }
    if(i===3)for(let j=0;j<7;j++){
      const x=1460-j*123-t*(188+j*17),y=96+j%3*58+sin(t*3+j)*21;
      const flap=sin(t*8+j)*14;
      c.beginPath();c.moveTo(x-24,y-flap);c.quadraticCurveTo(x-9,y-9,x,y);
      c.quadraticCurveTo(x+7,y-10,x+21,y-flap);c.quadraticCurveTo(x+5,y-5,x,y+6);
      c.closePath();c.fillStyle='#fffdf1';c.fill();
    }
  }else{
    for(let j=0;j<34;j++){
      const x=i===1?320+j*37:1040+j*14,y=i===1?655+sin(j*.27)*76:810+j%4*13;
      const a=pulse(t-.24-j*.041,.11);
      if(a>.01){glow(c,x,y,81,'#ffc565',a*.34);star(c,x,y,a*22)}
    }
  }
}

function reception(c,i,t,glow){
  if(i===1){
    const a=pulse(t-1.22,.27);
    glow(c,955,600,137,'#ffb04e',a*.8);star(c,949,576,a*45);
  }
  if(i===2)glow(c,766,42,680,'#ffe4a2',.14+.26*ease(t));
  for(let j=0;j<78;j++){
    const z=1+j%5,x=((j*439+t*46*z)%1920)-160+sin(j+t*3)*32;
    const y=((j*273+t*49*z)%1080)-90;
    if(i===1||i===2){star(c,x,y,z*(1+sin(j+t*4)));continue}
    c.save();c.translate(x,y);c.rotate(j+t*2);c.scale(z,z*cos(t*4+j));
    c.fillStyle=['#ffe58a','#ff9eb8','#fff3ed'][j%3];
    c.beginPath();c.moveTo(-3,0);c.quadraticCurveTo(0,-3,3,0);c.quadraticCurveTo(0,2,-3,0);c.fill();c.restore();
  }
}

export function drawMetropolis(c,images,key,time,glow){
  const kind=key.slice(6),i=Math.min(3,Math.floor(time/2)),t=time-i*2;
  const [x,y,start,end]=shots[kind][i];
  const p=t/(i===3?3:2),zoom=start+(end-start)*(.57*ease(p)+.43*p);
  c.save();c.translate(x,y);c.scale(zoom,zoom);c.translate(-x,-y);
  const img=images[key+i];
  c.drawImage(img,0,0,1600,900);
  if(kind==='science')laboratory(c,img,i,t,glow);
  if(kind==='trade')harbor(c,i,t,glow);
  if(kind==='politics')reception(c,i,t,glow);
  c.restore();
  const hit=pulse(time-6,.19);
  if(hit>.001){c.fillStyle='rgba(255,250,220,'+hit*.93+')';c.fillRect(0,0,1600,900)}
  for(const cut of [2,4]){
    const x=800+(time-cut)*6800;
    if(x>-500&&x<2100)glow(c,x,450,740,'#ffebc0',.65);
  }
}
