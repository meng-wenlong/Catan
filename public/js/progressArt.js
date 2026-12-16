import {durationSeconds,isStory,soundCues} from './cutin-timing.js';
import { sfx } from './sfx.js';
// 打出进步卡直接进入过场，加载期间只显示标题和说明。图片失败、后台切换、快速跳过都不阻塞对局队列。
export function playProgressArt(stage,item) {
  let raf=0, stopped=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start=performance.now();
  let cancel;
  import('./cutins.js').then(async ({prepareCutin,stopCutin})=>{
    if(stopped)return;
    cancel=()=>stopCutin(false);
    const draw=await prepareCutin(stage.querySelector('.sp-cardbox'),item.progressCard,item.ev);
    if(!draw || stopped)return;
    stage.classList.add('sp-progress');
    const remaining=Math.max(1,item.dur-(performance.now()-start));
    const from=performance.now();
    const end=durationSeconds(item.progressCard)-.38;
    const still=isStory(item.progressCard)?6:item.progressCard==='pillage'?3.3:2.35;
    let previous=0;
    function frame(now){
      if(stopped)return;
      const elapsed=(now-from)/remaining;
      const t=.08+elapsed*(end-.08);
      draw(reduced || remaining<1300 ? still : Math.min(end,t));
      if(!reduced && remaining>=1300 && !document.hidden)soundCues(sfx,item.progressCard,previous,t);
      previous=t;
      if(!reduced && remaining>=1300 && elapsed<1)raf=requestAnimationFrame(frame);
    }
    frame(from);
  }).catch(err=>{
    if(stopped)return;
    console.warn('进步卡插画载入失败',err);
    if(item.ev?.type==='playProgress')stage.querySelector('.sp-title').textContent = item.title+' · '+item.name;
  });
  return ()=>{
    stopped=true;
    cancelAnimationFrame(raf);
    cancel?.();
  };
}
