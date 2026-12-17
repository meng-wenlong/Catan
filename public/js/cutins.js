import {drawChapter} from './chronicles.js';
import {drawLongestRoad,roadFrames} from './longest-road.js';
import {drawCrane} from './crane.js';
import {drawMetropolis} from './metropolis.js';
import {drawIrrigation} from './irrigation.js';
import {drawRoadStory} from './road-story.js';
import {drawSmith} from './smith.js';
import {drawMining} from './mining.js';
import {drawMedicine} from './medicine.js';
import {drawVoyage} from './voyage.js';
import {stories,isStory,isMetro,isRoadFilm,isChapter,durationSeconds,impactTime} from './cutin-timing.js';
import {drawBetrayal,drawSiege} from './siege.js';
const W = 1600, H = 900, TAU = Math.PI*2;
const {sin,cos,pow} = Math;
const clamp = x => Math.max(0,Math.min(1,x));
const ease = x => 1-pow(1-clamp(x),4);
const smooth = x => clamp(x)**2*(3-2*clamp(x));
const pulse = (t,mid,d) => Math.exp(-(((t-mid)/d)**2));
export const scenes = [
  ['alchemist','observatory','科学','#7affd9','炼金术士'],
  ['spy','spyLetter','政治','#dfadff','间谍'],
  ['merchantFleet','sea','贸易','#ffd485','商船队'],
  ['medicine','medicineFallen','科学','#91ffd8','医学'],
  ['wedding','chapel','政治','#ffc8dc','婚礼'],
  ['intrigue','chronicles/intrigue0','政治','#dfadff','阴谋'],
  ['masterMerchant','chronicles/masterMerchant0','贸易','#ffde83','商业大亨'],
  ['engineer', 'fortress', '科学', '#95f7eb','工程师'],
  ['inventor', 'observatory', '科学', '#ffc86e','发明家'],
  ['smith', 'forge', '科学', '#ff9e4c','铁匠'],
  ['mining', 'cavern', '科学', '#94dcff','采矿'],
  ['printer', 'chronicles/printer0', '科学', '#ffdf86','印刷机'],
  ['roadBuilding', 'valley', '科学', '#ffe396','修路'],
  ['warlord', 'fortress', '政治', '#ffbd67','军阀'],
  ['deserter', 'fortress', '政治', '#94caff','逃兵'],
  ['bishop', 'library', '政治', '#fddf84','主教'],
  ['diplomat','chronicles/diplomat0', '政治', '#a3d9ff','外交官'],
  ['saboteur', 'siegeCity', '政治', '#ff745c','破坏者'],
  ['merchant','chronicles/merchant0', '贸易', '#ffd986','商人'],
  ['commercialHarbor', 'harbor', '贸易', '#6fffee','商业港'],
  ['resourceMonopoly', 'sea', '贸易', '#ffcc7e','资源垄断'],
  ['tradeMonopoly','chronicles/tradeMonopoly0', '贸易', '#f2acff','商品垄断'],
  ['constitution', 'chronicles/constitution0', '政治', '#ffda83','宪法'],
  ['crane', 'craneOperator', '科学', '#ffdf86','起重机'],
  ['irrigation', 'canalCommand', '科学', '#96eeff','灌溉'],
  ['legion','chronicles/legion0','首次激活骑士','#ffcb73','赤焰军团'],
  ['storm','chronicles/storm0','海盗来袭','#ff896c','黑云压城'],
  ['triumph','chronicles/triumph0','卡坦守护者','#ffe7b1','英雄凯旋'],
  ['snooze','chronicles/snooze0','轮到你了','#ffda73','快掷骰子！'],
  ['roadLost',roadFrames.roadLost[0],'最长道路','#ffb478','断援'],
  ['longestRoad',roadFrames.longestRoad[0],'林间伏击','#ffdf9b','最长道路'],
  ['metro-science','metro-science0','科学','#91ffdf','科学大都会'],
  ['metro-trade','metro-trade0','贸易','#ffdc8c','贸易大都会'],
  ['metro-politics','metro-politics0','政治','#f1ccff','政治大都会'],
  ['pillage','siegeCity','海盗来袭','#ffaf66','城市陷落'],
];
const stage=document.createElement('div');
stage.className='pa-frame';
function layer() {
  const c = document.createElement('canvas');
  c.width=W; c.height=H; stage.append(c);
  return c;
}
const bg=layer().getContext('2d'), actor=layer(), fx=layer().getContext('2d');
// 同一页面只有一个串行舞台。只解码当前牌面需要的图层。
const images={};
const pending=new Map();
let eventData={};
const resources=['wood','wheat','ore','sheep','brick'];
const commodities=['paper','coin','cloth'];
const props={
  crane:['craneLoad'],
  medicine:['medicineVial','medicineHeal'],
  merchantFleet:['fleetLookout','fleetHelm','fleetArrival','wave'],
  roadBuilding:['roadPaving','roadGlimmer','roadEncounter'],
  resourceMonopoly:['commercialHarbor','fleetIsland'],
  saboteur:['siegeGate','warlord','deserter','betrayal'],
  bishop:['robber'], engineer:['piece-city-wall'], smith:['smithHandover','smithOath','piece-knight2-white','piece-knight3-white'],
  warlord:['piece-knight1-white'], deserter:['piece-knight1-white'],
  mining:['mineCommand','mineStrike','icon-ore'], irrigation:['canalBeam','canalGate','canalFields','icon-wheat'], commercialHarbor:['icon-wood','icon-cloth'],
};
function source(name){
  if(name.startsWith('longest-road/')||name.startsWith('chronicles/'))return '/assets/'+name+'.webp';
  if(isMetro(name))return '/assets/metropolis/'+name.slice(6)+'.webp';
  const dir=/^(?:icon-|piece-|robber$)/.test(name)?'opt':'cutins';
  const version={
    canalCommand:'?v=hd1',canalBeam:'?v=hd1',canalGate:'?v=hd1',canalFields:'?v=hd1',
    spyLetter:'?v=hd2',spyBow:'?v=hd2',spyKnight:'?v=hd2',spy:'?v=hd2',
    resourceMonopoly:'?v=voyage1',saboteur:'?v=betrayal1',wedding:'?v=5',alchemist:'?v=atelier2',
    mining:'?v=expedition1',warlord:'?v=2',medicine:'?v=healing1',inventor:'?v=2',
  };
  return '/assets/'+dir+'/'+name+'.webp'+(version[name]||'');
}

