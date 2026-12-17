// 吊索、滑轮、托盘都在原画的坐标系中运动。用卷入的绳长驱动轮缘。
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};

function rope(c,x,y,u,v){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
  for(const [width,color] of [[9,'#351b12'],[6,'#a25a28'],[3,'#ffcd77']]){
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
}

export function drawCrane(c,img,load,t,glow){
  const pull=smooth((t-.28)/1.03);
  const lift=smooth((t-.75)/1.81);
  // 手柄特写切到工程师全景，向右保留整段吊臂。
  const zoom=1+(1.08+.14*t)*(1-pull);
  c.save();
  c.translate(171*(1-zoom),872*(1-zoom));
  c.scale(zoom,zoom);
  c.drawImage(img,0,0,1600,900);
  glow(c,411,660,135,'#ffdb88',.64*Math.exp(-(((t-.28)/.12)**2)));

  const length=658-428*lift;
  const swing=.012*Math.sin((t-.75)*4.5)*Math.exp(-Math.max(0,t-1.6)*1.4);
  c.save();c.translate(1514,42);
  const drift=-length*Math.sin(swing);
  rope(c,33,0,drift+8,length-16);
  rope(c,-35,36,drift-8,length-16);
  c.translate(drift,length);c.rotate(swing*.2);
  c.drawImage(load,-75,-26,152,152*load.height/load.width);
  c.restore();
  c.save();c.translate(1515,43);c.rotate(-856*lift/35);
  for(let i=0;i<10;i++){
    c.rotate(Math.PI/5);
    c.fillStyle='#ffda8f';c.fillRect(31,-2,4,5);
  }
  c.restore();
  glow(c,1516,46,126,'#fff399',.7*Math.exp(-(((t-2.56)/.19)**2)));
  c.restore();
}
