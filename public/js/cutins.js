import {drawSiege} from './siege.js';
const W = 1600, H = 900, TAU = Math.PI*2;
const {sin,cos,pow} = Math;
const clamp = x => Math.max(0,Math.min(1,x));
const ease = x => 1-pow(1-clamp(x),4);
const smooth = x => clamp(x)**2*(3-2*clamp(x));
const pulse = (t,mid,d) => Math.exp(-(((t-mid)/d)**2));
export const scenes = [
  ['alchemist','observatory','科学','#7affd9','炼金术士'],
  ['spy','city','政治','#94caff','间谍'],
  ['merchantFleet','sea','贸易','#ffd485','商船队'],
  ['medicine','glasshouse','科学','#91ffd8','医学'],
  ['wedding','chapel','政治','#ffc8dc','婚礼'],
  ['intrigue','court','政治','#dfadff','阴谋'],
  ['masterMerchant','harbor','贸易','#ffde83','商业大亨'],
  ['engineer', 'fortress', '科学', '#95f7eb','工程师'],
  ['inventor', 'observatory', '科学', '#ffc86e','发明家'],
  ['smith', 'forge', '科学', '#ff9e4c','铁匠'],
  ['mining', 'cavern', '科学', '#94dcff','采矿'],
  ['printer', 'library', '科学', '#ffdf86','印刷机'],
  ['roadBuilding', 'valley', '科学', '#ffe396','修路'],
  ['warlord', 'fortress', '政治', '#ffbd67','军阀'],
  ['deserter', 'fortress', '政治', '#94caff','逃兵'],
  ['bishop', 'library', '政治', '#fddf84','主教'],
  ['diplomat', 'city', '政治', '#a3d9ff','外交官'],
  ['saboteur', 'court', '政治', '#ff745c','破坏者'],
  ['merchant', 'bazaar', '贸易', '#ffd986','商人'],
  ['commercialHarbor', 'harbor', '贸易', '#6fffee','商业港'],
  ['resourceMonopoly', 'bazaar', '贸易', '#ffcc7e','资源垄断'],
  ['tradeMonopoly', 'bazaar', '贸易', '#f2acff','商品垄断'],
  ['constitution', 'library', '政治', '#ffda83','宪法'],
  ['crane', 'harbor', '科学', '#ffdf86','起重机'],
  ['irrigation', 'valley', '科学', '#96eeff','灌溉'],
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
const resourceNames=['wood','wheat','ore','sheep','brick','paper','coin','cloth'];
const props={
  bishop:['robber'], engineer:['piece-city-wall'], smith:['piece-knight2-white','piece-knight3-white'],
  warlord:['piece-knight1-white'], deserter:['piece-knight1-white'],
  crane:['icon-brick'],
  mining:['icon-ore'], irrigation:['icon-wheat','wave'], commercialHarbor:['icon-wood','icon-cloth'],
};
function source(name){
  const dir=/^(?:icon-|piece-|robber$)/.test(name)?'opt':'cutins';
  const version={
    diplomat:'?v=envoy1',intrigue:'?v=3',wedding:'?v=5',alchemist:'?v=atelier2',
    warlord:'?v=2',medicine:'?v=2',inventor:'?v=2',masterMerchant:'?v=4',
  };
  return '/assets/'+dir+'/'+name+'.webp'+(version[name]||'');
}

async function load(name) {
  const img = new Image();
  img.src=source(name);
  await img.decode();
  return img;
}

// 透明角色在独立网格上绑定动作，关节附近衰减，脸与船身保持刚性。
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
      let dx=0,dy=0;
      if(id===0){
        // 只摆动发扣下方的辫梢。硬质臂环、手掌和躯干始终保持原画比例。
        const tip=smooth((v-.79)/.21)*(1-smooth((u-.075)/.067));
        dx=.012*tip*sin(4*t-5*v);
      }else if(id===1){
        // 抓牌时整个人物前移，仅让兜帽外侧和披风末端随风摆动。
        const cape=smooth((u-.76)*4.2)+smooth((.4-u)*4)*smooth((.26-v)*7);
        dy=.048*cape*sin(6*t-8*u-4*v);
        dx=cape*.012*cos(6*t-4*v);
      }else{
        const wind=smooth((.68-v)*2.4);
        dx=.022*wind*sin(5*t+7*v);
        dy=.028*wind*sin(7*t-12*u)*smooth((u-.36)*3);
      }
      pos.setXYZ(i,u-.5+dx,.5-v-dy,0);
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
    const x=(id===0?1180:id===1?430:740)+cos(a)*r;
    const y=(id===0?275:id===1?420:760)+sin(a)*r*.63-t*38*z;
    fx.save();fx.translate(x,y);fx.rotate(id===2?a:a+t*.24);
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
stage.append(title);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const portraitScreen=matchMedia('(orientation: portrait)');
export const IMPACT_TIME=1.01;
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
function portrait(name,t,color) {
  let x,y,w;
  const rise=ease((t-.09)/.94);
  const settle=sin(2.3*t)*4;
  if(name==='medicine'){
    x=740-790*(1-rise)+13*t; y=451+settle; w=1350+20*t;
  }else if(name==='wedding'){
    x=826+92*(1-smooth(t/1.6))-6*t; w=1332+18*t; y=w/3+4+settle;
  }else if(name==='intrigue'){
    x=725+34*t; y=454+settle; w=1362+490*(1-rise)+16*t;
  }else{
    x=(portraitScreen.matches?896:842)+370*(1-rise)-12*t; w=1370+18*t; y=w/3-5+settle;
  }
  // 原画顶部贴边；让裁切线落在镜头外，左右穿出画面的衣饰渐隐。
  if(name!=='wedding' && name!=='masterMerchant') y=Math.min(y,w/3-3);
  fx.save();
  fx.globalAlpha=rise;
  sprite(fx,images[name],x,y,w);
  const mask=fx.createLinearGradient(x-w/2,0,x+w/2,0);
  mask.addColorStop(0,'transparent');mask.addColorStop(.055,'black');
  mask.addColorStop(.945,'black');mask.addColorStop(1,'transparent');
  fx.globalCompositeOperation='destination-in';
  fx.fillStyle=mask;fx.fillRect(0,0,W,H);
  fx.globalCompositeOperation='source-over';
  const anchor=(u,v)=>[x+w*(u-.5),y+w*(v-.5)*2/3];
  if(name==='medicine') bubbles(...anchor(.824,.36),t,color);
  if(name==='wedding') petals(t,anchor(.405,.265),anchor(.56,.33));
  if(name==='intrigue') gambit(...anchor(.75,.25),t,color);
  if(name==='masterMerchant'){
    const [sx,sy]=anchor(.28,.587);
    glow(fx,sx,sy,152,color,.84*pulse(t,IMPACT_TIME,.19));
    coins(sx,sy,t);
    fx.restore();
    return [sx,sy];
  }
  fx.restore();
}
function bubbles(x,y,t,color) {
  glow(fx,x,y,164,color,.22+.47*pulse(t,1.18,.24));
  fx.save();
  fx.globalCompositeOperation='lighter';
  for(let i=1;i<=31;i++){
    const f=(i*.618+t*.53)%1, r=(3+i%9)*sin(f*Math.PI);
    const px=x+sin(i*1.43+f*3)*(75+f*145),py=y+28-f*340;
    fx.globalAlpha=smooth((t-.45)/.7)*sin(f*Math.PI)*.8;
    fx.strokeStyle=color;fx.lineWidth=1.8;
    fx.beginPath();fx.arc(px,py,r,0,TAU);fx.stroke();
    fx.fillStyle='white';fx.beginPath();fx.arc(px-r*.32,py-r*.42,r*.22,0,TAU);fx.fill();
  }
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
function gambit(x,y,t,color) {
  glow(fx,x,y,138,color,.24+.44*pulse(t,1.33,.15));
  // 棋盘沿对角线逐格亮起。
  fx.save();fx.translate(x-36,y+215);fx.transform(1,.38,-1,.38,0,0);
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
    const step=clamp((t-.45-.09*(i+j+4))/.5);
    const flash=pulse(t,1.25+(i+j)*.17,.22);
    fx.globalAlpha=step*(.27+.4*flash);
    fx.fillStyle=(i+j)%2?'#1b092c':color;
    fx.fillRect(i*86,j*86,81,81);
    fx.strokeStyle='#ffe0a6';fx.lineWidth=1.5;fx.strokeRect(i*86,j*86,81,81);
  }
  fx.restore();
}
function coins(x,y,t) {
  for(let i=0;i<18;i++){
    const f=clamp((t-.55-i*.09)/1.75);
    if(f===0 || f===1)continue;
    const side=i%2?1:-1;
    const px=x+side*(190+i*43)*f,py=y+f*780-(220+i*17)*sin(f*Math.PI);
    const r=12+i%5*5;
    fx.save();fx.translate(px,py);fx.rotate(i+f*4);
    fx.scale(r*(.12+.88*Math.abs(cos(i+f*12))),r);
    const g=fx.createLinearGradient(-1,-1,1,1);
    g.addColorStop(0,'#ad5613');g.addColorStop(.42,'#fff4a5');g.addColorStop(.62,'#ffc94c');g.addColorStop(1,'#ac510c');
    fx.fillStyle=g;fx.strokeStyle='#ffe899';fx.lineWidth=.09;
    fx.beginPath();fx.arc(0,0,1,0,TAU);fx.fill();fx.stroke();
    fx.strokeStyle='#ae5e22';fx.beginPath();fx.arc(0,0,.75,0,TAU);fx.stroke();
    fx.rotate(.785);fx.fillStyle='#bc6a19';fx.fillRect(-.28,-.28,.56,.56);fx.restore();
  }
}

let rig, fallback;
function draw(id,t){
  if(reduced.matches)t=2.35;
  const [name,place,,color]=scenes[id];
  if(name==='pillage'){
    (fallback?.canvas || actor).hidden=true;
    fx.clearRect(0,0,W,H);
    stage.style.setProperty('--depth','1');
    if(reduced.matches)t=3.3;
    drawSiege(bg,images,t,innerWidth/innerHeight);
    const reveal=ease((t-2.58)/.45);
    title.style.opacity=reveal*(1-smooth((t-3.86)/.34));
    title.style.transform='scale('+(1+.38*(1-reveal))+')';
    return;
  }
  const enter=ease((t-.08)/.87), out=smooth((t-3.78)/.42);
  const hit=pulse(t,1.04,.24), burst=ease((t-.88)/.91);
  const drift=sin(t*2.3), shake=sin(t*57)*hit*5;
  const pan=id===1?-1:1;
  fx.clearRect(0,0,W,H);
  sprite(bg,images[place],800+pan*(65*(1-enter)-10*t),450+shake,1840-140*enter+t*25);
  bg.fillStyle='rgba(1,7,19,'+(id===2?.09:.36)+')';bg.fillRect(0,0,W,H);
  glow(bg,820,410,670,color,.28+hit*.32);
  const usePortrait=id>=3;
  (fallback?.canvas || actor).hidden=usePortrait;
  if(usePortrait){
    const focus=id<7 ? portrait(name,t,color) : illustrate(name,t,color);
    particles(id,t,burst,color);
    cameraBeat(t,color,focus);
    fade(out,t);
    return;
  }
  let x,y,w,angle;
  if(id===0){
    x=674-980*(1-enter)+9*t; y=465+180*(1-enter)+4*drift;
    w=1260+18*t+24*hit;angle=-.12*(1-enter);
    orbit(bg,720,410,580*enter+.1,t*.24,color);
  }else if(id===1){
    x=974+1140*(1-enter)-26*t-106*hit;y=483-280*(1-enter)+9*drift-20*hit;
    w=1450+t*23+75*hit;angle=.19*(1-enter)-.028*drift;
    const cut=clamp((t-.28)/.73);
    fx.save();fx.translate(1650-1800*cut,120+600*cut);fx.rotate(-.32);
    fx.globalAlpha=sin(cut*Math.PI);fx.fillStyle='#dcfaff';fx.shadowColor=color;fx.shadowBlur=28;
    fx.fillRect(-1200,0,2400,7);fx.fillRect(-900,22,1800,2);fx.restore();
  }else{
    const rise=ease(t/1.43);
    x=1190-298*rise-t*38; y=665-195*rise+26*sin(t*3.1);
    w=480+650*rise+60*t;angle=.21*(1-rise)+.057*sin(t*2.95);
    sprite(bg,images.wave,820+75*drift,491,1900,-.04);
  }
  y+=shake;
  if(rig)rig(id,t,x,y,w,angle);
  else {fallback.clearRect(0,0,W,H);sprite(fallback,images[name],x,y,w,angle)}
  if(id===0 && t>.42){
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
  }else if(id===1){
    const take=smooth((t-.57)/.62),collect=smooth((t-1.55)/.75);
    const px=x-.235*w,py=y-.045*w;
    for(const side of [-1,1]){
      const fade=1-smooth((t-1.12)/.58);
      if(fade>0)card(292+side*(135+350*(1-fade)),535+155*(1-fade),106*fade,side*.33,t*.23);
    }
    const cx=290+(px-290)*take+62*collect,cy=501+(py-501)*take+9*collect;
    glow(fx,cx,cy,162,color,.28+.55*hit);
    card(cx,cy,111+30*take,-.08+take*.47-collect*.78,TAU*collect);
    glow(fx,x+.14*w,y-.09*w,65,color,.6*hit);
  }else if(id===2){
    sprite(fx,images.wave,740-100*sin(t*1.9),548+36*cos(t*3.2),1880+120*burst,.045*sin(3*t));
    for(let i=0;i<130;i++){
      const phase=(t*.81+i*.381)%1, speed=(i*.791)%1;
      const px=x-w*.32-phase*(120+speed*440);
      const py=738+phase*120-4*phase*(1-phase)*(80+speed*240);
      fx.fillStyle='rgba(242,255,255,'+(1-phase)+')';fx.beginPath();fx.arc(px,py,1+speed*4,0,TAU);fx.fill();
    }
  }
  particles(id,t,burst,color);
  glow(fx,id===0?1170:id===1?390:413,id===2?610:335,990,color,.6*pulse(t,1.01,.082));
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
  const files=key==='pillage'
    ? ['siegeCity','siegeGate','siegeCaptain','siegeFlag']
    : [key,scenes[id][1],...(props[key]||[])];
  if(key==='merchantFleet')files.push('wave');
  if(key==='resourceMonopoly'||key==='tradeMonopoly'){
    const res=resourceNames.includes(ev.res)?ev.res:key==='tradeMonopoly'?'coin':'wood';
    files.push('icon-'+res);
    ev={...ev,res};
  }
  const loaded=await Promise.all(files.map(name=>{
    if(images[name])return images[name];
    if(!pending.has(name))pending.set(name,load(name).finally(()=>pending.delete(name)));
    return pending.get(name);
  }));
  if(current!==generation)return null;
  if(id<3){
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
  eventData=ev;
  track.textContent=scenes[id][2];
  title.replaceChildren(track,scenes[id][4]);
  title.style.setProperty('--track',scenes[id][3]);
  stage.style.setProperty('--portrait-width',
    (({alchemist:130,commercialHarbor:136,masterMerchant:126,spy:140,crane:125,roadBuilding:130,
      merchant:132,merchantFleet:164,irrigation:131,medicine:137,inventor:134,smith:136,
      mining:132,printer:131,bishop:130,diplomat:135,engineer:131,deserter:130})[key]??154)+'vw');
  host.replaceChildren(stage);
  return t=>{if(current===generation)draw(id,t)};
}

// 新牌使用刚性立绘，特效按独立轨迹叠加，所有时间参数均为秒。
function illustrate(name,t,color){
  const enter=ease((t-.08)/.97);
  const left=['engineer','warlord','tradeMonopoly','merchant','inventor','saboteur'].includes(name);
  const direction=left?-1:1;
  const x=800+direction*(520*(1-enter)+50-15*t);
  const w=1340+23*t;
  fx.save();
  fx.globalAlpha=enter;
  if(name==='diplomat'){
    const focus=envoy(t,color);
    fx.restore();
    return focus;
  }else if(name==='irrigation'){
    sprite(fx,images[name],480,508+170*(1-enter),802,t*.56);
    sprite(fx,images.wave,800+sin(t)*56,706,1820,.026*sin(t*3));
    for(let i=0;i<65;i++){
      const f=(t*1.25+i*.387)%1;
      fx.fillStyle='rgba(213,253,255,'+(1-f)+')';
      fx.beginPath();fx.arc(180-f*(94+i*2),710-(70+i*2)*sin(f*Math.PI),1+i%5,0,TAU);fx.fill();
    }
  }else if(name==='crane'){
    const lift=smooth((t-.64)/1.64);
    const hook=627+185*(1-enter);
    sprite(fx,images[name],709,hook-48,1210);
    const cy=hook+213-126*lift;
    fx.strokeStyle='#563315';fx.lineWidth=6;
    for(const dx of [-60,60]){
      fx.beginPath();fx.moveTo(1228,hook);fx.lineTo(1228+dx,cy);fx.stroke();
    }
    sprite(fx,images['icon-brick'],1228,cy,168);
    glow(fx,1228,cy,160,color,.36*pulse(t,2.29,.24));
  }else if(name==='constitution'){
    const size=990+80*t+350*(1-enter);
    orbit(bg,800,526,613,t*.35,color);
    sprite(fx,images[name],800,442+15*sin(t*2),size,-.28*(1-enter)+.025*sin(t*2));
  }else{
    sprite(fx,images[name],x,w/3+4+60*(1-enter),w);
  }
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
    case 'smith':
      sparks(401,445,t);
      knights(eventData.levels??[2,3],t,1020,color);
      break;
    case 'mining':
    case 'irrigation':{
      const n=eventData.n??2;
      const img=images[name==='mining'?'icon-ore':'icon-wheat'];
      for(let i=0;i<n;i++){
        const f=ease((t-.56-i*.14)/.91);
        const start=name==='mining'?310:680;
        if(f) sprite(fx,img,start+(1180-start)*f+(i-(n-1)/2)*98,350+190*f-162*sin(f*Math.PI),136*f,.3*sin(i+t));
      }
      break;
    }
    case 'printer':
    case 'constitution':
      pages(t,name==='printer');
      seal(1270,492,'+1','#9b3733',ease((t-1.05)/.48));
      break;
    case 'roadBuilding':
      road(138,625,356,516,smooth((t-.36)/.8),color);
      road(356,516,568,624,smooth((t-1.16)/.8),color);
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
    case 'saboteur':
      for(let i=0;i<10;i++){
        const side=i%2?1:-1, f=clamp((t-.55-.085*i)/1.55);
        if(f>0&&f<1)card(800+side*(290+475*f),490-243*sin(f*Math.PI)+f*f*530,117*(1-f),side*f*4,f*TAU);
      }
      break;
    case 'merchant':
      coins(x+464,387,t);
      seal(1230,543,'2:1','#77501c',ease((t-.9)/.52));
      break;
    case 'commercialHarbor':
      for(const s of [-1,1]){
        const a=Math.PI*smooth((t-.56)/1.62);
        sprite(fx,images[s<0?'icon-wood':'icon-cloth'],800+s*483*cos(a),524+s*112*sin(a),159,.13*s*cos(a));
      }
      break;
    case 'tradeMonopoly':
    case 'resourceMonopoly':{
      const total=Object.values(eventData.from??{a:2,b:1}).reduce((a,b)=>a+b,0);
      const img=images['icon-'+eventData.res];
      for(let i=0;i<total;i++){
        const f=ease((t-.46-.12*i)/1.16);
        const a=i*2.4+f*1.6,r=925*(1-f)+72;
        if(f)sprite(fx,img,800+r*cos(a),525+.43*r*sin(a),130-40*f,.24*cos(a));
      }
      if(total)seal(800,518,'×'+total,'#6a442a',ease((t-1.48)/.5));
      break;
    }
  }
  fx.restore();
}
// 从面部特写拉到递出的信函。火漆印跟随原画，撤回的路段化作金光汇入印心。
function envoy(t,color){
  const close=1-smooth((t-.22)/.79);
  const w=1540+510*close+12*t;
  const x=850-385*close-7*t;
  const y=w/3-6-65*close;
  sprite(fx,images.diplomat,x,y,w);
  const sx=x+w*(.236-.5), sy=y+w*(.574-.5)*2/3;
  const dt=t-IMPACT_TIME;
  const sun='#ffcf70';
  const flash=pulse(dt,0,.16)+.58*pulse(dt,1.12,.19);
  glow(fx,sx,sy,185,sun,flash);
  if(dt<-.43 || dt>1.62)return [sx,sy];

  fx.save();
  fx.globalAlpha*=smooth((dt+.43)/.35);
  const dx=486, dy=-75;
  road(sx+dx,sy+dy,sx+dx-292,sy+dy+128,1-clamp(dt/.94),color);
  fx.globalCompositeOperation='lighter';
  for(let i=0;i<8;i++){
    const f=clamp((dt-.94*(8-i)/9)/.55);
    if(f===0 || f===1)continue;
    const u=(i+.5)/8;
    const px=sx+(dx-292*u)*(1-f);
    const py=sy+(dy+128*u)*(1-f)-112*sin(f*Math.PI);
    glow(fx,px,py,42,sun,sin(f*Math.PI));
  }
  fx.translate(sx,sy);
  fx.rotate(dt*.48);
  fx.globalAlpha*=1-smooth((dt-1.1)/.49);
  fx.strokeStyle=sun;
  fx.lineWidth=2;
  const radius=w*.052+ease(dt/.65)*70;
  fx.beginPath();fx.arc(0,0,radius,0,TAU);fx.stroke();
  for(let i=0;i<16;i++){
    fx.rotate(TAU/16);
    fx.beginPath();
    fx.moveTo(radius+4,-4);fx.lineTo(radius+(i%2?16:31)+flash*30,0);
    fx.lineTo(radius+4,4);fx.stroke();
  }
  fx.restore();
  return [sx,sy];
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
function sparks(x,y,t){
  for(let i=0;i<90;i++){
    const f=clamp((t-.75-i%3*.37)/1.25);
    if(f<=0||f>=1)continue;
    const a=i*2.4,r=f*(250+i*5);
    fx.save();fx.translate(x+r*cos(a),y+r*sin(a)+f*f*380);fx.rotate(a);
    fx.fillStyle=i%2?'#ff9435':'#fff3b0';fx.globalAlpha=1-f;fx.fillRect(0,0,24*(1-f),3);fx.restore();
  }
}
function pages(t,print){
  for(let i=0;i<8;i++){
    const f=clamp((t-.36-i*.19)/1.48);
    if(f<=0||f>=1)continue;
    const s=i%2?1:-1;
    fx.save();fx.translate(print?(s>0?1220:310)+s*365*f:800+s*933*f,550-f*715+67*sin(i));
    fx.rotate(s*f*4);fx.scale(.23+.75*f,.8*cos(f*TAU));
    fx.globalAlpha=sin(f*Math.PI);fx.fillStyle='#ffedc0';fx.fillRect(-59,-78,118,156);
    fx.fillStyle='#826443';for(let j=-5;j<=5;j++)fx.fillRect(-42,11*j,84,3);
    fx.restore();
  }
}

function road(x,y,endX,endY,progress,color){
  if(progress<=0)return;
  const dx=endX-x,dy=endY-y;
  fx.save();
  fx.translate(x,y);
  fx.rotate(Math.atan2(dy,dx));
  const step=Math.hypot(dx,dy)/8;
  for(let i=0;i<8;i++){
    const a=ease(progress*9-i);
    if(!a)break;
    fx.save();
    fx.translate((i+.5)*step,-90*(1-a));
    fx.globalAlpha*=a;
    fx.shadowBlur=10;fx.shadowColor='#211005';
    fx.fillStyle='#67422d';fx.fillRect(-step/2,-28,step,67);
    fx.shadowBlur=0;
    for(let j=0;j<3;j++){
      fx.fillStyle=['#edcd94','#c99f6e','#d4b789'][(i+j)%3];
      fx.beginPath();fx.roundRect(-step/2+1,j*20-28,step-2,18,3);fx.fill();
      fx.fillStyle='#ffe9bb';fx.fillRect(-step/2+2,j*20-28,step-4,2);
    }
    fx.restore();
  }
  fx.restore();
  glow(fx,x+dx*progress,y+dy*progress,102,color,progress<1?.68:.14);
}