async function load(name) {
  const img = new Image();
  img.src=source(name);
  await img.decode();
  return img;
}

// 炼金术士使用独立网格。
async function makeRig() {
  const gl=actor.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl) return null;
  const T=await import('/vendor/three/build/three.module.js');
  const renderer=new T.WebGLRenderer({canvas:actor,context:gl,alpha:true});
  const camera=new T.OrthographicCamera(0,W,H,0,0.1,20);
  camera.position.z=5;
  const scene=new T.Scene(), geo=new T.PlaneGeometry(1,1,76,54);
  const pos=geo.attributes.position, base=pos.array.slice();
  const mats=[];
  function material(id){
    if(mats[id])return mats[id];
    const name=scenes[id][0];
    const tex=new T.Texture(images[name]);
    tex.colorSpace=T.SRGBColorSpace; tex.needsUpdate=true;
    return mats[id]=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false});
  }
  const mesh=new T.Mesh(geo);
  mesh.frustumCulled=false; scene.add(mesh);
  return (id,t,x,y,w,angle)=>{
    mesh.material=material(id);
    mesh.position.set(x,H-y,0); mesh.scale.set(w,w*2/3,1); mesh.rotation.z=-angle;
    for(let i=0;i<pos.count;i++) {
      const u=base[3*i]+.5,v=.5-base[3*i+1];
      // 只摆动炼金术士的辫梢，保持手臂与躯干的原画比例。
      const tip=smooth((v-.79)/.21)*(1-smooth((u-.075)/.067));
      pos.setXYZ(i,u-.5+.012*tip*sin(4*t-5*v),.5-v,0);
    }
    pos.needsUpdate=true; renderer.render(scene,camera);
  };
}
function sprite(ctx,img,x,y,w,angle=0) {
  ctx.save(); ctx.translate(x,y); ctx.rotate(angle);
  const h=w*img.height/img.width;
  ctx.drawImage(img,-w/2,-h/2,w,h); ctx.restore();
}
function glow(ctx,x,y,r,color,strength=1){
  ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=clamp(strength);
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color); g.addColorStop(1,color+'00');
  ctx.fillStyle=g; ctx.fillRect(x-r,y-r,2*r,2*r); ctx.restore();
}
function orbit(ctx,x,y,r,t,color) {
  ctx.save();ctx.translate(x,y);ctx.scale(1,.57);ctx.rotate(t);
  ctx.strokeStyle=color;ctx.shadowColor=color;ctx.shadowBlur=9;
  for(const size of [r,r*.93,r*.7]){
    ctx.beginPath();ctx.arc(0,0,size,0,TAU);ctx.lineWidth=2;ctx.stroke();
  }
  for(let i=0;i<72;i++){
    ctx.rotate(TAU/72);ctx.fillStyle=color;
    ctx.fillRect(-1,r*.93,2,i%6?6:19);
    if(!(i%12)){ctx.beginPath();ctx.moveTo(0,r*.9);ctx.lineTo(r*.62,-r*.38);ctx.stroke()}
  }
  ctx.restore();
}
// 用旋转后的三条正交轴投影骰面，停稳后保留红、白两颗骰子的点数。
function die(x,y,size,spin,red) {
  const a=.42+spin,b=-.45+spin*.56;
  const axes=[[cos(a),sin(a)*sin(b),-sin(a)*cos(b)],[0,cos(b),sin(b)],[sin(a),-cos(a)*sin(b),cos(a)*cos(b)]];
  fx.save();fx.translate(x,y);fx.rotate((red?.26:-.24)+spin*.26);fx.scale(size,size);
  axes.forEach(([x,y,z],i)=>{
    const s=Math.sign(z);
    if(Math.abs(z)<.001)return;
    const [ax,ay]=axes[(i+1)%3],[bx,by]=axes[(i+2)%3];
    fx.save();fx.transform(ax,ay,bx,by,x*s/2,y*s/2);
    fx.fillStyle=red?'#e23429':'#fff2ce';
    fx.strokeStyle=red?'#ffac62':'#ffe3a0';fx.lineWidth=.036;
    fx.beginPath();fx.roundRect(-.5,-.5,1,1,.075);fx.fill();fx.stroke();
    fx.fillStyle='rgba(18,8,16,'+(.57*(1-Math.abs(z)))+')';fx.fill();
    const front=(red?eventData.d1:eventData.d2)??(red?5:4);
    const sides=[1,2,3].filter(n=>n!==front && n!==7-front);
    const n=i===2?front:sides[i],count=s>0?n:7-n;
    fx.fillStyle=red?'#fff1bc':'#28202c';
    function dot(x,y){fx.beginPath();fx.arc(x,y,.087,0,TAU);fx.fill()}
    if(count%2)dot(0,0);
    if(count>=2){dot(-.255,-.255);dot(.255,.255)}
    if(count>=4){dot(-.255,.255);dot(.255,-.255)}
    if(count===6){dot(0,-.255);dot(0,.255)}
    fx.restore();
  });
  fx.restore();
}
function card(x,y,w,angle,turn) {
  fx.save();fx.translate(x,y);fx.rotate(angle);fx.scale(w/120*Math.max(.035,Math.abs(cos(turn))),w/120);
  fx.shadowColor='#6dcdff';fx.shadowBlur=18;
  const g=fx.createLinearGradient(-60,-80,60,80);g.addColorStop(0,'#4370a6');g.addColorStop(.55,'#101935');g.addColorStop(1,'#203f64');
  fx.fillStyle=g;fx.strokeStyle='#ffdf9d';fx.lineWidth=4;
  fx.beginPath();fx.roundRect(-60,-85,120,170,7);fx.fill();fx.stroke();fx.shadowBlur=0;
  fx.lineWidth=1.5;fx.strokeRect(-51,-76,102,152);
  for(let i=0;i<8;i++){fx.rotate(TAU/8);fx.beginPath();fx.moveTo(0,-42);fx.lineTo(10,0);fx.lineTo(0,42);fx.lineTo(-10,0);fx.closePath();fx.stroke()}
  fx.restore();
}
function particles(id,t,burst,color) {
  fx.save();fx.globalCompositeOperation='lighter';
  for(let i=1;i<=125;i++){
    const f=(i*.61803)%1, a=i*2.4, z=(i*.137)%1;
    const r=(90+f*1050)*(.4+.55*burst+.1*t);
    const x=(id===0?1180:740)+cos(a)*r;
    const y=(id===0?275:760)+sin(a)*r*.63-t*38*z;
    fx.save();fx.translate(x,y);fx.rotate(a+t*.24);
    fx.fillStyle=i%4?color:'#ffdb86';fx.globalAlpha=.2+.55*pow(sin(3*t+i),2);
    const size=1+z*3;
    fx.beginPath();fx.ellipse(0,0,size*(1+8*burst*(1-burst)),size*.58,0,0,TAU);fx.fill();
    fx.restore();
  }
  fx.restore();
}
// 镜头、速度线和标题都从播放时间计算，暂停或拖动仍能重现同一帧。
const title=document.createElement('div');
title.className='pa-caption';
const track=document.createElement('small');
const dialogue=document.createElement('div');
dialogue.className='pa-dialogue';

