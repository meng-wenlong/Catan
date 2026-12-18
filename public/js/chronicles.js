import {partnership} from './voyage.js';
import {drawSpy} from './spy.js';
import {durationSeconds} from './cutin-timing.js';

// 秒、分镜、推拉锚点、起止倍率、台词。宪法在两张反打之间反复切换。
const cuts={
  firstCity:[
    [0,0,817,368,1.12,1.01,'「城门再宽些，能并排走两辆车。」'],
    [2.35,1,725,707,1.15,1.02,'「那就用这副大铰链！」'],
    [4,2,406,553,1.02,1.14,'「瞧，第一批橙子进城了！」'],
    [6,3,807,316,1.22,1],
  ],
  inventor:[
    [0,0,1057,475,1.03,1.1,'「咦，怎么又卡住了？」'],
    [2,1,1490,287,1.24,1.3,'「哥，你又忘了上油吧？」'],
    [4,2,642,493,1.02,1.09,'「……还真是。」'],
    [6,3,844,376,1.09,1],
  ],
  wedding:[
    [0,0,834,373,1.01,1.16,'「等我回来，我们就在这儿办婚礼。」'],
    [2.75,1,928,361,1.17,1.03,'「你又要走了？」'],
    [4.8,2,625,464,1.02,1.14,'「嗯。眼下，我得为卡坦而战。」'],
    [7.3,3,1016,497,1.23,1,'「这次，换我等你。」'],
  ],
  metroLoss:[
    [0,0,972,342,1.02,1.24,'卡坦王都 · 海防线崩溃'],
    [1.48,1,818,287,1.23,1.06,'「陛下，抓到将军了！」'],
    [3,2,1050,386,1.02,1.16,'「求您别杀我！」'],
    [4.1,13,1235,283,1.01,1.19,'「都是她！都是将军干的！」'],
    [5.6,3,1114,358,1.22,1.06],
    [6.26,4,542,502,1.17,1.01],
    [8.25,5,782,357,1.04,1.31,'「我守到最后……就换来这句话？」'],
    [10.3,6,549,388,1.03,1.18],
    [11.46,7,1294,304,1.26,1.09],
    [12.5,8,712,393,1.02,1.13,'「这就是你拼命护着的人。」'],
    [14.55,9,856,266,1.4,1.02],
    [15.65,10,658,478,1.1,1.32],
    [16.85,11,596,358,1.03,1.18,'子弹偏离了要害。'],
    [18.6,12,604,332,1.09,1],
  ],
  intrigue:[
    [0,0,782,396,1.02,1.22,'「他守着那条路，寸步不离。」'],
    [2,1,1102,455,1.07,1.23,'「那就让他自己走。」'],
    [4,2,680,521,1.31,1.03,'「一纸调令，足矣。」'],
    [6,3,1146,483,1.21,1],
  ],
  diplomat:[
    [0,0,962,416,1.03,1.19,'「两军对峙，商队困了七天。」'],
    [2,1,864,499,1.19,1.02,'「这封信，两边都签了。」'],
    [4,2,1019,423,1.01,1.16,'「拆掉路障，沿海湾走。」'],
    [6,3,991,432,1.17,1],
  ],
  merchant:[
    [0,0,1069,370,1.03,1.2,'「那年，我在港口支了个小摊。」'],
    [2,1,818,504,1.21,1.02],
    [4,2,884,463,1.28,1.03,'「这一枚，就是我起家的本钱。」'],
    [6,3,833,487,1.12,1],
  ],
  commercialHarbor:[
    [0,0,884,406,1.01,1.09,'「一袋麦子，换几匹布？」'],
    [1.84,1,1150,403,1.12,1.01,'「一匹。老价钱。」'],
    [3.32,2,973,344,1.02,1.18,'「对岸闹饥荒。要三匹，他们也肯给。」'],
    [5.94,3,800,438,1.18,1.01],
    [6.66,4,800,438,1.04,1.16],
    [7.23,5,636,334,1.14,1.01,'「我饿了三天那回，你还记得吗？」'],
    [9.42,6,884,291,1.01,1.12,'「先吃吧。明天再付。」'],
    [11.04,1,914,302,1.39,1.44,'「他们也得有明天。」'],
    [12.55,7,862,346,1.17,1],
  ],
  tradeMonopoly:[
    [0,0,659,393,1.16,1.02,'「全城的丝绸，都在我手里。」'],
    [2,1,911,389,1.02,1.17,'「我包下货源，你拿下航路。」'],
    [4,2,803,589,1.32,1.01,'「成交。」'],
    [6,3,787,350,1.19,1],
  ],
  masterMerchant:[
    [0,0,1071,369,1,1.22,'「当年，你只摆得起一个小摊。」'],
    [2,1,785,384,1.03,1.22,'「今天，您的船得停在我的港口。」'],
    [4,2,836,405,1.23,1.02,'「这两条航线，归你了。」'],
    [6,3,769,353,1.18,1],
  ],

  legion:[
    [0,0,690,348,1.02,1.23],
    [2,1,778,567,1.25,1.03,'「我来应征。」'],
    [4,2,1140,439,1.03,1.2,'「从今天起，你就是我们的一员。」'],
    [6,3,913,255,1.26,1],
  ],
  storm:[
    [0,0,801,485,1.04,1.26],
    [2,1,721,303,1.23,1.03,'「升起信号，全舰集结！」'],
    [4,2,808,454,1.26,1.02],
    [6,3,1255,313,1.04,1.19],
  ],
  triumph:[
    [0,0,805,490,1,1.25],
    [2,1,716,224,1.23,1.04],
    [4,2,975,357,1.02,1.19,'「将军，欢迎回家！」'],
    [6,3,782,371,1.17,1],
  ],
  snooze:[
    [0,0,649,263,1,1.25,'「再睡……五分钟……」'],
    [1.4,1,934,174,1.02,1.3,'「轮到你了！」'],
    [2.35,2,771,493,1.34,1],
    [3.4,3,719,392,1.29,1],
  ],
  printer:[
    [0,0,1035,668,1,1.22],
    [2,1,735,583,1.21,1.02,'「主教要的宣传画，三千份！」'],
    [4,2,395,373,1.02,1.21,'「明天，全城都会看到它。」'],
    [6,3,892,383,1.2,1,'「很好。每座城门都贴一张。」'],
  ],
  constitution:[
    [0,0,800,544,1.1,1,'「宪法，保护的是谁的利益？」'],
    [2.35,1,669,348,1.01,1.19,'「明天，我若印一张反对你们的传单呢？」'],
    [5.15,2,955,246,1.06,1.27,'「你敢印吗？」'],
    [6.37,1,730,346,1.47,1.35,'「我敢印。」'],
    [7.45,1,723,347,1.12,1.27,'「你们敢让我印吗？」'],
    [9.5,2,925,351,1.25,1.03,'「宪法要保护的，正是反对我们的你。」'],
    [11.45,3,792,317,1.18,1],
  ],
};
const {sin,cos,PI}=Math;
const limit=x=>Math.max(0,Math.min(1,x));
const pulse=(x,w)=>Math.exp(-((x/w)**2));

