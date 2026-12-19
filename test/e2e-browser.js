// 另开终端运行 npm start 后执行 node test/e2e-browser.js。使用本机 Chrome 及单人调试房。
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { durationSeconds } from '../public/js/cutin-timing.js';
import { Game } from '../server/game.js';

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
  page.on('pageerror', e => { console.error(e); errors.push(e.message); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  if (fallback) await page.route('**/vendor/three/**', route => route.abort());
  // 仅测试页可重放服务端推送，复用实际 state 监听器和动画时间线。
  await page.route('**/js/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + '\nwindow.pushStateForTest = socket.listeners("state")[0];' });
  });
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
  // 实战打出军阀。状态已经激活骑士，但棋子必须等过场完全消失才开始敬礼。
  await page.click('#btn-build');
  await page.click('#btn-knight');
  await page.locator('.vertex-spot').first().click();
  await page.waitForSelector('.knight-piece.idle', { state: 'attached' });
  await page.locator('.prog-card:has(img[src$="progress-warlord.webp"])').click();
  // 观察过场加载期间的短暂节点，避免只检查 canvas 就绪后的最终画面。
  await page.evaluate(() => {
    window.cardFlashes = [];
    window.cardObserver = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        const sel = '.sp-cardimg, .fly-progcard';
        if (node.matches?.(sel) || node.querySelector?.(sel)) window.cardFlashes.push(node.className);
      }
    });
    window.cardObserver.observe(document.body, { childList: true, subtree: true });
  });
  await page.getByText('确定打出', { exact: true }).click();
  await page.waitForSelector('#spotlight.sp-progress.show .pa-frame canvas');
  assert.deepEqual(await page.evaluate(() => {
    return window.cardFlashes;
  }), []);
  assert.equal(await page.locator('.knight-piece.idle').count(), 1);
  if (fallback) await page.click('#spotlight');
  await page.waitForSelector('.knight-piece.active', { state: 'attached' });
  assert.equal(await page.locator('#spotlight.show, #spotlight.hide').count(), 0);
  for (const card of ['merchant', 'inventor', 'constitution', 'printer', 'alchemist']) {
    await page.selectOption('#dev-scene', card);
    await page.click('[data-act="scene"]');
    await page.waitForSelector('#spotlight.sp-progress.show .pa-frame canvas');
    const frame = await page.locator('#spotlight .pa-frame').boundingBox();
    assert.deepEqual(frame, { x: 0, y: 0, ...page.viewportSize() });
    await page.click('#spotlight');
    await page.waitForSelector('#spotlight', { state: 'hidden' });
  }
  assert.deepEqual(await page.evaluate(() => {
    window.cardObserver.disconnect();
    return window.cardFlashes;
  }), []);
  // 登陆在棋盘上完成，只有城市陷落才播放全屏过场。
  const ship = page.locator('.barb-ship');
  assert.equal(await ship.evaluate(el => el.classList.contains('ship-3d')), !fallback);
  assert.equal(await ship.locator('image').evaluate(el => getComputedStyle(el).opacity), fallback ? '1' : '0');
  const origin = await ship.evaluate(el => el.style.transform);
  for (const event of ['barbarian', 'pillage']) {
    await page.selectOption('#dev-scene', event);
    await page.click('[data-act="scene"]');
    await page.waitForFunction(start => document.querySelector('.barb-ship').style.transform !== start, origin);
    if (!fallback) {
      await page.waitForSelector('.barb-ship[data-ashore]');
      assert(await page.locator('#board3d.on').isVisible());
    }
    if (event === 'pillage') {
      await page.waitForSelector('#spotlight.sp-progress.show .pa-frame canvas');
      assert.deepEqual(await page.locator('#spotlight .pa-frame').boundingBox(), { x: 0, y: 0, ...page.viewportSize() });
      await ship.evaluate(el => {
        const dock = getComputedStyle(el).transform;
        window.raidSamples = [];
        function sample() {
          const st = document.querySelector('#spotlight.show, #spotlight.hide');
          if (!st) return;
          window.raidSamples.push(getComputedStyle(el).transform === dock && !el.getAnimations().length
            && (!el.classList.contains('ship-3d') || el.hasAttribute('data-ashore')));
          requestAnimationFrame(sample);
        }
        sample();
      });
      if (!fallback) await page.click('#spotlight');
      await page.waitForSelector('#spotlight', { state: 'hidden' });
      assert(await page.evaluate(() => raidSamples.length > 1 && raidSamples.every(Boolean)),
        '城市陷落及淡出期间船应停在岸边，海盗尚未回船');
    } else {
      assert.equal(await page.locator('#card-scene.show, #spotlight.show').count(), 0);
    }
    await page.waitForFunction(start => document.querySelector('.barb-ship').style.transform === start, origin);
    await ship.evaluate(async el => {
      const motion = el.getAnimations()[0];
      if (!motion || motion.transitionProperty) throw Error('未沿航线回航');
      const frames = motion.effect.getKeyframes();
      const points = [frames[0], frames[Math.floor(frames.length / 2)], frames.at(-1)]
        .map(f => new DOMMatrixReadOnly(f.transform));
      const [a, mid, b] = points;
      if (Math.hypot(mid.e - (a.e+b.e)/2, mid.f - (a.f+b.f)/2) < .05) throw Error('回航轨迹为直线');
      await motion.finished;
      await new Promise(requestAnimationFrame);
      if (el.style.transition) throw Error('回航后未恢复过渡');
    });
  }
  if (!fallback) {
    await ship.hover();
    await page.waitForSelector('#piece-loupe.show .loupe-img');
    await page.mouse.move(10, 10);
    await checkRaid(page);
  } else {
    await checkQueuedShip(page);
  }
  await page.close();
}