stage.append(title,dialogue);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const portraitScreen=matchMedia('(orientation: portrait)');
export const IMPACT_TIME=impactTime();
function cameraBeat(t,color,[focusX,focusY]=[W/2,H*.45]){
  const dt=t-IMPACT_TIME;
  const motion=!reduced.matches;
  const slam=motion && dt>=0 ? Math.exp(-dt*11) : 0;
  const rush=motion ? smooth((t-.56)/.44)*(1-smooth((t-1)/.42)) : 0;
  const intro=motion ? 1-ease(t/.78) : 0;
  const closeUp=portraitScreen.matches && motion ? .42*(1-smooth((t-.76)/.72)) : 0;
  const zoom=1+.32*intro+.115*rush+.066*slam+closeUp;
  stage.style.setProperty('--camera','translate('+sin(102*dt)*slam*1.23+'vw,'+cos(79*dt)*slam*1.5+'vh) scale('+zoom+')');
  stage.style.setProperty('--depth',1+.19*intro+.055*rush+.025*slam);
  const reveal=motion?ease((dt-.035)/.31):1;
  title.style.opacity=reveal*(1-smooth((t-3.81)/.33));
  title.style.transform='translateY('+(1-reveal)*20+'px) scale('+(1+.56*(1-reveal)+.04*slam)+')';
  if(!motion || dt<-.48 || dt>.62)return;

  // 速度线从画面外缘向内聚拢，在落点翻转向外散开，中心给人物留白。
  const expand=ease(dt/.63);
  const strength=smooth((dt+.48)/.39)*(1-smooth(dt/.53));
  fx.save();
  fx.globalCompositeOperation='lighter';
  fx.translate(focusX,focusY);
  fx.scale(1.55,1);
  for(let i=0;i<94;i++){
    const seed=i*.618034%1;
    const r=260+seed*255+(1-strength)*230+expand*147;
    fx.rotate(TAU/94);
    fx.globalAlpha=strength*(.12+.46*seed);
    fx.fillStyle=i%3?color:'#ffedc3';
    fx.beginPath();fx.moveTo(r,0);fx.lineTo(r+130+seed*261,-2-seed*5);
    fx.lineTo(r+280,2);fx.closePath();fx.fill();
  }
  if(dt>=0){
    fx.globalAlpha=.75*(1-expand);
    fx.strokeStyle=color;fx.shadowBlur=22;fx.shadowColor=color;
    fx.lineWidth=4+12*slam;
    fx.beginPath();fx.arc(0,0,120+expand*631,0,TAU);fx.stroke();
  }
  fx.restore();
  glow(fx,focusX,focusY,940,color,.41*slam);
}
// 新人物整体运镜，道具特效在独立图层绘制。锚点为原画中的归一化坐标。
function wedding(t) {
  const rise=ease((t-.09)/.94);
  const x=826+92*(1-smooth(t/1.6))-6*t,w=1332+18*t,y=w/3+4+sin(2.3*t)*4;
  fx.save();
  fx.globalAlpha=rise;
  sprite(fx,images.wedding,x,y,w);
  const mask=fx.createLinearGradient(x-w/2,0,x+w/2,0);
  mask.addColorStop(0,'transparent');mask.addColorStop(.055,'black');
  mask.addColorStop(.945,'black');mask.addColorStop(1,'transparent');
  fx.globalCompositeOperation='destination-in';
  fx.fillStyle=mask;fx.fillRect(0,0,W,H);
  fx.globalCompositeOperation='source-over';
  const anchor=(u,v)=>[x+w*(u-.5),y+w*(v-.5)*2/3];
  petals(t,anchor(.405,.265),anchor(.56,.33));
  fx.restore();
}
function petals(t,groom,bride) {
  for(let i=1;i<=32;i++){
    const z=(i*.381)%1, a=i*7+t*(1+z), k=6+z*z*22;
    const px=(i*567+t*(90+z*105)+60*cos(a))%1850-110;
    const py=(i*171+t*(90+90*z))%1100-120+45*sin(a);
    const clearance=Math.min(Math.hypot(px-groom[0],py-groom[1]),Math.hypot(px-bride[0],py-bride[1]));
    fx.save();fx.globalAlpha*=smooth((clearance-130)/80);fx.translate(px,py);fx.rotate(a);
    fx.scale(k,k*(.12+.84*Math.abs(cos(a))));
    const g=fx.createLinearGradient(-1,0,1,0);
    g.addColorStop(0,'#ff7589');g.addColorStop(1,'#fff0e9');
    fx.fillStyle=g;fx.beginPath();fx.moveTo(-1,0);
    fx.bezierCurveTo(-.15,-1.25,1.55,-.51,.89,.24);
    fx.bezierCurveTo(.76,.94,-.12,.76,-1,0);fx.fill();fx.restore();
  }
}
let rig, fallback;
function draw(id,t){
  if(reduced.matches)t=2.35;
  const [name,place,,color]=scenes[id];
  if(isRoadFilm(name)||isChapter(name)){
    (fallback?.canvas || actor).hidden=true;
    fx.clearRect(0,0,W,H);
    stage.style.setProperty('--depth','1');
    const end=durationSeconds(name);
    if(reduced.matches)t=end-1;
    if(isChapter(name))drawChapter(bg,images,name,t,glow,dialogue,eventData,sprite);
    else drawLongestRoad(bg,images,name,t,glow,dialogue);
    const titleTime=({spy:5.88,snooze:3.48,printer:7.91,constitution:11.5})[name]??end-2;
    const reveal=ease((t-titleTime)/.43);
    title.style.opacity=reveal*(1-smooth((t-end+.55)/.55));
    title.style.transform='translateY('+(1-reveal)*26+'px)';
    return;
  }
  if(isMetro(name)){
    (fallback?.canvas || actor).hidden=true;
    fx.clearRect(0,0,W,H);
    stage.style.setProperty('--depth','1');
    if(reduced.matches)t=7.8;
    drawMetropolis(bg,images,name,t,glow);
    const reveal=ease((t-6.22)/.62);
    title.style.opacity=reveal*(1-smooth((t-8.65)/.35));
    title.style.transform='translateY('+(1-reveal)*30+'px)';
    return;
  }
  if(isStory(name)){
    (fallback?.canvas || actor).hidden=true;
    fx.clearRect(0,0,W,H);
    stage.style.setProperty('--depth','1');
    if(reduced.matches)t=6.35;
    const story=stories[name];
    if(name==='roadBuilding')stage.style.setProperty('--road-shade',.24+.76*(smooth((t-2.94)/.32)*(1-smooth((t-4.92)/.22))+smooth((t-5.82)/.39)));
    if(name==='saboteur')drawBetrayal(bg,images,t);
    else if(name==='medicine')drawMedicine(bg,images,t,glow);
    else if(name==='roadBuilding')drawRoadStory(bg,images,t,sprite,glow);
    else if(name==='smith')drawSmith(bg,images,t,eventData.levels??[2,3],sprite,glow);
    else if(name==='irrigation')drawIrrigation(bg,images,t,eventData.n??2,sprite,glow);
    else if(name==='mining')drawMining(bg,images,t,eventData.n??2,sprite,glow);
    else drawVoyage(bg,images,t,name,eventData,sprite,glow);
    dialogue.style.opacity=smooth((t-story.start)/.18)*(1-smooth((t-story.end)/.19));
    const reveal=ease((t-story.title)/.42);
    title.style.opacity=reveal*(1-smooth((t-6.7)/.3));
    title.style.transform='scale('+(1+.32*(1-reveal))+')';
    return;
  }
  if(name==='crane'||name==='pillage'){
    (fallback?.canvas || actor).hidden=true;
    fx.clearRect(0,0,W,H);
    stage.style.setProperty('--depth','1');
    if(reduced.matches)t=3.3;
    if(name==='crane')drawCrane(bg,images[place],images.craneLoad,t,glow);
    else drawSiege(bg,images,t,innerWidth/innerHeight);
    const reveal=ease((t-2.58)/.45);
    title.style.opacity=reveal*(1-smooth((t-3.86)/.34));
    title.style.transform='scale('+(1+.38*(1-reveal))+')';
    return;
  }
  const enter=ease((t-.08)/.87), out=smooth((t-3.78)/.42);
  const hit=pulse(t,1.04,.24), burst=ease((t-.88)/.91);
  const drift=sin(t*2.3), shake=sin(t*57)*hit*5;
  fx.clearRect(0,0,W,H);
  sprite(bg,images[place],800+65*(1-enter)-10*t,450+shake,1840-140*enter+t*25);
  bg.fillStyle='rgba(1,7,19,.36)';bg.fillRect(0,0,W,H);
  glow(bg,820,410,670,color,.28+hit*.32);
  const usePortrait=id>=3;
  (fallback?.canvas || actor).hidden=usePortrait;
  if(usePortrait){
    if(name==='wedding')wedding(t);
    else illustrate(name,t,color);
    particles(id,t,burst,color);
    cameraBeat(t,color);
    fade(out,t);
    return;
  }
  const x=674-980*(1-enter)+9*t, y=465+180*(1-enter)+4*drift+shake;
  const w=1260+18*t+24*hit, angle=-.12*(1-enter);
  orbit(bg,720,410,580*enter+.1,t*.24,color);
  if(rig)rig(id,t,x,y,w,angle);
  else {fallback.clearRect(0,0,W,H);sprite(fallback,images[name],x,y,w,angle)}
  if(t>.42){
    const show=ease((t-.42)/.74), lock=smooth((t-.72)/1.04);
    // 以原画掌心为锚点，跟随入场的整体旋转。
    const px=x+w*(.354*cos(angle)+.112*sin(angle));
    const py=y+w*(.354*sin(angle)-.112*cos(angle))-14*hit;
    glow(fx,px,py,202,color,.39+.55*hit);
    orbit(fx,px,py,176*show,t*1.6,color);
    for(const side of [-1,1]){
      const theta=(1-lock)*5.5;
      const dx=side*(83+50*(1-lock))*cos(theta);
      const dy=side*(52*sin(theta)-25)-92*show+sin(4*t+side)*12;
      die(px+dx,py+dy,show*(92+12*side),side*(1-lock)*7,side===1);
    }
  }
  particles(id,t,burst,color);
  glow(fx,1170,335,990,color,.6*pulse(t,1.01,.082));
  cameraBeat(t,color);
  fade(out,t);
}
function fade(out,t){
  fx.fillStyle='rgba(5,10,18,'+Math.max(1-ease(t/.34),out)+')';fx.fillRect(0,0,W,H);
}