const fallFrames=['fallA','fallB','fallC'].flatMap(prefix=>[0,1,2,3].map(i=>'chronicles/'+prefix+i));
fallFrames.push('medicineFallen', 'chronicles/fallBlame'); // 12 接医学开场，13 主教指认将军
export function chapterFrames(key){
  if(key==='metroLoss')return fallFrames;
  return Array.from(new Set(cuts[key].map(shot=>shot[1])),i=>'chronicles/'+key+i);
}

function seal(c,x,y,label,ink,scale){
  if(!scale)return;
  c.save();c.translate(x,y);c.scale(scale,scale);c.rotate(-.32*(1-scale));
  c.shadowColor='#160d05aa';c.shadowBlur=18;
  c.fillStyle=ink;c.strokeStyle='#ffdf97';c.lineWidth=5;
  c.beginPath();c.arc(0,0,67,0,2*PI);c.fill();c.stroke();
  c.shadowBlur=0;c.lineWidth=1.6;c.beginPath();c.arc(0,0,57,0,2*PI);c.stroke();
  c.fillStyle='#fff1c4';c.textAlign='center';c.textBaseline='middle';c.font='bold 54px Georgia,serif';
  c.fillText(label,0,3,97);c.restore();
}

// 交换数字沿桌上星仪的两颗行星运动。
function orrery(c,dt,ev){
  const a=PI*limit((dt-.36)/1.12);
  const size=.67*limit(Math.min(dt,2-dt)*4);
  for(const s of [-1,1]){
    seal(c,606+s*152*cos(a),384+s*(78*sin(a)+26*cos(a)),s<0?ev.n1??5:ev.n2??9,s<0?'#1b547a':'#9b3733',size);
  }
}

