import {scenes,prepareCutin,stopCutin} from './cutins.js';
const $=s=>document.querySelector(s);
const stage=$('#stage'),slider=$('input'),nav=$('nav');
const fromHash=()=>Math.max(0,scenes.findIndex(([key])=>key===location.hash.slice(1)));
let selected=fromHash(),time=0,last=0,running=false,draw;
const tabs=scenes.map(([key,,track,,title],i)=>{
  const btn=document.createElement('button');
  btn.textContent=title;btn.title=track;btn.dataset.track=track;
  btn.onclick=()=>{history.replaceState(null,'','#'+key);select(i)};
  nav.append(btn);
  return btn;
});
function render(){
  if(!draw)return;
  draw(time/1000);
  slider.value=time;
  $('output').value=(time/1000).toFixed(1)+' / 4.2';
}
function play(on){
  running=on;last=performance.now();
  $('#toggle').textContent=running?'暂停':'继续';
}
async function select(i,paused=false){
  selected=i;time=0;draw=null;play(!paused);
  tabs.forEach((el,k)=>el.setAttribute('aria-pressed',String(k===i)));
  $('output').value='载入中';
  stopCutin();
  try{
    const frame=await prepareCutin(stage,scenes[i][0]);
    if(!frame)return;
    draw=frame;
    if(paused)time=2100;
    last=performance.now();render();
  }catch(err){if(i===selected)$('output').value='加载失败，请重试';console.warn(err)}
}
function tick(now){
  if(running && draw && !document.hidden){
    time+=Math.max(0,now-last);
    if(time>=4200)select((selected+1)%scenes.length);
    else render();
  }
  last=now;requestAnimationFrame(tick);
}
window.onhashchange=()=>select(fromHash());
$('#toggle').onclick=stage.onclick=()=>play(!running);
$('#again').onclick=()=>select(selected);
slider.oninput=()=>{play(false);time=Number(slider.value);render()};
$('#full').onclick=()=>stage.requestFullscreen?.();
window.onkeydown=e=>{if(e.code==='Space'&&e.target===document.body){e.preventDefault();play(!running)}};
await document.fonts.load('bold 71px Glow');
select(selected,matchMedia('(prefers-reduced-motion: reduce)').matches);
requestAnimationFrame(tick);
