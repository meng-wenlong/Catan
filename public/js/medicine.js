// 城破后的救援。以原画中的伤员、药瓶和金狮徽记为焦点，单独绘制治愈光与飞叶。
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=(t,d)=>Math.exp(-((t/d)**2));
const {sin,cos,PI}=Math;

function leaves(c,t){
  c.save();
  c.globalCompositeOperation='lighter';
  for(let i=0;i<44;i++){
    const age=(t-.038*i)/1.34;
    if(age<=0 || age>=1)continue;
    const a=i*2.4+age*5.5;
    const r=40+age*(190+i%7*31);
    const x=806+r*cos(a),y=650-age*518+sin(a)*r*.29;
    const size=6+i%6*3;
    c.save();
    c.translate(x,y);c.rotate(a-.9);
    c.scale(size,size*(.15+.85*Math.abs(sin(i+age*6))));
    c.globalAlpha=.85*sin(age*PI);
    c.fillStyle=i%3?'#77ffb5':'#fff3a9';
    c.beginPath();c.moveTo(-1,0);
    c.quadraticCurveTo(0,-.97,1,0);c.quadraticCurveTo(0,.89,-1,0);c.fill();
    c.restore();
  }
  c.restore();
}

export function drawMedicine(c,images,t,glow){
  const shot=(img,z,x,y)=>c.drawImage(img,x*(1-z),y*(1-z),1600*z,900*z);
  if(t<1.65){
    shot(images.medicineFallen,1+.25*ease(t/2),604,332);
    const beat=pulse(t-.25,.13)+pulse(t-1.39,.12);
    const shade=c.createRadialGradient(630,330,110,630,330,1000);
    shade.addColorStop(0,'#09092700');shade.addColorStop(1,'#040511ee');
    c.globalAlpha=.88-.45*beat;c.fillStyle=shade;c.fillRect(0,0,1600,900);c.globalAlpha=1;
  }else if(t<3.18){
    shot(images.medicineVial,1+.13*ease((t-1.65)/1.95),1310,520);
    glow(c,1310,520,290,'#70ffb1',.18+.5*pulse(t-2.97,.26));
  }else if(t<5.22){
    const dt=t-3.18;
    shot(images.medicineHeal,1+.44*(1-ease(dt/1.61)),806,650);
    leaves(c,dt);
    glow(c,806,650,310,'#68ffb2',.26+.32*sin(dt*5)**2);
    const wave=(dt/.85)%1;
    c.save();c.translate(806,650);c.scale(1,.39);
    c.globalAlpha=(1-wave)**2;c.lineWidth=5;c.strokeStyle='#caffdb';
    c.beginPath();c.arc(0,0,85+wave*508,0,2*PI);c.stroke();c.restore();
  }else{
    shot(images.medicine,1+.17*(1-ease((t-5.22)/1.92)),678,297);
    glow(c,639,194,303,'#ffbf76',.14+.16*sin(3*t)**2);
  }
  // 药液亮起后由绿转金，逆光接到将军睁眼。
  glow(c,805,530,1540,'#adffdb',.75*pulse(t-3.18,.14));
  glow(c,682,394,1740,'#ffe6ad',pulse(t-5.22,.23));
  c.save();
  for(let i=0;i<72;i++){
    const f=(i*.38197+t*(.12+i%5*.035))%1;
    c.globalAlpha=.66*sin(f*PI);
    c.fillStyle=t<3.18?'#ff9552':t<5.22?'#b5ffda':'#fff6ba';
    c.beginPath();c.arc((i*197+65*sin(i+t*2)+80)%1600,930-980*f,1+i%4,0,2*PI);c.fill();
  }
  c.restore();
  c.fillStyle='rgba(6,6,19,'+Math.max(1-ease(t/.42),clamp((t-6.72)/.28))+')';
  c.fillRect(0,0,1600,900);
}
