// 两段航海故事共用 1600 × 900 画幅。镜头与粒子都从当前秒数还原。
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=x=>Math.exp(-x*x);
const {sin,cos,PI}=Math;
const sites={wood:[314,337],brick:[1284,303],ore:[956,166],wheat:[685,351],sheep:[1110,411]};

function shot(c,img,z,x=800,y=450){
  c.drawImage(img,x*(1-z),y*(1-z),1600*z,900*z);
}

function sparkles(c,t,y){
  c.save();
  c.fillStyle='#fff9be';
  for(let i=1;i<=66;i++){
    const a=Math.max(0,sin(t*5+i*17))**6;
    const x=800+(i*173)%780+14*sin(i+t);
    c.globalAlpha=a*.86;
    c.fillRect(x,y+i*47%114,4+18*a,2);
  }
  c.restore();
}

// 红帆旗舰依浪起伏，前后两层海浪与远处的随行船分别移动。
function convoy(c,images,t,sprite){
  const f=ease(t/2.4);
  shot(c,images.sea,1+.09*f);
  for(const side of [-1,1]){
    sprite(c,images.merchantFleet,850+side*(494+134*f)-47*t,490+sin(t*3+side)*11,365+68*f,.05*side);
  }
  sprite(c,images.wave,790+54*sin(3*t),516,1900,-.035);
  const x=1090-350*f,y=508+35*sin(3.6*t);
  sprite(c,images.merchantFleet,x,y,694+538*f,.09*cos(t*3));
  sprite(c,images.wave,779-111*sin(2*t),561+31*cos(t*3),1950,.048*sin(3*t));
  c.save();
  c.fillStyle='#e6ffff';
  for(let i=0;i<122;i++){
    const u=(t*1.16+i*.381)%1;
    const px=x-285-u*(96+i*3),py=y+208+u*117-4*u*(1-u)*(45+i*1.6);
    c.globalAlpha=1-u;
    c.beginPath();c.ellipse(px,py,1+i%5,2+i%8,.6,0,2*PI);c.fill();
  }
  c.restore();
}

function passage(c,images,t,sprite,glow){
  if(t<1.62){
    const z=1+.48*(t/1.62)**2;
    shot(c,images.fleetLookout,z,290,340);
    c.save();
    c.strokeStyle='#cbe5ff70';
    c.beginPath();
    for(let i=0;i<140;i++){
      const x=(i*173+2100-420*t)%1800-30,y=(i*79+t*1150)%1000-60;
      c.moveTo(x,y);c.lineTo(x-10,y+32);
    }
    c.stroke();c.restore();
    glow(c,290,330,260,'#ffca68',pulse((t-1.43)/.16));
  }else if(t<3.25){
    shot(c,images.fleetHelm,1+.15*(1-ease((t-1.62)/1.55)),1500,211);
    glow(c,1350,67,350,'#ffcc78',.53*pulse((t-2.25)/.32));
  }else if(t<5.12){
    convoy(c,images,t-3.25,sprite);
  }else{
    shot(c,images.fleetArrival,1+.115*(1-ease((t-5.12)/1.92)),624,300);
    sparkles(c,t,458);
  }
  for(const cut of [1.62,3.25,5.12]){
    if(Math.abs(t-cut)<.32)glow(c,805,390,1700,'#ffefd0',pulse((t-cut)/.093));
  }
}

function monopoly(c,images,t,ev,sprite,glow){
  const icon=images['icon-'+ev.res];
  const total=Object.values(ev.from??{a:2,b:1}).reduce((sum,n)=>sum+n,0);
  if(t<1.5){
    shot(c,images.sea,1.12);
    const z=1+.59*(t/1.5)**3;
    c.save();
    c.translate(173,180);c.scale(z,z);c.translate(-173,-180);
    sprite(c,images.commercialHarbor,837,519,1560);
    c.restore();
    glow(c,173,180,260,'#fcffda',pulse((t-1.42)/.12));
  }else if(t<4.78){
    const dt=t-1.5;
    const [x,y]=sites[ev.res];
    const z=1+.7*(1-ease(dt/1.45));
    shot(c,images.fleetIsland,z,x,y);
    // 望远镜视野展开，随后在本回合选定的产地标记资源。
    const r=150+1470*ease(dt/1.04);
    c.save();
    c.fillStyle='#061629';c.strokeStyle='#ffe49e';c.lineWidth=6;
    c.beginPath();c.rect(0,0,1600,900);c.arc(x,y,r,0,2*PI,true);c.fill('evenodd');
    c.beginPath();c.arc(x,y,r-6,0,2*PI);c.stroke();
    const mark=ease((dt-.16)/.4);
    glow(c,x,y,193,'#ffdf73',mark*.78);
    if(mark)sprite(c,icon,x,y,144*mark);
    // 每份实际收获沿弧线从产地飞回旗舰。
    for(let i=0;i<total;i++){
      const f=clamp((dt-1.03-1.1*i/total)/.91);
      if(f<=0||f>=1)continue;
      const px=x+(806-x)*f+(i%2?1:-1)*sin(f*PI)*114;
      const py=y+(655-y)*f-sin(f*PI)*122;
      glow(c,px,py,84,'#ffed93',.57);
      sprite(c,icon,px,py,102*sin(f*PI)**.36,.21*sin(f*2*PI));
    }
    c.restore();
  }else{
    const dt=t-4.78;
    shot(c,images.resourceMonopoly,1+.42*(1-ease(dt/1.02)),366,745);
    glow(c,366,772,230,'#ff9638',pulse((dt-.18)/.17));
    sparkles(c,t,453);
    haul(c,icon,total,1162,528,ease((dt-.47)/.38),sprite);
  }
}