// 先播放上一幕，再连续推送船只前进和重绘，检查淡出、航行和黑云压城的顺序。
async function checkQueuedShip(page) {
  await page.evaluate(() => {
    const state = structuredClone(window.__S);
    const { track } = state.ck.barbarians;
    let seq = state.events.at(-1)?.seq ?? 0;
    state.ck.barbarians.pos = track - 2;
    state.events.push({ type: 'legion', player: 0, seq: ++seq });
    window.pushStateForTest(structuredClone(state));
  });
  await page.waitForSelector('#spotlight.show');
  const result = await page.evaluate(async () => {
    const ship = document.querySelector('.barb-ship');
    await Promise.all(ship.getAnimations().map(a => a.finished));
    const start = getComputedStyle(ship).transform;
    const state = structuredClone(window.__S);
    const pos = ++state.ck.barbarians.pos;
    state.events.push({ type: 'ship', pos, seq: state.events.at(-1).seq + 1 });
    window.pushStateForTest(state);
    window.pushStateForTest(structuredClone(state));
    const st = document.querySelector('#spotlight');
    st.click();
    let held = true;
    while (st.classList.contains('hide')) {
      held &&= getComputedStyle(ship).transform === start && !ship.getAnimations().length;
      await new Promise(requestAnimationFrame);
    }
    const motion = ship.getAnimations().find(a => a.transitionProperty === 'transform');
    if (!motion) return { held, moved: false };
    await motion.finished;
    const arrived = performance.now();
    const end = new DOMMatrixReadOnly(getComputedStyle(ship).transform);
    const dot = document.querySelectorAll('.barb-step')[pos - 1];
    while (!st.classList.contains('show') && performance.now() - arrived < 2000)
      await new Promise(requestAnimationFrame);
    const storm = st.textContent.includes('仅剩一格');
    st.click();
    return { held, moved: Math.hypot(end.e - dot.cx.baseVal.value, end.f - dot.cy.baseVal.value) < .001,
      storm, paused: performance.now() - arrived >= 300 };
  });
  assert.deepEqual(result, { held: true, moved: true, storm: true, paused: true });
  // 下一回合的前进已经到达，仍应完整靠岸、回港，然后才驶向第一格。
  await page.evaluate(() => {
    const state = structuredClone(window.__S);
    let seq = state.events.at(-1).seq;
    state.events.push({ type: 'ship', pos: state.ck.barbarians.track, seq: ++seq },
      { type: 'barbarian', win: true, strength: 2, defense: 3, seq: ++seq },
      { type: 'ship', pos: 1, seq: ++seq });
    state.ck.barbarians.pos = 1;
    window.pushStateForTest(state);
  });
  await page.waitForFunction(() => document.querySelector('.barb-ship').getAnimations()
    .some(a => !a.transitionProperty && a.currentTime > 100), null, { timeout: 6000 });
  const returned = await page.evaluate(async () => {
    const ship = document.querySelector('.barb-ship');
    const motion = ship.getAnimations()[0];
    window.pushStateForTest(structuredClone(window.__S));
    const port = document.querySelector('.barb-route').getPointAtLength(0);
    const end = new DOMMatrixReadOnly(motion.effect.getKeyframes().at(-1).transform);
    await motion.finished;
    await new Promise(requestAnimationFrame);
    const forward = ship.getAnimations().find(a => a.transitionProperty === 'transform');
    if (!forward) return false;
    await forward.finished;
    const dot = document.querySelector('.barb-step');
    const point = new DOMMatrixReadOnly(getComputedStyle(ship).transform);
    return Math.hypot(port.x - end.e, port.y - end.f) < .001
      && Math.hypot(point.e - dot.cx.baseVal.value, point.f - dot.cy.baseVal.value) < .001;
  });
  assert(returned, '回航期间重绘不能跳过起点或下一回合的前进');
}