// 金币和面包同位切换，雨纹跨过剪切点，保留同一片水面的错觉。
function harborLight(c,i,t,glow){
  if(i===3||i===4){
    c.save();
    c.lineWidth=2;
    for(const [x,y,phase] of [[172,583,.14],[1340,188,.51],[1435,742,.28],[328,217,.86]]){
      const p=(t*1.18+phase)%1;
      c.strokeStyle='rgba(255,228,181,'+(.57*(1-p))+')';
      c.beginPath();c.ellipse(x,y,119*p,42*p,0,0,2*PI);c.stroke();
    }
    c.restore();
  }
  if(i===6)glow(c,1134,200,318,'#ffdf9e',.32+.17*sin(t*4));
  if(i===0||i===7){
    const x=i===0?887:942;
    c.save();c.fillStyle='#fff6c6';
    for(let j=0;j<46;j++){
      const y=430+(j*71)%290;
      c.globalAlpha=.74*Math.max(0,sin(j*31+5*t))**4;
      c.fillRect(x+(j*41)%106-53+8*sin(t*3+j),y,4+j%17,2);
    }
    c.restore();
  }
}

function sparks(c,x,y,t,glow){
  if(t<0||t>.8)return;
  glow(c,x,y,388,'#ffb23b',Math.exp(-9*t));
  c.save();c.globalAlpha=1-t/.8;c.strokeStyle='#ffd38a';
  for(let j=1;j<=64;j++){
    const vx=cos(j*7)*(275+j*13),vy=-Math.abs(sin(j*17))*(195+j*11);
    const u=x+vx*t,v=y+vy*t+532*t*t;
    c.lineWidth=1+j%3;c.beginPath();c.moveTo(u,v);c.lineTo(u-vx*.024,v-(vy+1064*t)*.024);c.stroke();
  }
  c.restore();
}

function drift(c,key,t){
  const paper=key==='printer'||key==='constitution';
  for(let j=0;j<(paper?10:54);j++){
    const z=1+j%5,phase=t*2+j;
    const x=(j*371+t*62*z+53*sin(phase))%1980-165;
    const y=(j*173+t*(38+z*43))%1190-148;
    c.save();c.translate(x,y);c.rotate(phase*.83);c.scale(z,z*cos(phase));
    if(paper){
      c.fillStyle='#ffedcc';c.fillRect(-9,-12,18,24);
      c.fillStyle=key==='printer'?'#b92822':'#584238';
      for(let i=0;i<6;i++)c.fillRect(-7,-9+3*i,14,.7);
    }else{
      c.fillStyle=key==='legion'?'#ffc846':['#ffd5d5','#da2945','#fff5dd'][j%3];
      c.beginPath();c.moveTo(-3,0);c.quadraticCurveTo(0,-3,4,0);c.quadraticCurveTo(0,3,-3,0);c.fill();
    }
    c.restore();
  }
}

function squall(c,t,i,glow){
  c.save();c.strokeStyle='#cedbff69';c.lineWidth=1.5;c.beginPath();
  for(let j=0;j<330;j++){
    const z=1+j%3;
    const x=(j*513+4200-t*166*z)%1740-40,y=(j*157+t*825*z)%1060-75;
    c.moveTo(x,y);c.lineTo(x-7*z,y+35*z);
  }
  c.stroke();
  const bolt=pulse(t-.39,.076)+pulse(t-6.24,.1);
  c.fillStyle='rgba(193,204,255,'+bolt*.47+')';c.fillRect(0,0,1600,900);
  if(i===1)glow(c,311,59,580,'#ff5635',.34+.6*pulse(t-2,.21));
  if(i===2){
    for(let j=0;j<5;j++){
      const x=[145,414,800,1060,1364][j],y=[235,196,255,191,231][j];
      glow(c,x,y,151,'#ff3013',.47+.29*sin(j+t*8));
    }
  }
  c.restore();
}