// 异步加载结束时核对代次，跳过后到达的旧图片不能覆盖下一张牌。
let generation=0, rigReady;
export function stopCutin(detach=true){
  generation++;
  if(detach)stage.remove();
}
export async function prepareCutin(host,key,ev={}){
  const id=scenes.findIndex(([name])=>name===key);
  if(id<0)throw new Error('Unknown cut-in '+key);
  const current=++generation;
  const fullScene=isChapter(key)||isRoadFilm(key)||key==='irrigation'||key==='crane'||isMetro(key);
  const files=key==='spy'?['spyLetter','spyBow','spyKnight','spy']
    :isChapter(key)?[0,1,2,3].map(i=>'chronicles/'+key+i)
    :isRoadFilm(key)?roadFrames[key]:isMetro(key)?[0,1,2,3].map(i=>key+i):key==='pillage'
    ? ['siegeCity','siegeGate','siegeCaptain','siegeFlag']
    : [...(fullScene?[]:[key]),scenes[id][1],...(props[key]||[])];
  if(key==='resourceMonopoly'||key==='tradeMonopoly'){
    const allowed=key==='tradeMonopoly'?commodities:resources;
    const res=allowed.includes(ev.res)?ev.res:key==='tradeMonopoly'?'coin':'wood';
    files.push('icon-'+res);
    ev={...ev,res};
  }
  const loaded=await Promise.all(files.map(name=>{
    if(images[name])return images[name];
    if(!pending.has(name))pending.set(name,load(name).finally(()=>pending.delete(name)));
    return pending.get(name);
  }));
  if(current!==generation)return null;
  if(id===0){
    rigReady??=makeRig().catch(()=>null);
    rig=await rigReady;
    if(!rig && !fallback){
      const replacement=document.createElement('canvas');
      replacement.width=W;replacement.height=H;
      actor.replaceWith(replacement);
      fallback=replacement.getContext('2d');
    }
  }
  if(current!==generation)return null;
  for(const name of Object.keys(images))if(!files.includes(name))delete images[name];
  files.forEach((name,i)=>{images[name]=loaded[i]});
  // 高清场景采用独立底图，镜头和粒子仍在 1600 × 900 的逻辑画幅内定位。
  const width=fullScene?1920:W;
  if(bg.canvas.width!==width){
    bg.canvas.width=width;
    bg.canvas.height=width*H/W;
    bg.scale(width/W,width/W);
  }
  eventData=ev;
  track.textContent=isMetro(key)?({'metro-science':'群星初明','metro-trade':'万帆归港','metro-politics':'四海来宾'})[key]:scenes[id][2];
  title.replaceChildren(track,scenes[id][4]);
  title.style.setProperty('--track',scenes[id][3]);
  stage.style.setProperty('--portrait-width',
    (({alchemist:130,commercialHarbor:136,
      inventor:134,
      bishop:130,engineer:131,deserter:130})[key]??154)+'vw');
  stage.classList.toggle('pa-story',isStory(key)||fullScene);
  stage.classList.toggle('pa-road',key==='roadBuilding');
  // 延展已加载的场景底色，避免宽屏黑边和竖屏裁掉对话双方。
  if(isStory(key)||fullScene)stage.style.setProperty('--backdrop','url("'+images[scenes[id][1]].src+'")');
  else stage.style.removeProperty('--backdrop');
  dialogue.textContent=stories[key]?.line??'';
  host.replaceChildren(stage);
  return t=>{if(current===generation)draw(id,t)};
}

