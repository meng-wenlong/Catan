// 另开终端运行 npm start 后执行 node test/e2e-browser.js。使用本机 Chrome 及单人调试房。
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.env.URL || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];

async function measure(page, name) {
  const stats = await page.evaluate(async () => {
    await document.fonts.ready;
    const assets = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
      .filter(e => e.name.startsWith(location.origin) && !e.name.includes('/socket.io/?'));
    return {
      paths: assets.map(e => new URL(e.name).pathname),
      bytes: assets.reduce((sum, e) => sum + e.encodedBodySize, 0),
    };
  });
  console.log(name, stats.paths.length, '个请求，响应体共', stats.bytes, '字节');
  return stats.paths;
}

// 只计棋盘画布的绘制提交，不把其他舞台或 CSS 动画计入。不同机器的计数会有波动。
async function measureIdle(page) {
  await page.mouse.move(10, 10);
  const draws = await page.locator('#board3d').evaluate(async canvas => {
    const gl = canvas.getContext('webgl2');
    const { drawElements, drawArrays } = gl;
    let calls = 0;
    gl.drawElements = (...args) => { calls++; return drawElements.apply(gl, args); };
    gl.drawArrays = (...args) => { calls++; return drawArrays.apply(gl, args); };
    try {
      await new Promise(resolve => setTimeout(resolve, 2000));
    } finally {
      gl.drawElements = drawElements;
      gl.drawArrays = drawArrays;
    }
    return calls;
  });
  console.log('棋盘静置 2 秒，WebGL 绘制调用', draws, '次');
  assert(draws > 0, '初次状态早于 3D 加载时，强盗仍应出现在棋盘上');
}

