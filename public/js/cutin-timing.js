// 预览和实战共用以秒计的时间轴。音效只在跨过落点时触发，跳过后不补播。
export const stories={
  roadBuilding:{line:'「咦？这条路是你修的？」',start:3.37,end:4.98,title:5.88,impact:3.12},
  tradeMonopoly:{line:'「我包下货源，你拿下航路。」',start:1.23,end:3.22,title:5.68,impact:3.64},
  smith:{line:'「将军，戴上它，平安回来。」',start:2.46,end:4.61,title:5.59,impact:2.15},
  irrigation:{line:'「跟我来，帮乡亲们把水引进田里！」',start:.18,end:2.42,title:5.62,impact:3.48},
  mining:{line:'「跟我来！矿脉就在前面！」',start:1.16,end:2.97,title:5.67,impact:3.23},
  medicine:{line:'「将军，别睡！看着我！」',start:1.68,end:3.02,title:5.7,impact:3.18},
  saboteur:{line:'「女王陛下，城门已开。」',start:1.64,end:3.28,title:4.97,impact:3.8},
  spy:{line:'「主教大人，承让了。」',start:4.65,end:5.78,title:5.88,impact:3.12},
  merchantFleet:{line:'「看见灯塔了！全帆前进！」',start:1.66,end:3.05,title:5.32,impact:3.25},
  resourceMonopoly:{line:'「这片海湾，由我们独占！」',start:2.13,end:3.85,title:5.48,impact:4.96},
};
export const isStory=key=>Object.hasOwn(stories,key);
export const durationSeconds=key=>isStory(key)?7:4.2;
export const impactTime=key=>stories[key]?.impact??1.01;

export function soundCues(sfx,key,previous,time){
  const crossed=at=>previous<at && time>=at && time-at<.18;
  if(key==='roadBuilding'){
    if(crossed(1.37))sfx.build('road');
    if(crossed(impactTime(key)))sfx.healChime(false);
    if(crossed(4.87))sfx.turnPage();
    if(crossed(5.38))sfx.gainTick(0);
    if(crossed(5.76))sfx.gainTick(1);
    return;
  }
  if(key==='tradeMonopoly'){
    if(crossed(1.82))sfx.coin();
    if(crossed(3.25))sfx.turnPage();
    if(crossed(impactTime(key)))sfx.knightClick();
    if(crossed(5.17))sfx.cutinImpact(key);
    if(crossed(5.72))sfx.gainTick(1);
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
  if(key==='spy'){
    if(crossed(2.8))sfx.turnPage();
    if(crossed(4.35))sfx.turnPage();
    if(crossed(5.9))sfx.cutinImpact(key);
  }
  if(crossed(impactTime(key))){
    if(key==='spy')sfx.knightClick();
    else sfx.cutinImpact(key);
  }
}