// 用真实结算生成连续失城和手选城市两批推送，核对换棋子的时机。
async function checkRaid(page) {
  const game = new Game([{ name: '甲' }, { name: '乙' }], Math.random, 0, 'ck', { dev: true });
  game.devQuickStart();
  const city = Object.values(game.buildings).find(b => b.player === 0 && b.type === 'settlement');
  city.type = 'city';
  game.players[1].pieces.settlement = 0;
  const before = structuredClone(game.publicState());
  game.resolveBarbarianAttack(8);
  const waiting = structuredClone(game.publicState());
  game.chooseCityLoss(0, game.turn.pendingCityLoss[0][0]);
  const after = game.publicState();
  const result = await page.evaluate(async ([initial, ...states]) => {
    const view = await import('/js/render.js');
    const colors = ['#e34432', '#3956c4'];
    const count = () => document.querySelectorAll('#layer-buildings > g').length;
    const counts = [];
    view.updatePieces(initial, colors);
    let seq = initial.events.at(-1)?.seq || 0;
    for (const state of states) {
      const events = state.events.filter(e => e.seq > seq && ['barbarian', 'pillage'].includes(e.type));
      view.expectRaids(events);
      view.updatePieces(state, colors);
      view.updateBarbarianTrack(state.ck, 3, 0);
      counts.push(count());
      for (const ev of events) {
        await view.showRaid(ev, () => counts.push(count()));
        seq = ev.seq;
      }
      counts.push(document.querySelector('.barb-ship').hasAttribute('data-ashore'));
    }
    // 防守成功时，服务器同步休整骑士，棋盘仍须用战前的激活状态迎击。
    const board3d = await import('/js/board3d.js');
    const last = states.at(-1);
    const knight = { player: 0, level: 1, active: true };
    last.ck.knights = { 1: knight };
    view.updateCKPieces(last, colors);
    const win = { type: 'barbarian', seq: seq + 1, win: true };
    board3d.expectBoardEvents([win]);
    view.expectRaids([win]);
    knight.active = false;
    view.updateCKPieces(last, colors);
    view.updateBarbarianTrack(last.ck, 1, 1);
    await view.showRaid(win, () => counts.push('repelled'));
    return counts;
  }, [before, waiting, after]);
  assert.deepEqual(result, [4, 4, 3, true, 3, 3, false, 'repelled']);
}

// 预览与实战共用渲染器。逐张解码并跨过动作峰值，能发现缺图和绘制错误。
async function checkCutins() {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.on('pageerror', e => { console.error(e); errors.push(e.message); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  await page.goto(url + '/cutins.html');
  const tabs = page.locator('nav button');
  await page.waitForSelector('.pa-frame');
  assert.equal(await tabs.count(), 37);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await page.locator('.pa-frame').boundingBox(), { x: 0, y: 0, ...page.viewportSize() });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const tab of await tabs.all()) {
    await page.click('#choose');
    await tab.click();
    await page.waitForSelector('.pa-frame');
    const duration = durationSeconds(new URL(page.url()).hash.slice(1));
    await page.locator('input[type=range]').evaluate((slider, end) => {
      for (const t of [600, 1280, 2100, 3600, end - 600]) {
        slider.value = t;
        slider.dispatchEvent(new Event('input'));
      }
    }, duration * 1000);
    assert.equal(await page.locator('output').textContent(), (duration - .6).toFixed(1) + ' / ' + duration.toFixed(1));
    assert.equal(await page.locator('.pa-caption').evaluate(el => getComputedStyle(el).opacity), '1');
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