// 新牌使用刚性立绘，特效按独立轨迹叠加，所有时间参数均为秒。
function illustrate(name,t,color){
  const enter=ease((t-.08)/.97);
  const left=['engineer','warlord','inventor'].includes(name);
  const direction=left?-1:1;
  const x=800+direction*(520*(1-enter)+50-15*t);
  const w=1340+23*t;
  fx.save();
  fx.globalAlpha=enter;
  sprite(fx,images[name],x,w/3+4+60*(1-enter),w);
  switch(name){
    case 'inventor':{
      const swap=smooth((t-1.03)/1.13);
      for(const s of [-1,1]){
        const a=swap*Math.PI;
        seal(934+s*122*cos(a),568+s*82*sin(a),s<0?eventData.n1??5:eventData.n2??9,
          s<0?'#1b547a':'#9b3733',ease((t-.44)/.48));
      }
      break;
    }
    case 'engineer':
      for(let i=0;i<3;i++){
        const f=ease((t-.55-.24*i)/.5);
        if(f) sprite(fx,images['piece-city-wall'],894+174*i,580+150*(1-f),196*f);
      }
      break;
    case 'warlord':
      knights(Array(eventData.n??3).fill(1),t,800,color);
      break;
    case 'deserter':{
      const f=smooth((t-.65)/1.45);
      const px=180+1180*f,py=568-126*sin(f*Math.PI);
      glow(fx,px,py,153,f<.5?'#ff6146':'#61ccff',.83);
      sprite(fx,images['piece-knight1-white'],px,py-22*Math.abs(sin(f*TAU*3)),174);
      break;
    }
    case 'bishop':{
      const f=ease((t-.65)/1.12);
      sprite(fx,images.robber,120+327*f,540-168*sin(f*Math.PI),176,-.3*(1-f));
      for(let i=0;i<(eventData.victims?.length??2);i++){
        const p=smooth((t-1.21-i*.14)/.85);
        if(p>0&&p<1)card(1540-p*1010,490+70*i-137*sin(p*Math.PI),96*sin(p*Math.PI),p-.5,p*TAU);
      }
      break;
    }
    case 'commercialHarbor':
      for(const s of [-1,1]){
        const a=Math.PI*smooth((t-.56)/1.62);
        sprite(fx,images[s<0?'icon-wood':'icon-cloth'],800+s*483*cos(a),524+s*112*sin(a),159,.13*s*cos(a));
      }
      break;
  }
  fx.restore();
}
function seal(x,y,label,ink,scale){
  if(!scale)return;
  fx.save();fx.translate(x,y);fx.scale(scale,scale);fx.rotate(-.32*(1-scale));
  fx.shadowColor='#160d05aa';fx.shadowBlur=18;
  fx.fillStyle=ink;fx.strokeStyle='#ffdf97';fx.lineWidth=5;
  fx.beginPath();fx.arc(0,0,67,0,TAU);fx.fill();fx.stroke();
  fx.shadowBlur=0;fx.lineWidth=1.6;fx.beginPath();fx.arc(0,0,57,0,TAU);fx.stroke();
  fx.fillStyle='#fff1c4';fx.textAlign='center';fx.textBaseline='middle';fx.font='bold 54px Georgia,serif';
  fx.fillText(label,0,3,97);fx.restore();
}
function knights(levels,t,center,color){
  levels.forEach((level,i)=>{
    const f=ease((t-.66-i*.2)/.66);
    if(!f)return;
    const x=center+(i-(levels.length-1)/2)*139;
    glow(fx,x,570,144,color,.74*f);
    sprite(fx,images['piece-knight'+level+'-white'],x,696-f*128,140*f);
  });
}
