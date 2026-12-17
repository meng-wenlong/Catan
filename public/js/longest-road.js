import {durationSeconds} from './cutin-timing.js';
// 林间伏击。时间点与 ambush.mp3 中的枯枝、火枪、马蹄和号角对齐。
// 起始秒、底图、镜头锚点、起止倍率、台词
const ambush=[
  [0,'path0',800,330,1.18,1,'「沿着这条路，就能到海边了！」'],
  [2,'path1',830,375,1,1.16,'「嘘……有人。」'],
  [3.4,'path2',716,416,1.03,1.25,'「你说这条路上没有巡兵？」'],
  [5.2,'path3',530,657,1.03,1.26],
  [5.85,'shot0',773,347,1,1.32],
  [6.6,'shot1',650,416,1.19,1.04],
  [7.05,'shot2',852,391,1.3,1.02],
  [8,'shot3',937,360,1.02,1.21,'「别睡！看着我！」'],
  [10,'relief0',692,455,1,1.48],
  [12,'relief1',895,351,1.23,1.02,'「快！救人！」'],
  [14,'relief2',852,490,1.18,1.03,'「是她的骑兵，撤！」'],
  [15.5,'relief3',865,443,1.18,1],
];
const bridge=[
  [0,'bridge0',1160,354,1.21,1,'「援军来了，拆桥！」'],
  [2,'bridge1',920,643,1.04,1.18],
  [3.5,'bridge2',1161,588,1.05,1.32],
  [4.5,'bridge3',935,504,1.36,1],
];
const frames=shots=>shots.map(([,name])=>'longest-road/'+name);
export const roadFrames={longestRoad:frames(ambush),roadLost:frames(bridge)};
const {sin,cos,PI}=Math;
const clamp=x=>Math.max(0,Math.min(1,x));
const pulse=(x,w)=>Math.exp(-((x/w)**2));

function leaves(c,t,wind){
  for(let i=1;i<=20;i++){
    const z=i%5+1;
    const x=(i*863+t*wind*z)%1940-170,y=(i*337+65*z*t+45*sin(i+t*4))%1150-150;
    c.save();c.translate(x,y);c.rotate(i+t*3);c.scale(z,z*cos(i+3*t));
    c.fillStyle=i%2?'#56631e':'#baad3a';
    c.beginPath();c.moveTo(-6,0);c.quadraticCurveTo(0,-5,6,0);
    c.quadraticCurveTo(0,4,-6,0);c.fill();c.restore();
  }
}

function scatter(c,x,y,t,color){
  c.save();c.fillStyle=color;
  for(let j=0;j<38;j++){
    const a=j*2.4,v=135+j*17;
    c.save();c.translate(x+cos(a)*t*v,y+sin(a)*t*v+534*t*t);
    c.rotate(a+t*6);c.globalAlpha=clamp(1-t*1.6);
    c.fillRect(-8,-1,10+j%15,2+j%3);c.restore();
  }
  c.restore();
}

function drawBridge(c,i,t,glow){
  if(i===1){
    for(const hit of [0,.49,.95]){
      if(t>=hit)scatter(c,970,702,t-hit,'#edaa59');
    }
  }
  if(i===2){
    glow(c,1171,565,300,'#ffc45e',.95*Math.exp(-t*6));
    scatter(c,1171,565,t,'#ffda8e');
  }
  if(i===3){
    // 断木相继翻落进峡谷。
    for(let j=0;j<16;j++){
      const dt=t-j*.052;
      if(dt<0||dt>1.22)continue;
      c.save();c.translate(851+sin(j*7)*88+dt*55*cos(j),468+dt*(60+j*4)+440*dt*dt);
      c.rotate(j+dt*(j%2?5:-4));c.scale(1-dt*.66,cos(j+dt*3));
      c.fillStyle='#502822';c.fillRect(-27,-6,54,12);
      c.fillStyle='#e4a461';c.fillRect(-27,-6,54,5);c.restore();
    }
  }
}

export function drawLongestRoad(c,images,key,t,glow,dialogue){
  const broken=key==='roadLost',shots=broken?bridge:ambush;
  const end=durationSeconds(key);
  const i=shots.findLastIndex(([start])=>t>=start);
  const [start,,x,y,from,to,line='']=shots[i];
  const elapsed=t-start,duration=(shots[i+1]?.[0]??end)-start,p=clamp(elapsed/duration);
  const hit=broken ? [0,.45,1,.7][i] : [0,0,0,.35,0,1,1][i]||0;
  const shock=hit*Math.exp(-elapsed*8);
  const zoom=from+(to-from)*(.55*p+.45*(1-(1-p)**3))+.066*shock;
  const gallop=i===9?7*sin(elapsed*17):0;
  c.save();
  c.translate(x*(1-zoom)+30*shock*cos(79*t),y*(1-zoom)+20*shock*sin(93*t)+gallop);
  c.scale(zoom,zoom);
  c.save();
  // 反打到医生一侧时保持伤口在炼金术士的左肩。
  if(i===11){c.translate(1600,0);c.scale(-1,1)}
  c.drawImage(images[roadFrames[key][i]],0,0,1600,900);
  c.restore();
  if(broken)drawBridge(c,i,elapsed,glow);
  else if(i===3)scatter(c,527,676,elapsed,'#ffdb91');
  if(i===4)glow(c,774,349,76,'#ff9a27',.56*pulse(elapsed-.35,.13));
  if(i===5){
    glow(c,304,409,830,'#ffb449',1.6*Math.exp(-elapsed*7));
    scatter(c,307,410,elapsed,'#ffe8ac');
  }
  if(i===6)scatter(c,902,508,elapsed,'#d6ff97');
  if(i===7){
    c.fillStyle='rgba(66,0,10,'+(.19*(pulse(elapsed,.2)+pulse(elapsed-.91,.17)))+')';
    c.fillRect(0,0,1600,900);
  }
  if(i===8){
    for(let j=0;j<23;j++){
      const u=(j*.23+elapsed*.56)%1;
      glow(c,422+j*27-u*45,481-u*101,65+u*73,'#ffc68b',.16*sin(PI*u));
    }
  }
  if(i===11){
    glow(c,635,601,347,'#6effbe',.26+.15*sin(elapsed*6));
    for(let j=0;j<54;j++){
      const u=(j*.619+elapsed*.56)%1;
      glow(c,625+sin(j*13+u*4)*(99+u*169),632-u*345,3+j%11,'#aaffbf',sin(PI*u));
    }
  }
  c.restore();
  if(broken?i===0:i<=2||i===9||i===10)leaves(c,t,i<3?51:211);
  const flash=broken?0:pulse(t-6.62,.067);
  if(flash>.001){c.fillStyle='rgba(255,239,198,'+flash*.87+')';c.fillRect(0,0,1600,900)}
  const shade=Math.max(1-clamp(t/.36),broken?0:.87*pulse(t-10,.21),clamp((t-end+.55)/.55));
  if(shade>0){c.fillStyle='rgba(4,9,18,'+shade+')';c.fillRect(0,0,1600,900)}
  if(dialogue.textContent!==line)dialogue.textContent=line;
  dialogue.style.opacity=line?clamp(Math.min(elapsed,duration-elapsed)/.15):0;
}
