import {durationSeconds,isChapter,chapterAsset} from './cutin-timing.js';
import {getSfxVolume} from './sfx.js';
import {duckBgm} from './sound.js';

// 作为事件音乐沿用胜利演出的音量规则，不要求玩家开启循环 BGM。
export function scoreUrl(key){
  const roadTrack={longestRoad:'ambush',roadLost:'bridge'}[key];
  return isChapter(key)?chapterAsset(key+'.mp3'):roadTrack ? '/assets/longest-road/'+roadTrack+'.mp3'
    : '/assets/metropolis/'+key.slice(6)+'.mp3';
}
export function cutinScore(key){
  const audio=new Audio(scoreUrl(key));
  audio.volume=.68*getSfxVolume();
  let ducked=false;
  return {
    play(seconds){
      audio.currentTime=seconds;
      audio.play().then(()=>{
        if(!audio.paused && audio.volume>0){
          ducked=true;
          duckBgm((durationSeconds(key)-seconds)*1000);
        }
      }).catch(()=>{}); // 自动播放被拦截时仍然放映
    },
    pause(){
      audio.pause();
      if(ducked)duckBgm(0);
      ducked=false;
    },
  };
}