function wakeUp(c,i,t,glow){
  if(i===0){
    for(let j=0;j<3;j++){
      const p=(t*.84+j/3)%1;
      c.save();c.translate(793+p*191,230-p*189);c.rotate(.2*sin(t*4+j));c.globalAlpha=sin(p*PI);
      c.font='bold '+(39+47*p)+'px sans-serif';c.lineWidth=7;
      c.strokeStyle='#412a20';c.strokeText('Z',0,0);c.fillStyle='white';c.fillText('Z',0,0);c.restore();
    }
  }
  if(i===2){
    glow(c,763,501,544,'#ffe66e',.7*Math.exp(-t*7));
    c.save();c.translate(763,501);
    for(let j=0;j<56;j++){
      const radius=271+((j*81+t*1020)%666);
      c.rotate(2.4);c.fillStyle=j%2?'#fffff4dd':'#ffb600cd';
      c.beginPath();c.moveTo(radius,0);c.lineTo(radius+195,6);c.lineTo(radius+195,-6);c.fill();
    }
    c.restore();
  }
}

// 用短暂的整版排字中断对话，提取发问与反问中的关键词。
function intertitle(c,t){
  for(const [at,word,bg,ink] of [[2.35,'利益','#141011','#ffefe0'],[5.15,'许可','#a30910','#fff3d9'],[7.45,'权利','#efe4cf','#1c1313'],[9.5,'限制谁','#180e12','#fd4340']]){
    if(t<at-.25||t>=at)continue;
    c.save();c.fillStyle=bg;c.fillRect(0,0,1600,900);
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.font='bold 208px Glow, serif';
    c.fillText(word,800,437);c.fillRect(573,589,454,4);c.restore();
  }
}

// 原画坐标内的光点与镜头一起移动，整幅转场与战果提示固定在屏幕上。
function glint(c,x,y,r,a,glow){
  glow(c,x,y,r,'#ffbd51',a*.78);
  c.save();c.translate(x,y);c.scale(r*a*.7,r*a*.42);
  c.fillStyle='#fffbe1';c.beginPath();c.moveTo(0,-1);
  for(let j=0;j<4;j++){c.quadraticCurveTo(.025,-.025,1,0);c.rotate(PI/2)}
  c.fill();c.restore();
}
function arcLight(c,key,i,dt,glow){
  if(key==='intrigue'){
    if(i===0)for(const [x,y] of [[214,39],[431,30],[494,143]])glow(c,x,y,139,'#ff9739',.32+.11*sin(dt*19+x));
    if(i===1)glint(c,778,228,66,pulse(dt-1,.15),glow);
    if(i===2)glint(c,352,394,185,pulse(dt-.24,.19),glow);
    if(i===3)for(const x of [870,1474])glow(c,x,504,138,'#ff9835',.31+.11*sin(dt*21+x));
  }
  if(key==='diplomat'){
    if(i===1)glint(c,854,517,140,pulse(dt-.9,.23),glow);
    if(i===2){
      const stops=[[594,480],[659,409],[747,372],[868,390],[944,399],[1085,381],[1227,447],[1209,521],[1379,584],[1324,692]];
      const step=limit((dt-.1)/1.49)*(stops.length-1);
      const j=Math.min(stops.length-2,Math.floor(step));
      const [x,y]=stops[j],[u,v]=stops[j+1];
      glow(c,x+(u-x)*(step-j),y+(v-y)*(step-j),89,'#ffca50',.82);
    }
  }
  if(key==='merchant'&&i===2){
    glint(c,934,332,157,pulse(dt-.22,.2),glow);
    for(let j=0;j<29;j++){
      const p=limit((dt-j%4*.09)/.82);
      glow(c,764+sin(j*3.8)*408*p,591+117*p-sin(PI*p)*(72+j%7*28),13,'#ffd776',sin(PI*p));
    }
  }
  if(key==='tradeMonopoly'&&i===2)glint(c,899,596,209,pulse(dt-.12,.17),glow);
  if(key==='masterMerchant'&&i===2){
    for(const [x,y,at] of [[721,653,.21],[1133,516,.58]])glint(c,x,y,132,pulse(dt-at,.17),glow);
  }
}

function chessCut(c,t){
  if(Math.abs(t-4)>.32)return;
  c.save();
  for(let y=0;y<9;y++)for(let x=0;x<16;x++){
    const k=limit((.168-Math.abs(t-4-(x-y-3)*.009))/.056);
    c.fillStyle=(x+y)%2?'#150b25':'#422346';
    c.fillRect(x*100,y*100,101,101*k);
  }
  c.restore();
}

