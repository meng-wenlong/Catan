import { chromium } from 'playwright-core';
const browser=await chromium.launch({channel:'chrome'});
try{
const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});
page.setDefaultTimeout(8000);
page.on('pageerror',console.error);
page.on('console',msg=>{if (msg.type()==='error'||msg.type()==='warning') console.log(msg.text().slice(0,220))});
await page.goto('http://127.0.0.1:3097/?dev&new');
await page.click('#btn-dev');
await page.waitForSelector('#board3d.on');
await page.selectOption('#dev-ev','science');
await page.click('[data-act="dice"]');
await page.waitForFunction(()=>window.__S.turn.state==='main');
await page.waitForTimeout(2700);
const mark=page.locator('.merchant-mark');
for(let i=0;i<2;i++){
 await page.selectOption('#dev-c2','merchant');
 await page.click('[data-act="grantProg"]');
 await page.locator('.prog-card:has(img[src$="progress-merchant.webp"])').click();
 const spots=page.locator('.hex.robber-target');
 console.log(await spots.count());
 const spot=i?spots.last():spots.first();
 const hex=await spot.getAttribute('data-hex');
 await spot.dispatchEvent('click');
 await page.waitForSelector('#spotlight.sp-progress.show .pa-frame canvas');
 console.log('before',await mark.count(),hex);
 await page.click('#spotlight');
 await page.waitForSelector('#spotlight',{state:'hidden'});
 await page.waitForSelector('.merchant-mark.merchant-3d');
 await page.waitForTimeout(1550);
 await mark.hover();
 await page.waitForSelector('#piece-loupe.show .loupe-img');
 await page.waitForTimeout(500);
 const {x,y}=await mark.boundingBox();
 console.log(x,y);
 await page.screenshot({path:'/private/tmp/merchant'+i+'.png',clip:{x:x-98,y:y-110,width:380,height:287}});
 await page.mouse.move(15,15);
}
}finally{await browser.close()}