function haul(c,icon,total,x,y,scale,sprite){
  if(!scale)return;
  c.save();c.translate(x,y);c.scale(scale,scale);
  c.fillStyle='#251309e6';c.strokeStyle='#ffda84';c.lineWidth=4;
  c.beginPath();c.roundRect(-133,-63,266,126,63);c.fill();c.stroke();
  sprite(c,icon,-63,0,104);
  c.fillStyle='#fff3cf';c.textBaseline='middle';c.textAlign='center';c.font='bold 59px Georgia, serif';
  c.fillText('×'+total,49,4,131);c.restore();
}

// 从丝商的摊位到共同签约的港口，火漆印把两份契约和收拢的商品连在一起。
function partnership(c,images,t,ev,sprite,glow){
  const icon=images['icon-'+ev.res];
  const total=Object.values(ev.from??{a:1,b:1,c:1}).reduce((sum,n)=>sum+n,0);
  if(t<1.16){
    const enter=ease(t/1.16);
    shot(c,images.bazaar,1.17-.12*enter);
    const w=1510-140*enter;
    sprite(c,images.tradeMonopoly,926-120*enter,w/3+6,w);
  }else if(t<3.43){
    shot(c,images.tradeMeet,1+.19*ease((t-1.16)/2.6),766,424);
    glow(c,766,424,68,'#ffd065',.52*pulse((t-1.82)/.19));
  }else if(t<5.17){
    const dt=t-3.43;
    shot(c,images.tradePact,1+.52*(1-ease(dt/1.35)),944,530);
    glow(c,944,530,240,'#ffb751',.75*pulse((dt-.21)/.2));
    for(let i=0;i<total;i++){
      const f=clamp((dt-.24-.69*i/total)/.76);
      if(f<=0||f>=1)continue;
      const x=944+(i%2?669:-985)*(1-f);
      const y=530+(i%3-1)*218*(1-f)-196*sin(f*PI);
      glow(c,x,y,127,'#ffda98',.47);
      sprite(c,icon,x,y,139*sin(f*PI)**.42,(1-f)*.6*(i%2?1:-1));
    }
  }else{
    const dt=t-5.17;
    shot(c,images.tradePartners,1+.39*(1-ease(dt/1.21)),812,427);
    glow(c,854,514,145,'#ffd788',.59*pulse((dt-.54)/.19));
    haul(c,icon,total,1258,588,ease((dt-.51)/.35),sprite);
  }
  c.save();
  c.fillStyle='#ffe899';
  for(let i=0;i<53;i++){
    const f=(i*.618+t*(.17+i%4*.03))%1;
    c.globalAlpha=.55*sin(f*PI);
    c.beginPath();c.arc((i*179+92*f)%1600,918-943*f,1+i%4,0,2*PI);c.fill();
  }
  c.restore();
  glow(c,843,472,1420,'#ffdb93',.82*pulse((t-5.17)/.14));
}

export function drawVoyage(c,images,t,key,ev,sprite,glow){
  if(key==='merchantFleet')passage(c,images,t,sprite,glow);
  else if(key==='tradeMonopoly')partnership(c,images,t,ev,sprite,glow);
  else monopoly(c,images,t,ev,sprite,glow);
  c.fillStyle='rgba(4,14,30,'+Math.max(1-ease(t/.32),clamp((t-6.72)/.28))+')';
  c.fillRect(0,0,1600,900);
}
