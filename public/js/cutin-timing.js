// 预览和实战共用以秒计的时间轴。音效只在跨过落点时触发，跳过后不补播。
export const stories={
  roadBuilding:{line:'「咦？这条路是你修的？」',start:3.37,end:4.98,title:5.88,impact:3.12},
  smith:{line:'「将军，戴上它，平安回来。」',start:2.46,end:4.61,title:5.59,impact:2.15},
  irrigation:{line:'「跟我来，帮乡亲们把水引进田里！」',start:.18,end:2.42,title:5.62,impact:3.48},
  mining:{line:'「跟我来！矿脉就在前面！」',start:1.16,end:2.97,title:5.67,impact:3.23},
  medicine:{line:'「将军，别睡！看着我！」',start:1.68,end:3.02,title:5.7,impact:3.18},
  saboteur:{line:'「女王陛下，城门已开。」',start:1.64,end:3.28,title:4.97,impact:3.8},
  merchantFleet:{line:'「看见灯塔了！全帆前进！」',start:1.66,end:3.05,title:5.32,impact:3.25},
  resourceMonopoly:{line:'「这片海湾，由我们独占！」',start:2.13,end:3.85,title:5.48,impact:4.96},
};
export const isMetro=key=>key?.startsWith('metro-');
export const isStory=key=>Object.hasOwn(stories,key);
// 只有原持有者发生变化才演断援。空置后再授奖没有原持有者。
export function roadAwardScene(ev){
  if(ev.award!=='longestRoad')return null;
  if(ev.from!=null && ev.from!==ev.player)return 'roadLost';
  return ev.first && ev.player!=null?'longestRoad':null;
}
export const isRoadFilm=key=>key==='longestRoad'||key==='roadLost';
const chapters={
  firstCity:8,inventor:8,wedding:11,metroLoss:20,
  legion:8,storm:8,triumph:8,snooze:5,printer:9,constitution:13,
  intrigue:8,spy:7,diplomat:8,merchant:8,commercialHarbor:14,tradeMonopoly:8,masterMerchant:8,
};
// 同一章节的画面和配乐共用版本号，避免浏览器在一天内复用旧素材。
export function chapterAsset(file){
  if(file==='fallB3.webp'||file==='fallC1.webp')return '/assets/chronicles/'+file+'?v=arms1';
  if(file==='fallA2.webp')return '/assets/chronicles/fallA2.webp?v=plea1';
  const version=/^(firstCity|inventor)\d*\./.test(file)?'?v=daylight1':'';
  return '/assets/chronicles/'+file+version;
}
export const isChapter=key=>Object.hasOwn(chapters,key);
export const hasScore=key=>isMetro(key)||isRoadFilm(key)||isChapter(key);
export const durationSeconds=key=>isChapter(key)?chapters[key]:key==='longestRoad'?18:isMetro(key)?9:(key==='roadLost'||isStory(key))?7:4.2;
export const impactTime=key=>stories[key]?.impact??1.01;

export function soundCues(sfx,key,previous,time){
  if(hasScore(key))return;
  const crossed=at=>previous<at && time>=at && time-at<.18;
  if(key==='crane'){
    if(crossed(.28))sfx.knightClick();
    if(crossed(.85))sfx.siegeRumble();
    if(crossed(1.31)||crossed(1.76)||crossed(2.18))sfx.mineStrike(.19);
    if(crossed(2.56))sfx.cutinImpact(key);
    return;
  }
  if(key==='roadBuilding'){
    if(crossed(1.37))sfx.build('road');
    if(crossed(impactTime(key)))sfx.healChime(false);
    if(crossed(4.87))sfx.turnPage();
    if(crossed(5.38))sfx.gainTick(0);
    if(crossed(5.76))sfx.gainTick(1);
    return;
  }
  if(key==='smith'){
    if(crossed(.2)||crossed(.72))sfx.mineStrike(.41);
    if(crossed(impactTime(key)))sfx.knightClick();
    if(crossed(4.94))sfx.cutinImpact(key);
    if(crossed(5.56))sfx.gainTick(1);
    return;
  }
  if(key==='irrigation'){
    if(crossed(2.61))sfx.build('road');
    if(crossed(impactTime(key)))sfx.seaRush();
    if(crossed(4.94))sfx.aqueduct();
    if(crossed(5.42))sfx.gainTick(1);
    return;
  }
  if(key==='mining'){
    if(crossed(.27)||crossed(.79))sfx.mineStrike(.26);
    if(crossed(impactTime(key)))sfx.mineStrike(1);
    if(crossed(5.41))sfx.gainTick(1);
    return;
  }
  if(key==='medicine'){
    if(crossed(.25)||crossed(1.39)||crossed(4.35))sfx.heartbeat();
    if(crossed(impactTime(key)))sfx.healChime(false);
    if(crossed(5.22))sfx.healChime(true);
    return;
  }
  if(key==='merchantFleet' || key==='resourceMonopoly'){
    if(crossed(.15))sfx.seaRush();
    if(crossed(1.5))sfx.shipBell();
    if(key==='merchantFleet' && crossed(3.26))sfx.seaRush();
    if(crossed(5.35))sfx.coin();
  }
  if(crossed(impactTime(key)))sfx.cutinImpact(key);
}