async function checkRoom(fallback) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  if (fallback) await page.route('**/vendor/three/**', route => route.abort());
  await page.goto(url + '/?dev&new');
  await page.waitForSelector('#btn-dev');
  await page.waitForLoadState('networkidle');
  const home = await measure(page, '首页');
  assert(!home.some(path => /\/vendor\/three\/|\/(piece-|die-|victory-banner)|GlowSansSC-(Regular|Bold|Heavy)/.test(path)));
  await page.fill('#home-name', '小岛主');
  await page.click('#btn-dev');
  await page.waitForSelector('#layer-buildings image.piece-img');
  if (!fallback) {
    await page.waitForSelector('#board3d.on');
    await page.waitForLoadState('networkidle');
    await measure(page, '进入城市与骑士后累计');
    assert.equal(await page.locator('#card-scene, #seven-stage canvas').count(), 0);
    await measureIdle(page);
  } else {
    assert.equal(await page.locator('#robber-piece.robber-3d').count(), 0);
    assert(await page.locator('#robber-piece image').isVisible());
  }

  // 展开说明不改变分数位置，聊天输入 h 时不打开说明。
  const scores = () => page.locator('.p-vp').evaluateAll(nodes => nodes.map(node => {
    const r = node.getBoundingClientRect();
    return [r.right, r.top, node.textContent];
  }));
  const before = await scores();
  assert.equal(before.length, 4);
  assert(before.every(([x, y]) => x === before[0][0] && x <= 1440 && y > 0 && y < 900));
  assert(await page.locator('#game-guide').isHidden());
  await page.keyboard.press('h');
  assert(await page.locator('#game-guide').isVisible());
  assert(await page.locator('#btn-build span').isVisible());
  assert.deepEqual(await scores(), before);
  await page.keyboard.press('Escape');
  assert(await page.locator('#game-guide').isHidden());
  await page.click('#btn-guide');
  await page.click('#guide-close');
  await page.click('#btn-improve');
  assert.equal(await page.locator('.imp-buy:visible').count(), 3);
  assert.equal(await page.locator('.imp-perk:visible').count(), 0);
  await page.keyboard.press('h');
  assert.equal(await page.locator('.imp-perk:visible').count(), 6);
  assert(await page.locator('#game-guide').isHidden());
  await page.click('#imp-more');
  assert.equal(await page.locator('.imp-players:visible').count(), 0);
  await page.keyboard.press('Escape');
  assert(await page.locator('#modal-improve').isHidden());
  await page.click('#log-head');
  await page.click('#chat-input');
  await page.keyboard.press('h');
  assert.equal(await page.inputValue('#chat-input'), 'h');
  assert(await page.locator('#game-guide').isHidden());
  await page.click('#log-head');

  for (const card of ['inventor', 'masterMerchant', 'warlord', 'commercialHarbor']) {
    await page.selectOption('#dev-c2', card);
    await page.click('[data-act="grantProg"]');
    await page.waitForSelector(`.prog-card img[src$="progress-${card}.webp"]`);
  }
  await page.setViewportSize({ width: 1024, height: 768 });
  assert(await page.locator('#action-buttons').evaluate(el => el.getBoundingClientRect().right <= innerWidth));
  assert(await page.locator('#card-strip').evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.selectOption('#dev-ev', fallback ? 'ship' : 'science');
  await page.click('[data-act="dice"]');
  await page.waitForSelector('#dice-stage');
  assert(!await page.locator('#roll-big').isVisible());
  await page.waitForSelector('#die3.settle');
  assert.equal(await page.locator('#die3').getAttribute('data-face'), fallback ? 'ship' : 'science');
  assert.equal(await page.locator('#die1 img').getAttribute('alt'), '4');
  assert.match(await page.locator('#die1 img').getAttribute('src'), /^data:image\/png/);
  assert.equal(await page.locator('#bdie3 use').count(), 6);
  await page.waitForSelector('.prog-card:enabled');
  await page.locator('.prog-card').first().hover();
  await page.waitForSelector('#card-preview.show');
  assert(await page.locator('#card-preview .cp-desc').evaluate(el => el.scrollHeight <= el.clientHeight));
  await page.mouse.move(10, 10);
  for (const card of ['merchant', 'inventor', 'constitution', 'alchemist', 'pillage']) {
    await page.selectOption('#dev-scene', card);
    await page.click('[data-act="scene"]');
    await page.waitForSelector('#spotlight.sp-progress.show .pa-frame canvas');
    const frame = await page.locator('#spotlight .pa-frame').boundingBox();
    assert.deepEqual(frame, { x: 0, y: 0, ...page.viewportSize() });
    await page.click('#spotlight');
    await page.waitForSelector('#spotlight', { state: 'hidden' });
  }
  if (!fallback) {
    await page.selectOption('#dev-scene', 'barbarian');
    await page.click('[data-act="scene"]');
    await page.waitForSelector('#card-scene.show.badge canvas');
    await page.click('#card-scene', { position: { x: 60, y: 60 } });
    await page.waitForSelector('#card-scene.hidden', { state: 'attached' });
  }
  await page.close();
}

// 预览与实战共用渲染器。逐张解码并跨过动作峰值，能发现缺图和绘制错误。
async function checkCutins() {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  await page.goto(url + '/cutins.html');
  const tabs = page.locator('nav button');
  await page.waitForSelector('.pa-frame');
  assert.equal(await tabs.count(), 26);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await page.locator('.pa-frame').boundingBox(), { x: 0, y: 0, ...page.viewportSize() });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const tab of await tabs.all()) {
    await page.click('#choose');
    await tab.click();
    await page.waitForSelector('.pa-frame');
    await page.locator('input[type=range]').evaluate(slider => {
      for (const t of [600, 1280, 2100, 3600]) {
        slider.value = t;
        slider.dispatchEvent(new Event('input'));
      }
    });
    assert.equal(await page.locator('output').textContent(), '3.6 / 4.2');
  }
  await page.close();
}

try {
  await checkCutins();
  await checkRoom(false);
  await checkRoom(true);
  assert.deepEqual(errors, []);
  console.log('浏览器加载、说明快捷键、记分板、手牌、掷骰、3D 演出和插画回退通过');
} finally {
  await browser.close();
}
