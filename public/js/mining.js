import {impactTime} from './cutin-timing.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const {sin,cos}=Math;

// 镐尖落在矿脉的固定位置，碎晶沿独立抛物线飞出，回放时重现相同轨迹。
function shards(c,dt){
  for(let i=0;i<72;i++){
    const f=dt-i%7*.012;
    if(f<=0 || f>1.26)continue;
    const speed=235+(i*137)%850, a=3.02+(i*.618%1)*2.55;
    const size=2+(i*13)%19;
    c.save();
    c.translate(1239+speed*cos(a)*f,687+speed*sin(a)*f+709*f*f);
    c.rotate(i+f*(i%15-7));c.scale(size,size);
    c.globalAlpha=clamp(1.7-1.4*f);
    c.fillStyle=i%3?'#54eaff':'#e4faff';
    c.beginPath();c.moveTo(-1.7,0);c.lineTo(.03,-.46);c.lineTo(1,0);c.lineTo(-.24,.87);c.fill();
    c.fillStyle='#1864a3';c.beginPath();c.moveTo(-1.7,0);c.lineTo(1,0);c.lineTo(-.24,.87);c.fill();
    c.restore();
  }
}

export function drawMining(c,images,t,count,sprite,glow){
  const shot=(img,z,x,y)=>c.drawImage(img,x*(1-z),y*(1-z),1600*z,900*z);
  const dt=t-impactTime('mining');
  if(t<1.03){
    shot(images.cavern,1+.29*t*t,417,500);
  }else if(dt<0){
    shot(images.mineCommand,1+.11*ease((t-1.03)/2.35),752,314);
    glow(c,1470,335,348,'#6ce5ff',.33+.16*sin(t*6));
  }else if(t<4.98){
    const kick=Math.exp(-dt*10);
    c.save();
    c.translate(21*kick*sin(dt*87),26*kick*cos(dt*65));
    shot(images.mineStrike,1.04+.47*(1-ease(dt/1.24)),1239,687);
    shards(c,dt);
    glow(c,1239,687,890,'#a6efff',kick);
    c.restore();
  }else{
    const finish=t-4.98;
    shot(images.mining,1+.32*(1-ease(finish/1.5)),810,390);
    glow(c,823,365,192,'#53caff',.25+.22*sin(finish*6));
    // 正式对局显示服务器实际发放的张数，预览使用两张。
    const f=ease((finish-.43)/.34);
    if(f){
      c.save();c.translate(1210,597);c.scale(f,f);
      c.fillStyle='#071828eb';c.strokeStyle='#b4eeff';c.lineWidth=4;
      c.beginPath();c.roundRect(-120,-57,240,114,57);c.fill();c.stroke();
      sprite(c,images['icon-ore'],-62,0,98);
      c.fillStyle='#fff';c.textBaseline='middle';c.textAlign='center';c.font='bold 56px Georgia, serif';
      c.fillText('×'+count,43,3,122);c.restore();
    }
  }
  c.save();
  for(let i=0;i<68;i++){
    const f=(i*.618+t*(.055+.024*(i%5)))%1;
    c.globalAlpha=.58*sin(f*Math.PI);
    c.fillStyle=i%4?'#b0edff':'#ffca70';
    c.beginPath();c.arc((i*177+45*sin(t+i)+60)%1600,929-f*960,1+i%4,0,2*Math.PI);c.fill();
  }
  c.restore();
  glow(c,864,438,1290,'#aeeaff',.8*Math.exp(-(((t-4.98)/.15)**2)));
  c.fillStyle='rgba(3,8,23,'+Math.max(1-ease(t/.35),clamp((t-6.72)/.28))+')';
  c.fillRect(0,0,1600,900);
}