export function drawChapter(c,images,key,t,glow,dialogue,ev,sprite){
  if(key==='spy'){
    drawSpy(c,images,t,glow);
    const line=t<1.5?'「密令，藏在圣典里。」':t<3?'「请主教大人过目。」':t<4.5?'「一枚白骑士？」':'「主教大人，承让了。」';
    if(dialogue.textContent!==line)dialogue.textContent=line;
    dialogue.style.opacity=limit(Math.min(t,5.8-t,Math.abs(t-3)-.12,Math.abs(t-4.5)-.11)/.14);
    return;
  }
  const shots=cuts[key],end=durationSeconds(key);
  const n=shots.findLastIndex(([start])=>start<=t);
  const [start,i,x,y,a,b,line='']=shots[n];
  const dt=t-start,d=(shots[n+1]?.[0]??end)-start;
  const p=limit(dt/d),zoom=a+(b-a)*(.45*p+.55*(1-(1-p)**3));
  const impact=key==='metroLoss'&&[3,7,10].includes(i);
  const kick=impact ? .54*Math.exp(-dt*8):key==='snooze'&&i===2?Math.exp(-dt*7):0;
  const surge=key==='storm'?7*sin(t*4):0;
  c.save();
  c.translate(x*(1-zoom)+kick*43*cos(t*86),y*(1-zoom)+kick*23*sin(t*113)+surge);
  c.scale(zoom,zoom);
  const frame=key==='metroLoss'?fallFrames[i]:'chronicles/'+key+i;
  c.drawImage(images[frame],0,0,1600,900);
  if(key==='commercialHarbor')harborLight(c,i,t,glow);
  if(key==='firstCity'){
    if(i===1)sparks(c,724,690,dt,glow);
    if(i===3){
      for(const [j,x] of [552,652,795,933,1094,1220,1350,1480].entries()){
        glow(c,x,509-j*28,105,'#ffbb4e',.34*limit(dt*3-j*.42));
      }
    }
  }
  if(key==='inventor'&&i===2){
    glint(c,840,600,51,pulse(dt-.32,.12),glow);
    orrery(c,dt,ev);
  }
  if(key==='wedding'){
    if(i===0)glint(c,853,361,97,pulse(dt-1.69,.18),glow);
    if(i===1)glint(c,840,534,115,pulse(dt-.47,.25),glow);
    if(i===2)glint(c,549,540,78,pulse(dt-1.26,.18),glow);
  }
  if(key==='metroLoss'){
    if(i===3||i===7){
      glow(c,i===3?1114:1304,i===3?314:279,960,'#ffdda4',Math.exp(-dt*8));
      if(i===7)sparks(c,1304,279,dt,glow);
    }
    if(i===11||i===12){
      c.fillStyle='rgba(4,7,16,'+pulse(t-18.6,.19)+')';c.fillRect(0,0,1600,900);
    }
  }
  arcLight(c,key,i,dt,glow);
  if(key==='snooze')wakeUp(c,i,dt,glow);
  if(key==='storm')squall(c,t,i,glow);
  if(key==='legion'&&i===2)glow(c,1192,466,124,'#ffe592',pulse(dt-1.21,.2));
  if(key==='triumph'&&i===2)glow(c,974,339,135,'#ffe9b5',.54*pulse(dt-1,.45));
  c.restore();
  if(key==='triumph'||key==='legion'&&i===3||key==='constitution'&&(i===0||i===3)||key==='printer'&&i===2)drift(c,key,t);
  if(key==='intrigue')chessCut(c,t);
  if(key==='tradeMonopoly')partnership(c,images,t,ev,sprite,glow);
  if(key==='merchant'&&i===2){
    c.save();c.globalAlpha=limit(Math.min(dt,2-dt)*4);
    c.font='bold 76px Georgia,serif';c.fillStyle='#ffebb4';c.shadowBlur=14;c.shadowColor='#241303';
    c.fillText('2:1',1113,432);c.restore();
  }
  if(key==='constitution')intertitle(c,t);
  if(dialogue.textContent!==line)dialogue.textContent=line;
  let lineEnd=d;
  if(key==='constitution')lineEnd-=.25;
  if(key==='printer'&&i===3)lineEnd=1.84;
  if(key==='wedding')lineEnd=Math.min(d,end-start-2);
  dialogue.style.opacity=line?limit(Math.min(dt,lineEnd-dt)/.12):0;
  const fade=limit((t-end+.33)/.33);
  if(fade){c.fillStyle='rgba(5,8,16,'+fade+')';c.fillRect(0,0,1600,900)}
}
