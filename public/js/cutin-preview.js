import {sfx,initSfx} from './sfx.js';
import {scenes,prepareCutin,stopCutin} from './cutins.js';
import {cutinScore} from './cutin-score.js';
import {durationSeconds,soundCues,hasScore} from './cutin-timing.js';
const $=s=>document.querySelector(s);
const stage=$('#stage'),slider=$('input'),nav=$('nav');
const fromHash=()=>Math.max(0,scenes.findIndex(([key])=>key===location.hash.slice(1)));
let selected=fromHash(),time=0,last=0,running=false,draw;
initSfx();
let idle,score;
function syncScore(){
  if(!running || document.hidden)score?.pause();
  else if(navigator.userActivation?.hasBeenActive)score?.play(time/1000);
}
document.addEventListener('visibilitychange',()=>{last=performance.now();syncScore()});

function controls(){
  document.body.classList.remove('quiet');
  clearTimeout(idle);
  if(running && nav.hidden)idle=setTimeout(()=>document.body.classList.add('quiet'),1450);
}
function menu(open){
  nav.hidden=!open;
  $('#choose').setAttribute('aria-expanded',String(open));
  controls();
}
$('#choose').onclick=()=>menu(nav.hidden);
document.addEventListener('pointermove',controls);
document.addEventListener('focusin',controls);
const tabs=scenes.map(([key,,track,,title],i)=>{
  const btn=document.createElement('button');
  btn.textContent=title;btn.title=track;btn.dataset.track=track;
  btn.onclick=()=>{menu(false);history.replaceState(null,'','#'+key);select(i)};
  nav.append(btn);
  return btn;
});
function render(){
  if(!draw)return;
  draw(time/1000);
  slider.value=time;
  $('output').value=(time/1000).toFixed(1)+' / '+(slider.max/1000).toFixed(1);
}
function play(on,auto=false){
  running=on;last=performance.now();if(!auto)controls();
  syncScore();
  $('#toggle').textContent=running?'暂停':'继续';
}
async function select(i,paused=false,auto=false){
  score?.pause();score=null;
  const scored=hasScore(scenes[i][0]);
  const waitForClick=scored && !navigator.userActivation?.hasBeenActive;
  selected=i;time=0;draw=null;play(!paused && !waitForClick,auto);
  if(waitForClick)$('#toggle').textContent='播放 ♫';
  tabs.forEach((el,k)=>el.setAttribute('aria-pressed',String(k===i)));
  $('output').value='载入中';
  stopCutin();
  try{
    const frame=await prepareCutin(stage,scenes[i][0]);
    if(!frame)return;
    slider.max=durationSeconds(scenes[i][0])*1000;
    draw=frame;
    if(scored)score=cutinScore(scenes[i][0]);
    if(paused)time=slider.max/2;
    last=performance.now();render();syncScore();
  }catch(err){if(i===selected)$('output').value='加载失败，请重试';console.warn(err)}
}
function tick(now){
  if(running && draw && !document.hidden){
    const previous=time;
    time+=Math.max(0,now-last);
    if(navigator.userActivation?.hasBeenActive && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      soundCues(sfx,scenes[selected][0],previous/1000,time/1000);
    if(time>=slider.max){
      const repeat=location.hash==='#pillage' && scenes[selected][0]==='pillage';
      select(repeat?selected:(selected+1)%scenes.length,false,true);
    }
    else render();
  }
  last=now;requestAnimationFrame(tick);
}
window.onhashchange=()=>select(fromHash());
$('#toggle').onclick=()=>play(!running);
stage.onclick=()=>{if(!nav.hidden)menu(false);else play(!running)};
$('#again').onclick=()=>select(selected);
slider.oninput=()=>{play(false);time=Number(slider.value);render()};
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
document.onfullscreenchange=()=>$('#full').textContent=document.fullscreenElement?'退出全屏':'全屏';
window.onkeydown=e=>{
  if(e.key==='Escape')menu(false);
  if(e.code==='Space'&&e.target===document.body){e.preventDefault();play(!running)}
};
await document.fonts.load('bold 71px Glow');
select(selected,matchMedia('(prefers-reduced-motion: reduce)').matches);
requestAnimationFrame(tick);
