import {durationSeconds,isStory,isRoadFilm,isChapter,hasScore,soundCues} from './cutin-timing.js';
import {cutinScore} from './cutin-score.js';
import { sfx } from './sfx.js';
import { yieldWarm } from './cutin-warm.js';
// 打出进步卡直接进入过场，加载期间只显示标题和说明。图片失败、后台切换、快速跳过都不阻塞对局队列。
export function playProgressArt(stage,item,restartTimer) {
  let raf=0, stopped=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start=performance.now();
  const scored=hasScore(item.progressCard);
  const score=scored && !reduced ? cutinScore(item.progressCard) : null;
  const waitForArt=isRoadFilm(item.progressCard)||isChapter(item.progressCard);
  let cancel;
  import('./cutins.js').then(async ({prepareCutin,stopCutin})=>{
    if(stopped)return;
    cancel=()=>stopCutin(false);
    const ready=prepareCutin(stage.querySelector('.sp-cardbox'),item.progressCard,item.ev);
    yieldWarm(ready); // 这幕的图先下，后台预取让路
    const draw=await ready;
    if(!draw || stopped)return;
    const remaining=waitForArt ? item.dur : Math.max(1,item.dur-(performance.now()-start));
    if(waitForArt)restartTimer(reduced?3200:remaining);
    const from=performance.now();
    const end=durationSeconds(item.progressCard)-(scored?0:.38);
    // 慢网错过开场时从当前乐拍继续，不加速配乐。
    const offset=scored ? Math.max(0,end-remaining/1000) : .08;
    if(score && remaining>=1300 && !document.hidden)score.play(offset);
    const still=scored?end-1:isStory(item.progressCard)?6.35:item.progressCard==='pillage'?3.3:2.35;
    let previous=0;
    function frame(now){
      if(stopped)return;
      const elapsed=Math.max(0,now-from)/remaining;
      const t=offset+elapsed*(end-offset);
      draw(reduced || remaining<1300 ? still : Math.min(end,t));
      if(!reduced && remaining>=1300 && !document.hidden)soundCues(sfx,item.progressCard,previous,t);
      previous=t;
      if(!reduced && remaining>=1300 && elapsed<1)raf=requestAnimationFrame(frame);
    }
    frame(from);
  }).catch(err=>{
    if(stopped)return;
    if(waitForArt)restartTimer(2800);
    console.warn('过场插画载入失败',err);
    stage.querySelector('.sp-title').textContent = [item.title,item.name].filter(Boolean).join(' · ');
  });
  return ()=>{
    stopped=true;
    score?.pause();
    cancelAnimationFrame(raf);
    cancel?.();
  };
}
