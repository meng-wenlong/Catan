// 客户端主逻辑：Socket 通信、界面状态、交互与动画
import {
  initBoard, updatePieces, updateCKPieces, highlightKnights, clearHotspots,
  showVertexSpots, showEdgeSpots, showRobberSpots, showHexSpots,
  zoomAt, resetZoom, highlightProducingHexes, hexPixelPosition, vertexPixelPosition,
  updateBarbarianTrack, updateProgressDecks, deckPixelPosition, swapNumberTokens,
  attachCardInspect, expectRaids, showRaid, advanceShip,
} from './render.js';
import { initSfx, sfx } from './sfx.js';
import { initSound, duckBgm } from './sound.js';
import { isStory, durationSeconds, roadAwardScene, isChapter } from './cutin-timing.js';
import { spotlight, clearSpotlight, dismissRollReminder, spotlightBusy } from './spotlight.js';
import { ic, opt } from './icons.js';
import { playOpening as runOpening, stopOpening } from './opening.js';
import { startConfetti, stopConfetti } from './confetti.js';
import { playSevenRobber, stopSevenRobber, playChaseCinematic } from './stage3d.js';
import { loadThree } from './three-figures.js';
import { expectBoardEvents, playKnightMoveBoard, playChaseBoard, playRobberFlee, isRobberFlee } from './board3d.js';
import { playCardScene, hasCardScene, cardSceneBusy } from './card-scenes.js';
import { warmCutins, stopWarm } from './cutin-warm.js';

initSfx();
initSound();
const socket = io();
const $ = (id) => document.getElementById(id);
const mark = (id) => `<svg class="ui-mark" aria-hidden="true"><use href="/assets/opt/marks.svg#${id}"/></svg>`;

const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
const COM = ['cloth', 'coin', 'paper']; // 城市与骑士：商品
const RES_META = {
  wood: { name: '木材' },
  brick: { name: '砖块' },
  sheep: { name: '羊毛' },
  wheat: { name: '小麦' },
  ore: { name: '矿石' },
  cloth: { name: '布匹' },
  coin: { name: '铸币' },
  paper: { name: '纸张' },
};
// 当前模式下的全部牌类型
const cardList = () => (S && S.mode === 'ck' ? [...RES, ...COM] : RES);
// 行内资源/商品小图标（均用设计师插画）
const resIcon = (r) => `<img class="res-ico" src="/assets/opt/icon-${r}.webp" alt="${RES_META[r].name}">`;
// 骰面插画；红骰（ck）用 canvas 预染色的副本 —— Safari 对 img 的 CSS 滤镜链渲染不稳定
const redDieSrc = {};
function tintRedDie(img, n) {
  const tint = () => {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    ctx.globalCompositeOperation = 'multiply'; // 白色骰身→红，深色点数保持深色
    ctx.fillStyle = '#e0574a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'destination-in'; // 恢复原图的透明区域
    ctx.drawImage(img, 0, 0);
    redDieSrc[n] = c.toDataURL('image/png');
    img.src = redDieSrc[n];
    const small = $('die1');
    if (small.classList.contains('red-die') && small.firstElementChild?.alt === String(n)) setDie(small, n);
  };
  if (img.complete && img.naturalWidth) tint();
  else img.addEventListener('load', tint, { once: true });
}
const setDie = (el, n) => {
  const red = el.classList.contains('red-die') && redDieSrc[n];
  const src = red || `/assets/opt/die-${n}.webp`;
  const img = el.firstElementChild || el.appendChild(new Image());
  if (img.getAttribute('src') === src) return;
  img.alt = n;
  img.src = src;
};
const DEV_META = {
  knight: { name: '骑士', desc: '移动强盗，并从相邻的一名玩家偷 1 张牌' },
  vp: { name: '分数', desc: '胜利点数：+1 分，保留在手中计入总分' },
  roadBuilding: { name: '修路', desc: '免费建造 2 条道路' },
  yearOfPlenty: { name: '丰收', desc: '从银行任取 2 张资源' },
  monopoly: { name: '垄断', desc: '指定一种资源，收取所有对手手中的该资源' },
};
// 发展卡类型 → 插画文件名（完整卡浮层用）
const DEV_ASSET = { knight: 'knight', vp: 'vp', roadBuilding: 'road', yearOfPlenty: 'plenty', monopoly: 'monopoly' };
// 进步卡（城市与骑士）
const PROG_META = {
  merchant: { name: '商人', desc: '放在自己建筑相邻的板块上：该资源 2:1 交易，+1 分（可被他人夺走）' },
  merchantFleet: { name: '商船队', desc: '本回合内指定一种资源/商品按 2:1 与银行交易' },
  commercialHarbor: { name: '商业港', desc: '与每位对手交换：你出 1 张资源，换对方 1 张商品（随机）' },
  masterMerchant: { name: '商业大亨', desc: '从一名分数比你高的玩家手中拿走 2 张牌' },
  resourceMonopoly: { name: '资源垄断', desc: '指定一种资源，每位对手最多上缴 2 张' },
  tradeMonopoly: { name: '商品垄断', desc: '指定一种商品，每位对手上缴 1 张' },
  bishop: { name: '主教', desc: '移动强盗，并从相邻的每位玩家各偷 1 张牌' },
  deserter: { name: '逃兵', desc: '指定一名对手，由对方选一名骑士叛逃；你放置一个同级骑士（棋子不足自动降级）' },
  diplomat: { name: '外交官', desc: '移除一条「开放道路」（自己的可立即重放）' },
  intrigue: { name: '阴谋', desc: '驱逐一名位于你道路上的对手骑士' },
  saboteur: { name: '破坏者', desc: '分数不低于你的玩家全部弃一半手牌' },
  spy: { name: '间谍', desc: '偷看一名对手的进步卡，从中选取 1 张拿走' },
  warlord: { name: '军阀', desc: '免费激活你的所有骑士' },
  wedding: { name: '婚礼', desc: '分数比你高的玩家各给你 2 张牌' },
  alchemist: { name: '炼金术士', desc: '掷骰前打出：自选两个骰子的点数' },
  crane: { name: '起重机', desc: '本回合下一次城市升级少付 1 张商品' },
  engineer: { name: '工程师', desc: '免费修建一座城墙' },
  inventor: { name: '发明家', desc: '交换两块板块的数字（2/6/8/12 除外）' },
  irrigation: { name: '灌溉', desc: '每块与你建筑相邻的麦田给你 2 张小麦' },
  medicine: { name: '医学', desc: '用 2矿石 1小麦 升级一座城市' },
  mining: { name: '采矿', desc: '每块与你建筑相邻的矿山给你 2 张矿石' },
  roadBuilding: { name: '修路', desc: '免费修 2 条路' },
  smith: { name: '铁匠', desc: '免费升级 2 名骑士各一级' },
  // 分数进步卡：抽到立即亮出（不进手牌，经 vpCards 显示在拥有者界面）
  constitution: { name: '宪法', desc: '分数卡：抽到立即亮出，+1 分' },
  printer: { name: '印刷机', desc: '分数卡：抽到立即亮出，+1 分' },
};
const TRACKS = ['trade', 'politics', 'science'];
const TRACK_META = {
  trade: { name: '贸易', com: 'cloth', color: '#c9a227', perk3: '商栈：商品可 2:1 与银行交易' },
  politics: { name: '政治', com: 'coin', color: '#3a6ea5', perk3: '城堡：可将骑士升到 3 级' },
  science: { name: '科学', com: 'paper', color: '#4a8c4a', perk3: '引水渠：无产出时任选 1 张资源' },
};
// 事件骰骰面
const EVENT_FACE = {
  ship: '野蛮人船',
  trade: '贸易城门',
  politics: '政治城门',
  science: '科学城门',
};

let S = null;          // 最新游戏状态
let myIndex = -1;
let isSpectating = false;
let armed = null;      // 当前准备建造的类型
let lastSeq = 0;       // 已播放的动画事件
let boardReady = false;
let prevHand = null;
let discardSel = {};
let tradeGive = {};
let tradeGet = {};
let yopSel = {};
let bankGiveSel = null;
let bankGetSel = null;

// ---------- 通用 ----------
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 4800);
}

function send(data) { socket.emit('action', data); }

function show(screen) {
  if (screen !== 'screen-game') setGuide(false);
  for (const s of ['screen-home', 'screen-lobby', 'screen-pick', 'screen-game']) {
    $(s).classList.toggle('hidden', s !== screen);
  }
}

// 说明是本地显示偏好，不发游戏动作。聊天、中文输入法和组合快捷键保留原行为。
function setGuide(open) {
  $('screen-game').classList.toggle('guided', open);
  $('btn-guide').setAttribute('aria-pressed', String(open));
}
const toggleGuide = () => setGuide(!$('screen-game').classList.contains('guided'));
$('btn-guide').onclick = toggleGuide;
$('guide-close').onclick = () => setGuide(false);
document.addEventListener('keydown', e => {
  if (!S || $('screen-game').classList.contains('hidden') || e.repeat || e.isComposing ||
      e.ctrlKey || e.altKey || e.metaKey || e.target.isContentEditable ||
      e.target.closest?.('input, textarea, select')) return;
  if (!$('modal-improve').classList.contains('hidden')) {
    if (e.key.toLowerCase() === 'h') toggleImproveDetails();
    if (e.key === 'Escape') $('modal-improve').classList.add('hidden');
    return;
  }
  if (e.key === 'Escape') setGuide(false);
  else if (e.key.toLowerCase() === 'h' && !document.querySelector('.modal:not(.hidden), #opening')) toggleGuide();
});

// ---------- 首页 / 大厅 ----------
$('home-name').value = localStorage.getItem('catan_name') || '';

$('btn-create').onclick = () => {
  const name = $('home-name').value.trim();
  if (!name) return ($('home-error').textContent = '请输入昵称');
  localStorage.setItem('catan_name', name);
  socket.emit('createRoom', { name });
};

$('btn-join').onclick = () => {
  const name = $('home-name').value.trim();
  const code = $('home-code').value.trim().toUpperCase();
  if (!name) return ($('home-error').textContent = '请输入昵称');
  if (code.length !== 4) return ($('home-error').textContent = '房间码为 4 位字符');
  localStorage.setItem('catan_name', name);
  socket.emit('joinRoom', { code, name, token: null });
};

$('home-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-join').click(); });
$('home-spectate-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-spectate').click(); });

$('btn-spectate').onclick = () => {
  const name = $('home-name').value.trim();
  const code = $('home-spectate-code').value.trim().toUpperCase();
  if (!name) return ($('home-error').textContent = '请输入昵称');
  if (code.length !== 4) return ($('home-error').textContent = '房间码为 4 位字符');
  socket.emit('spectateRoom', { code, name });
};

// 退出观战 / 观战结束：重置本地对局状态，回到首页
function exitSpectate(msg) {
  isSpectating = false;
  boardReady = false;
  S = null;
  myRoomCode = null;
  lastSeq = 0;
  lastBoardSeq = 0;
  resetTimeline();
  resetCardScenes();
  lastLogSeq = 0;
  pendingSelf = {};
  pendingCount = {};
  $('log-list').innerHTML = '';
  stopOpening();
  show('screen-home');
  if (msg) toast(msg);
}
$('btn-spec-leave').onclick = () => {
  socket.emit('leaveSpectate');
  exitSpectate();
};

$('btn-copy').onclick = () => {
  navigator.clipboard?.writeText($('lobby-code').textContent).then(() => toast('已复制房间码'));
};

$('btn-start').onclick = () => socket.emit('startGame');

// ---------- 单人调试模式（仅 /?dev 显示入口；面板仅在 dev 房渲染） ----------
if (new URLSearchParams(location.search).has('dev')) $('btn-dev').classList.remove('hidden');
$('btn-dev').onclick = () => {
  const name = $('home-name').value.trim() || '调试';
  localStorage.setItem('catan_name', name);
  socket.emit('createDevRoom', { name });
};

let devBuilt = false;
function buildDevPanel() {
  if (devBuilt) return;
  devBuilt = true;
  const opt = (pairs) => pairs.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  const devCards = [['knight', '骑士'], ['roadBuilding', '修路'], ['yearOfPlenty', '丰收'], ['monopoly', '垄断'], ['vp', '分数']];
  const progCards = Object.entries(PROG_META).map(([k, v]) => [k, v.name]);
  const events = [['', '随机事件骰'], ['ship', '船'], ['trade', '贸易门'], ['politics', '政治门'], ['science', '科学门']];
  $('dev-panel').innerHTML = `
    <div class="dev-head">调试面板 <button id="dev-toggle" title="收起/展开">–</button></div>
    <div class="dev-body">
      <button class="dev-btn" data-act="fill">填满我的资源</button>
      <div class="dev-line"><select id="dev-c1">${opt(devCards)}</select><button class="dev-btn" data-act="grantDev">发展卡→我</button></div>
      <div class="dev-line"><select id="dev-c2">${opt(progCards)}</select><button class="dev-btn" data-act="grantProg">进步卡→我</button><button class="dev-btn" data-act="grantProgNpc" title="给上面「给」选中的电脑">→电脑</button></div>
      <div class="dev-line">骰 <input id="dev-d1" type="number" min="1" max="6" value="4"><input id="dev-d2" type="number" min="1" max="6" value="4"><select id="dev-ev">${opt(events)}</select><button class="dev-btn" data-act="dice">掷</button></div>
      <div class="dev-line">给 <select id="dev-npc"></select><select id="dev-card"></select><button class="dev-btn" data-act="give">发牌</button></div>
      <div class="dev-line">演出 <select id="dev-scene"></select><button class="dev-btn" data-act="scene">演示动画</button></div>
      <div id="dev-hands"></div>
    </div>`;
  $('dev-toggle').onclick = () => $('dev-panel').classList.toggle('collapsed');
  $('dev-panel').querySelector('.dev-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'fill') send({ type: 'devFill' });
    else if (a === 'grantDev') send({ type: 'devGrantDev', card: $('dev-c1').value });
    else if (a === 'grantProg') send({ type: 'devGrantProgress', card: $('dev-c2').value });
    else if (a === 'grantProgNpc') send({ type: 'devGrantProgress', card: $('dev-c2').value, to: +$('dev-npc').value });
    else if (a === 'dice') send({ type: 'devSetDice', d1: +$('dev-d1').value, d2: +$('dev-d2').value, eventDie: $('dev-ev').value || null });
    else if (a === 'give') send({ type: 'devGiveNPC', target: +$('dev-npc').value, card: $('dev-card').value, n: 1 });
    else if (a === 'scene') demoCardScene($('dev-scene').value);
  });
  // 演示下拉：事件与已有演出的进步卡、发展卡
  $('dev-scene').innerHTML = [
    ['firstCity', '事件·首次建造城市'], ['metroLoss', '事件·失去大都会'],
    ['barbarian', '事件·击退海盗'], ['pillage', '事件·城市被摧毁'],
    ...Object.entries(PROG_META).map(([k, v]) => [k, `进步卡·${v.name}`]),
    ...Object.entries(DEV_META).map(([k, v]) => [`dev:${k}`, `发展卡·${v.name}`]),
  ].filter(([k]) => ['barbarian', 'pillage', 'firstCity', 'metroLoss'].includes(k) || hasCardScene(k.replace(/^dev:/, ''))).map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
}

const PROG_DECK_OF = {
  trade: ['merchant', 'merchantFleet', 'commercialHarbor', 'masterMerchant', 'resourceMonopoly', 'tradeMonopoly'],
  politics: ['bishop', 'constitution', 'deserter', 'diplomat', 'intrigue', 'saboteur', 'spy', 'warlord', 'wedding'],
  science: ['alchemist', 'crane', 'engineer', 'inventor', 'irrigation', 'medicine', 'mining', 'printer', 'roadBuilding', 'smith'],
};
// 调试：不改局面，直接按当前局面拼一个假事件播放该卡的演出（受害者/宾客 = 全部其他玩家，目标地块随机挑）
function demoCardScene(key) {
  if (!key || !S) return;
  if (key === 'firstCity' || key === 'metroLoss') {
    stepSpotlight(key === 'firstCity'
      ? chapterItem(key, '首次建造城市', '#ffbc79')
      : chapterItem(key, '失去大都会', '#e27965'));
    return;
  }
  if (key === 'barbarian' || key === 'pillage') {
    const city = Object.entries(S.buildings).find(([, b]) => b.type === 'city');
    if (!S.ck || (key === 'pillage' && !city)) return toast('请在城市与骑士模式中建城后预览');
    stepRaidScene({ type: key, preview: true, win: key === 'barbarian', strength: 4, defense: key === 'barbarian' ? 4 : 2, vertex: Number(city?.[0]), player: city?.[1].player, downgraded: true });
    return;
  }
  const dev = key.startsWith('dev:');
  const card = key.replace(/^dev:/, '');
  const me = myIndex >= 0 ? myIndex : 0;
  const others = S.players.map((_, i) => i).filter((i) => i !== me);
  const hexes = S.board.hexes;
  const numbered = hexes.filter((h) => h.number && ![2, 6, 8, 12].includes(h.number));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const h1 = pick(numbered);
  const h2 = pick(numbered.filter((h) => h.id !== h1?.id));
  const land = hexes.filter((h) => h.terrain !== 'desert' && h.id !== S.robber);
  const deck = Object.keys(PROG_DECK_OF).find((d) => PROG_DECK_OF[d].includes(card)) || 'politics';
  const COMS = ['cloth', 'coin', 'paper'];
  const RES5 = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const res = card === 'tradeMonopoly' || card === 'merchantFleet' ? pick(COMS) : pick(RES5);
  const terrain = card === 'irrigation' ? 'fields' : 'mountains';
  const ev = {
    type: dev ? 'playDev' : (['constitution', 'printer'].includes(card) ? 'progressVP' : 'playProgress'), player: me, card, deck,
    victims: others, guests: others, partners: others, target: others[0] ?? me,
    owner: others[0] ?? me, victim: others[0] ?? me, level: 2,
    hex: pick(land)?.id ?? 0,
    h1: h1?.id, h2: h2?.id, n1: h1?.number, n2: h2?.number,
    res, from: Object.fromEntries(others.map((i) => [i, card === 'tradeMonopoly' ? 1 : 1 + (i % 2)])),
    r1: pick(RES5), r2: pick(RES5), d1: 1 + Math.floor(Math.random() * 6), d2: 1 + Math.floor(Math.random() * 6),
    hexes: hexes.filter((h) => h.terrain === terrain).slice(0, 3).map((h) => h.id), n: 2, levels: [1, 2, 3],
  };
  if (card === 'smith') ev.levels = [2, 3];
  animStep((done) => {
    const p = startCardScene(ev);
    if (p) p.then(done); else { toast('该卡暂无 3D 演出（或 3D 未加载）'); done(); }
  });
}

function renderDevPanel() {
  const el = $('dev-panel');
  if (!S || !S.dev) { el.classList.add('hidden'); return; }
  buildDevPanel();
  el.classList.remove('hidden');
  // NPC 下拉（排除玩家 0）与卡牌下拉
  const npcSel = $('dev-npc');
  if (npcSel.options.length !== S.players.length - 1) {
    npcSel.innerHTML = S.players.map((p, i) => (i === 0 ? '' : `<option value="${i}">${esc(p.name)}</option>`)).join('');
  }
  const cardSel = $('dev-card');
  if (!cardSel.options.length) cardSel.innerHTML = cardList().map((r) => `<option value="${r}">${RES_META[r].name}</option>`).join('');
  // 所有玩家手牌一览（含 NPC）
  const dp = S.you.devPlayers || [];
  $('dev-hands').innerHTML = dp.map((p) => {
    const cards = cardList().filter((r) => p.hand[r] > 0).map((r) => `${RES_META[r].name}${p.hand[r]}`).join(' ');
    const extra = [(p.devCards || []).length ? `发×${p.devCards.length}` : '', (p.progressCards || []).length ? `进×${p.progressCards.length}` : ''].filter(Boolean).join(' ');
    return `<div class="dev-hand"><b style="color:${p.color}">${esc(p.name)}</b>：${cards || '空'}${extra ? ` <span class="dev-dim">${extra}</span>` : ''}</div>`;
  }).join('');
}

// 非房主：退出房间
$('btn-leave').onclick = () => socket.emit('leaveRoom');

// 房主：销毁房间（3 秒内点第二次才真正执行，防误触）
let destroyArmed = null;
function resetDestroyBtn() {
  clearTimeout(destroyArmed);
  destroyArmed = null;
  $('btn-destroy').textContent = '销毁房间';
}
$('btn-destroy').onclick = () => {
  if (destroyArmed) {
    resetDestroyBtn();
    socket.emit('destroyRoom');
    return;
  }
  $('btn-destroy').textContent = '再点一次确认销毁';
  destroyArmed = setTimeout(resetDestroyBtn, 3000);
};

socket.on('leftRoom', () => {
  clearSession();
  myRoomCode = null;
  $('home-error').textContent = '';
  show('screen-home');
});

// ---------- 选颜色 / 定先手 ----------
socket.on('picking', (pk) => {
  loadThree();
  isSpectating = !!pk.spectating;
  if (isSpectating) {
    renderPickingReadOnly(pk);
    show('screen-pick');
    return;
  }
  renderPicking(pk);
  show('screen-pick');
});

socket.on('pickingCancelled', () => {
  if (isSpectating) {
    exitSpectate('房间取消了选颜色，观战结束');
    return;
  }
  if (!$('screen-pick').classList.contains('hidden')) show('screen-lobby');
});

$('pick-confirm').onclick = () => socket.emit('pickConfirm');
$('pick-cancel').onclick = () => socket.emit('pickCancel');

function renderPicking(pk) {
  myIndex = pk.you; // 顺便校正本地下标（有人退出房间后下标可能变化）
  const iAmHost = !!pk.players[pk.you]?.isHost;

  // 游戏模式（房主可切换）
  for (const [id, mode] of [['mode-base', 'base'], ['mode-ck', 'ck']]) {
    const b = $(id);
    b.classList.toggle('active', pk.mode === mode);
    b.disabled = !iAmHost;
    b.onclick = () => socket.emit('pickMode', { mode });
  }

  // 颜色格：空闲可选，自己已选的再点一次取消，别人选走的置灰并显示名字
  const box = $('pick-colors');
  box.innerHTML = '';
  pk.palette.forEach((c, ci) => {
    const owner = pk.players.find((p) => p.colorIdx === ci);
    const b = document.createElement('button');
    b.className = 'pick-swatch';
    b.style.setProperty('--sw', c.color);
    if (owner) b.classList.add(owner.index === pk.you ? 'mine' : 'taken');
    b.innerHTML = `<span class="sw-dot"></span><span class="sw-name">${owner ? esc(owner.name) : esc(c.name)}</span>`;
    b.disabled = !!(owner && owner.index !== pk.you);
    b.onclick = () => socket.emit('pickColor', { colorIdx: ci });
    box.appendChild(b);
  });

  // 玩家进度列表
  const ul = $('pick-players');
  ul.innerHTML = '';
  pk.players.forEach((p) => {
    const c = p.colorIdx === null ? null : pk.palette[p.colorIdx];
    const li = document.createElement('li');
    li.innerHTML = `<span><span class="pick-dot" style="background:${c ? c.color : 'transparent'}"></span>${esc(p.name)}${p.isHost ? ` ${ic('crown')}` : ''}${p.connected ? '' : ' <span class="conn off">离线</span>'}</span>
      <span>${c ? esc(c.name) : '<i>选择中…</i>'}</span>`;
    ul.appendChild(li);
  });

  // 起始玩家：房主可点，其他人只看
  const fbox = $('pick-first');
  fbox.innerHTML = '';
  const opts = [{ index: -1, label: '随机' }, ...pk.players.map((p) => ({ index: p.index, label: p.name }))];
  for (const o of opts) {
    const b = document.createElement('button');
    b.className = 'btn small pick-first-btn' + (pk.first === o.index ? ' active' : '');
    b.textContent = o.label;
    b.disabled = !iAmHost;
    b.onclick = () => socket.emit('pickFirst', { index: o.index });
    fbox.appendChild(b);
  }
  $('pick-first-hint').textContent = iAmHost ? '' : '由房主指定（默认随机）';

  const ready = pk.players.every((p) => p.colorIdx !== null);
  $('pick-confirm').classList.toggle('hidden', !iAmHost);
  $('pick-confirm').disabled = !ready;
  $('pick-cancel').classList.toggle('hidden', !iAmHost);
  $('pick-hint').textContent = ready
    ? (iAmHost ? '全员就绪！' : '全员就绪，等待房主开始对局…')
    : '等待所有人选好颜色…';
  $('pick-error').textContent = '';
}

// 观战者只读版的选颜色界面：所有按钮禁用，仅展示当前状态
function renderPickingReadOnly(pk) {
  myIndex = -1;
  const box = $('pick-colors');
  box.innerHTML = '';
  pk.palette.forEach((c, ci) => {
    const owner = pk.players.find((p) => p.colorIdx === ci);
    const b = document.createElement('button');
    b.className = 'pick-swatch';
    b.style.setProperty('--sw', c.color);
    if (owner) b.classList.add('taken');
    b.innerHTML = `<span class="sw-dot"></span><span class="sw-name">${owner ? esc(owner.name) : esc(c.name)}</span>`;
    b.disabled = true;
    box.appendChild(b);
  });
  const ul = $('pick-players');
  ul.innerHTML = '';
  pk.players.forEach((p) => {
    const c = p.colorIdx === null ? null : pk.palette[p.colorIdx];
    const li = document.createElement('li');
    li.innerHTML = `<span><span class="pick-dot" style="background:${c ? c.color : 'transparent'}"></span>${esc(p.name)}${p.isHost ? ` ${ic('crown')}` : ''}${p.connected ? '' : ' <span class="conn off">离线</span>'}</span>
      <span>${c ? esc(c.name) : '<i>选择中…</i>'}</span>`;
    ul.appendChild(li);
  });
  const fbox = $('pick-first');
  fbox.innerHTML = '';
  const opts = [{ index: -1, label: '随机' }, ...pk.players.map((p) => ({ index: p.index, label: p.name }))];
  for (const o of opts) {
    const b = document.createElement('button');
    b.className = 'btn small pick-first-btn' + (pk.first === o.index ? ' active' : '');
    b.textContent = o.label;
    b.disabled = true;
    fbox.appendChild(b);
  }
  $('pick-first-hint').textContent = '';
  $('pick-confirm').classList.add('hidden');
  $('pick-cancel').classList.add('hidden');
  $('pick-hint').textContent = '观战中，等待游戏开始…';
  $('pick-error').textContent = '';
}

socket.on('roomDestroyed', () => {
  clearSession();
  isSpectating = false;
  myRoomCode = null;
  $('home-error').textContent = '房间已被房主销毁';
  show('screen-home');
});

// 会话保存：sessionStorage 按标签页隔离（方便同机多开测试），localStorage 兜底（标签页误关后可恢复）
function saveSession(code, token) {
  sessionStorage.setItem('catan_token', token);
  sessionStorage.setItem('catan_code', code);
  localStorage.setItem('catan_token', token);
  localStorage.setItem('catan_code', code);
}
function loadSession() {
  return {
    token: sessionStorage.getItem('catan_token') || localStorage.getItem('catan_token'),
    code: sessionStorage.getItem('catan_code') || localStorage.getItem('catan_code'),
  };
}
function clearSession() {
  sessionStorage.removeItem('catan_token');
  sessionStorage.removeItem('catan_code');
  localStorage.removeItem('catan_token');
  localStorage.removeItem('catan_code');
}

socket.on('joined', ({ code, token, index, spectating }) => {
  autoJoining = false;
  resetDestroyBtn(); // 进入新房间时清掉上次遗留的「确认销毁」状态
  if (spectating) {
    isSpectating = true;
    myRoomCode = code;
    myIndex = -1;
    $('home-error').textContent = '';
    return; // 等待后续 state/picking 事件决定显示哪个屏幕
  }
  saveSession(code, token);
  myIndex = index;
  myRoomCode = code;
  $('home-error').textContent = '';
  show('screen-lobby');
});

socket.on('lobby', (lobby) => {
  myRoomCode = lobby.code;
  // 有人退出后下标会移动（如房主移交），以服务端下发的为准；旧版服务端无此字段时沿用本地值
  if (lobby.you !== undefined) myIndex = lobby.you;
  $('lobby-code').textContent = lobby.code;
  const ul = $('lobby-players');
  ul.innerHTML = '';
  lobby.players.forEach((p) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${esc(p.name)}${p.isHost ? ` ${ic('crown')}` : ''}</span>
      <span class="conn ${p.connected ? 'on' : 'off'}">${p.connected ? '在线' : '离线'}</span>`;
    ul.appendChild(li);
  });
  const iAmHost = !!lobby.players[myIndex]?.isHost;
  $('btn-start').classList.toggle('hidden', !iAmHost || lobby.started);
  $('btn-destroy').classList.toggle('hidden', !iAmHost || lobby.started);
  $('btn-leave').classList.toggle('hidden', iAmHost || lobby.started);
  renderOpenRooms(); // 房间码变化后刷新「其它房间」列表（排除自己）
});

// ---------- 公开房间列表 ----------
let openRoomsData = [];
let myRoomCode = null;

socket.on('openRooms', (list) => { openRoomsData = list || []; renderOpenRooms(); });

function renderOpenRooms() {
  fillRooms($('home-rooms'), $('home-rooms-list'), openRoomsData);
  // 大厅里不显示自己所在的房间
  fillRooms($('lobby-rooms'), $('lobby-rooms-list'), openRoomsData.filter((r) => r.code !== myRoomCode));
}

function fillRooms(wrap, ul, list) {
  ul.innerHTML = '';
  for (const r of list) {
    const li = document.createElement('li');
    const info = document.createElement('span');
    info.className = 'room-info';
    info.innerHTML = `<b>${esc(r.code)}</b> · ${esc(r.hostName)} 的房间`;
    const right = document.createElement('span');
    right.className = 'room-right';
    const meta = document.createElement('span');
    meta.className = 'room-meta';
    meta.textContent = `${r.count}/6 人`;
    const btn = document.createElement('button');
    btn.className = 'btn small primary';
    btn.textContent = '加入';
    btn.onclick = () => joinRoomByCode(r.code);
    right.append(meta, btn);
    li.append(info, right);
    ul.appendChild(li);
  }
  wrap.classList.toggle('hidden', list.length === 0);
}

function joinRoomByCode(code) {
  const name = $('home-name').value.trim() || localStorage.getItem('catan_name') || '';
  if (!name) {
    $('home-error').textContent = '请先输入昵称';
    $('lobby-error').textContent = '请先输入昵称';
    return;
  }
  localStorage.setItem('catan_name', name);
  socket.emit('joinRoom', { code, name, token: null });
}

socket.on('gameError', ({ msg }) => {
  // 页面加载时旧会话自动重连失败：静默清理，不打扰用户
  if (autoJoining && msg === '房间不存在') {
    autoJoining = false;
    clearSession();
    return;
  }
  autoJoining = false;
  if (!$('screen-pick').classList.contains('hidden')) {
    $('pick-error').textContent = msg;
    return;
  }
  if ($('screen-home').classList.contains('hidden')
      && $('screen-lobby').classList.contains('hidden')) {
    toast(msg);
  } else {
    $('home-error').textContent = msg;
    $('lobby-error').textContent = msg;
    // 房间失效则清掉本地会话
    if (msg === '房间不存在') {
      clearSession();
      show('screen-home');
    }
  }
});

socket.on('chat', ({ name, text }) => {
  const pi = S ? S.players.findIndex((pl) => pl.name === name) : -1;
  appendLog(`<span class="chat-msg">${esc(name)}：${esc(text)}</span>`, true, 'chat', pi >= 0 ? [pi] : []);
});

// 断线重连
// 访问 /?new 可强制以新玩家身份进入（同机多开测试用）
if (new URLSearchParams(location.search).has('new')) {
  sessionStorage.clear();
  localStorage.removeItem('catan_token');
  localStorage.removeItem('catan_code');
}

let autoJoining = false;
socket.on('connect', () => {
  socket.emit('listRooms'); // 拉取当前正在等待玩家的房间
  const { token, code } = loadSession();
  const name = localStorage.getItem('catan_name');
  if (token && code) {
    autoJoining = true;
    socket.emit('joinRoom', { code, name, token });
  }
});

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

// ---------- 游戏状态 ----------
// 掷骰后，界面结算（弃牌窗、资源牌、状态文字、各家手牌数、产出飘字…）统一等骰子动画播完再生效
let holdUntil = 0;      // 结算冻结截止时刻
let holdTimer = null;
socket.on('state', (state) => {
  // 换状态前留住旧手牌：偷牌事件不含具体牌（公开不剧透），自己偷到哪张靠新旧差推断
  const oldHand = S?.you?.hand ? { ...S.you.hand } : null;
  if (state.phase !== 'play' || state.turn.state !== 'preroll' || state.turn.count !== S?.turn.count) {
    dismissRollReminder();
  }
  S = state;
  window.__S = state; // 调试/测试用
  // 建设窗口自动结束时刻：服务端发的是剩余毫秒，按收到时刻换算成本地时间
  sbDeadlineAt = Number.isFinite(state.sbRemaining) ? Date.now() + state.sbRemaining : null;
  sbCountdownMs = state.sbCountdownMs || 5000;
  isSpectating = !!state.you.spectating;
  myIndex = state.you.index;
  if (!boardReady) {
    buildDiceCubes(state.mode === 'ck');
    initBoard($('board'), state.board, state.mode === 'ck');
    boardReady = true;
    // 首次加载/重连：不重播历史动画事件
    lastSeq = state.events.reduce((m, e) => Math.max(m, e.seq), lastSeq);
    $('board').classList.remove('board-intro'); // 上一局开场演出被打断时残留的锁定
    // 新开局（初始摆放还没人落子）：先播开场演出，给全桌一个缓冲再进入摆放
    if (state.phase === 'setup' && state.setup.pos === 0 && state.setup.awaiting === 'settlement') playOpening();
  }
  // 发明家换数字不再重建棋盘：playEvents 里的 inventor 事件播放令牌互飞动画
  show('screen-game');
  updateSpectatorUI();
  warmUpcomingCutins();

  // 本批新事件里若有掷骰：先单独播放骰子动画，随后所有结算推迟到动画结束
  const diceEvent = state.events.find((e) => e.type === 'dice' && e.seq > lastSeq);
  if (diceEvent) {
    // 冻结期内接连到来的新掷骰（电脑回合节奏快）：上一批事件此刻还没播，直接推进 lastSeq
    // 会把它们永久跳过（表现为上一家的产出不发牌）。先把它们立即入队播放——
    // 产出飞牌与新骰子的翻滚重叠没问题，时间线本身是串行的
    // 炼金术士：先演完定骰子的小剧场，骰子再翻滚（掷骰排进时间线，结算冻结到骰子落定）
    const alch = hasCardScene('alchemist') && state.events.some((e) => e.type === 'playProgress' && e.card === 'alchemist'
      && e.seq > lastSeq && e.seq < diceEvent.seq);
    // 过场还在播（或已登记待播）时，骰子同样排到它后面：否则整段翻滚都藏在遮罩底下，看不到点数
    const behindScene = alch || spotlightBusy() || cardSceneBusy() || sceneHolding();
    playEvents(diceEvent.seq - 1);
    lastSeq = diceEvent.seq;
    if (behindScene) {
      holdUntil = Date.now() + 20000; // 兜底：时间线卡住也最多冻结 20 秒
      const d = diceEvent;
      animStep((done) => {
        animateDiceRoll(d.dice[0], d.dice[1], d.eventDie);
        holdUntil = Date.now() + DICE_ROLL_MS + 900;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(applyState, DICE_ROLL_MS + 900);
        setTimeout(done, DICE_ROLL_MS);
      });
    } else {
      animateDiceRoll(diceEvent.dice[0], diceEvent.dice[1], diceEvent.eventDie);
      holdUntil = Date.now() + DICE_ROLL_MS + 900;
    }
  }

  // 新产出立即从显示数字里扣住（S 已替换：冻结期间上一批飞牌落地/兜底 flush 会重绘，
  // 若等到 applyState 才登记，这些重绘会提前泄露新数字，表现为卡片抖一下又跌回去）
  registerPendingGains(oldHand);
  registerBoardEvents();
  registerCardScenes();

  // 处于冻结窗口内则延后应用（含冻结期间到达的后续状态），否则立即应用
  const wait = holdUntil - Date.now();
  clearTimeout(holdTimer);
  if (wait > 0) holdTimer = setTimeout(applyState, wait);
  else applyState();
});

function applyState() {
  renderAll();
  playEvents(); // 剩余事件（产出/偷牌飘字、回合横幅等；骰子已单独播放）
  checkSbWindow(); // 特别建设窗口轮到自己时提醒（排在 sbStart 横幅之后）
}

// ---------- 产出结算：数字变化与飞牌动画同步 ----------
// displayed = 服务端实际值 - pending；每张飞牌落地 revealGain 一次，数字随之 +1
let pendingSelf = {};   // res -> n：自己各资源卡与手牌总数的待结算量
let pendingCount = {};  // playerIdx -> n：状态栏手牌数的待结算量（含自己）
let pendingProgSelf = 0; // 自己底栏进步卡的待结算张数（新抽的卡藏到飞牌落地）
let pendingProg = {};    // playerIdx -> n：状态栏 🎴 数的待结算量
let pendingFlushTimer = null;
let pendingWatchPolls = 0; // 看门狗连续「还在忙」的轮数，防止卡死的动画把数字永远扣住

// 在途飞牌计数：看门狗只在天上没有牌时才敢强制结清
let flightsActive = 0;
let inFlightSelf = {}; // res -> n：正飞向自己手牌的资源张数（偷牌结算避开这些名额）
function flightStarted(res = null) {
  flightsActive++;
  if (res) inFlightSelf[res] = (inFlightSelf[res] || 0) + 1;
}
function flightEnded(res = null) {
  flightsActive = Math.max(0, flightsActive - 1);
  if (res && inFlightSelf[res] > 0) inFlightSelf[res]--;
}
const hasPending = () => Object.keys(pendingSelf).length > 0 || Object.keys(pendingCount).length > 0
  || pendingProgSelf > 0 || Object.keys(pendingProg).length > 0;

// 3D 棋盘层：渲染前先告诉它本批有哪些事件要由时间线来演（骑士行军/对战、驱逐强盗、强盗逃窜），
// 渲染时这些变化先按住原样。游标独立于 lastSeq，理由同下方的产出登记
let lastBoardSeq = 0;
function registerBoardEvents() {
  const seen = Math.max(lastSeq, lastBoardSeq);
  const fresh = S.events.filter((e) => e.seq > seen);
  for (const e of fresh) lastBoardSeq = Math.max(lastBoardSeq, e.seq);
  if (fresh.length) { expectBoardEvents(fresh); expectRaids(fresh); }
}

let lastPendingSeq = 0; // 登记游标独立于 lastSeq：状态到达即登记，playEvents 稍后才推进 lastSeq
function registerPendingGains(oldHand) {
  const seen = Math.max(lastSeq, lastPendingSeq);
  let mySteals = 0;     // 本批自己偷到的手牌数
  const myGains = {};   // 本批 gain 事件里自己的进项（从手牌差里剔除，避免与偷牌重复计入）
  for (const ev of S.events) {
    if (ev.seq <= seen) continue;
    lastPendingSeq = Math.max(lastPendingSeq, ev.seq);
    if (ev.type === 'gain') {
      pendingCount[ev.player] = (pendingCount[ev.player] || 0) + ev.n;
      if (ev.player === myIndex) {
        pendingSelf[ev.res] = (pendingSelf[ev.res] || 0) + ev.n;
        myGains[ev.res] = (myGains[ev.res] || 0) + ev.n;
      }
    } else if (ev.type === 'steal') {
      if (ev.progress) { // 偷的是进步卡：扣 🎴 数，不经手牌
        pendingProg[ev.to] = (pendingProg[ev.to] || 0) + 1;
        if (ev.to === myIndex) pendingProgSelf++;
      } else {
        pendingCount[ev.to] = (pendingCount[ev.to] || 0) + 1;
        if (ev.to === myIndex) mySteals++;
      }
    } else if (ev.type === 'progress' || ev.type === 'buyDev') { // 抽进步卡 / 买发展卡：藏到发放飞牌落地再出现
      pendingProg[ev.player] = (pendingProg[ev.player] || 0) + 1;
      if (ev.player === myIndex) pendingProgSelf++;
    }
  }
  // 自己偷到的牌事件里不写明是哪张（公开事件不剧透）：用新旧手牌差推断，扣住到卡背落地再 +1
  if (mySteals > 0 && oldHand) {
    for (const r of cardList()) {
      let d = S.you.hand[r] - (oldHand[r] || 0) - (myGains[r] || 0);
      while (d > 0 && mySteals > 0) {
        pendingSelf[r] = (pendingSelf[r] || 0) + 1;
        d--;
        mySteals--;
      }
    }
  }
  if (hasPending()) armPendingWatchdog();
}

// 偷牌落地：结清一张待结算（自己偷到的即手牌差推断出的那张，触发对应资源卡 bump +1）。
// 优先挑没有在途产出飞牌的资源：避免抢走空中那张的名额、让它提前 +1
function revealSteal(to) {
  let r = null;
  if (to === myIndex) {
    const types = cardList();
    r = types.find((x) => (pendingSelf[x] || 0) > (inFlightSelf[x] || 0))
      || types.find((x) => pendingSelf[x] > 0);
  }
  revealGain(to, r);
}

// 进步卡飞牌落地：新卡此刻才出现在底栏 / 🎴 计数里
function revealProgress(player) {
  if (player === myIndex && pendingProgSelf > 0) pendingProgSelf--;
  if (pendingProg[player] > 0) pendingProg[player]--;
  if (!S) return;
  renderDevCards();
  renderPlayers();
}

// 一张牌落地：解锁 1 点数字并重绘（重绘会触发对应卡片的 bump 动画）
function revealGain(player, res) {
  if (player === myIndex && pendingSelf[res] > 0) pendingSelf[res]--;
  if (pendingCount[player] > 0) pendingCount[player]--;
  if (!S) return;
  renderHand();
  renderPlayers();
}

// 兜底看门狗：动画被打断（切后台等）时强制结清，避免数字卡在旧值。
// 与定时炸弹的区别：只在「时间线空闲 + 天上没有飞牌 + 非掷骰冻结期」才动手，
// 否则轮询等待——后续批次的演出把飞牌推迟多久都不会被提前结清（轮数有上限防卡死）。
function flushPending() {
  clearTimeout(pendingFlushTimer);
  pendingFlushTimer = null;
  if (!hasPending()) {
    pendingWatchPolls = 0;
    return;
  }
  const busy = animRunning || flightsActive > 0 || Date.now() < holdUntil;
  if (busy && pendingWatchPolls < 12) {
    pendingWatchPolls++;
    pendingFlushTimer = setTimeout(flushPending, 1500);
    return;
  }
  pendingWatchPolls = 0;
  pendingSelf = {};
  pendingCount = {};
  pendingProgSelf = 0;
  pendingProg = {};
  inFlightSelf = {};
  if (S) {
    renderHand();
    renderPlayers();
    renderDevCards();
  }
}
// pending 有增量时武装看门狗（重复武装只是顺延首查时刻）
function armPendingWatchdog() {
  pendingWatchPolls = 0;
  clearTimeout(pendingFlushTimer);
  pendingFlushTimer = setTimeout(flushPending, 6000);
}

// 房主结束本局：清空对局相关状态，回到等待大厅（后续 lobby 事件会填充大厅）
socket.on('returnToLobby', () => {
  if (isSpectating) {
    exitSpectate('游戏已结束，观战完毕');
    return;
  }
  boardReady = false;   // 下一局需重新 initBoard
  lastSeq = 0;
  lastBoardSeq = 0;
  resetTimeline();
  resetCardScenes();
  lastPendingSeq = 0;
  lastLogSeq = 0;
  firstLogSeq = 0;
  logHistoryDone = false;
  logLoading = false;
  logPlayersKey = ''; // 下一局重建玩家名染色与过滤色点
  logPlayerFilter = null;
  $('log-list').innerHTML = '';
  S = null;
  prevHand = null;
  armed = null;
  discardOpen = false;
  holdUntil = 0;
  clearTimeout(holdTimer);
  stopDiceAnim();     // 掷骰演出的 interval / 收尾定时器一并停掉
  playersKey = '';    // 下一局重建玩家卡片骨架
  pendingSelf = {};
  pendingCount = {};
  pendingProgSelf = 0;
  pendingProg = {};
  clearTimeout(pendingFlushTimer);
  lastFlightEnd = 0;
  // 还在空中的飞牌直接清场（连同其动画，避免 onfinish 迟到再结算已重置的对局）
  for (const el of document.querySelectorAll('.fly-rescard, .fly-stealcard, .fly-progcard, .fly-discard')) {
    for (const a of el.getAnimations()) a.cancel();
    el.remove();
  }
  flightsActive = 0;
  inFlightSelf = {};
  pendingWatchPolls = 0;
  victoryCelebrated = false;
  reviewMode = false;
  stopConfetti();
  $('btn-victory-back').classList.add('hidden');
  for (const m of ['modal-winner', 'modal-discard', 'modal-steal', 'modal-trade',
    'modal-yop', 'modal-monopoly', 'modal-endgame', 'modal-aqueduct',
    'modal-alchemist', 'modal-pick', 'modal-knightmenu', 'modal-improve', 'modal-settings']) {
    $(m).classList.add('hidden');
  }
  stopWarm();
  warmAllAt = 0;
  stopOpening();
  cancelProgAction();
  $('aqueduct-btns').innerHTML = '';
  show('screen-lobby');
  toast('房主已结束本局，回到等待大厅');
});

// ---------- 特别建设窗口倒计时 ----------
// 服务端在窗口无操作一段时间后自动结束；最后 sbCountdownMs 内显示秒数倒计时
let sbDeadlineAt = null;
let sbCountdownMs = 5000;
let sbLastTickSec = null;
let sbCountdownVisible = false;
// 倒计时可见时返回剩余整秒数，否则 null
function sbCountdownSec() {
  if (!S || S.phase !== 'play' || S.turn.state !== 'specialBuild' || sbDeadlineAt === null) return null;
  const left = sbDeadlineAt - Date.now();
  if (left > sbCountdownMs) return null;
  return Math.max(0, Math.ceil(left / 1000));
}
function tickSbCountdown() {
  const sec = sbCountdownSec();
  if (sec === null && !sbCountdownVisible) return;
  sbCountdownVisible = sec !== null;
  const btn = $('btn-end');
  // 其他人的窗口：秒数写进其玩家卡片的 🔨 标签，不占状态栏空间
  for (const el of playerEls) {
    const tag = el.nm.querySelector('.sb-tag');
    if (!tag) continue;
    let secEl = tag.querySelector('.sb-sec');
    if (sec === null) { if (secEl) secEl.remove(); continue; }
    if (!secEl) { secEl = document.createElement('span'); secEl.className = 'sb-sec'; tag.appendChild(secEl); }
    secEl.textContent = `· ${sec} 秒`;
  }
  if (sec === null || !mySpecialBuild()) {
    btn.classList.remove('sb-count');
    btn.style.removeProperty('--sb-left');
    sbLastTickSec = null;
    return;
  }
  // 自己的窗口：按钮文字带秒数 + 底边进度条缩短，每秒一声轻响提醒抬头
  btn.textContent = `结束建设（${sec}）`;
  btn.classList.add('sb-count');
  btn.style.setProperty('--sb-left', Math.max(0, Math.min(1, (sbDeadlineAt - Date.now()) / sbCountdownMs)));
  if (sec !== sbLastTickSec && sec > 0) sfx.click();
  sbLastTickSec = sec;
}
setInterval(tickSbCountdown, 200);
// 自己的建设窗口内任何点击都算「还在思考」：节流后通知服务端重新起表
let sbActivitySent = 0;
document.addEventListener('pointerdown', () => {
  if (!mySpecialBuild()) return;
  const now = Date.now();
  if (now - sbActivitySent < 1000) return;
  sbActivitySent = now;
  socket.emit('sbActivity');
}, true);
socket.on('sbTimer', ({ sbRemaining }) => {
  sbDeadlineAt = Number.isFinite(sbRemaining) ? Date.now() + sbRemaining : null;
});

const isMyTurn = () => S.phase === 'play' && S.turn.player === myIndex;
// 特别建设阶段（5-6 人）：当前建设窗口是否轮到我
const mySpecialBuild = () => !!S && S.phase === 'play' && S.turn.state === 'specialBuild'
  && S.turn.sb && S.turn.sb.queue[S.turn.sb.idx] === myIndex;
const isMySetup = () => S.phase === 'setup' && S.setup.current === myIndex;
const amHost = () => !!S && S.hostIndex === myIndex;

function updateSpectatorUI() {
  const hide = isSpectating;
  $('hand-cards').classList.toggle('hidden', hide);
  $('dev-cards').classList.toggle('hidden', hide);
  $('action-buttons').classList.toggle('hidden', hide);
  $('btn-end').classList.toggle('hidden', hide);
  $('bottom-bar').classList.toggle('spectating', hide);
  $('btn-spec-leave').classList.toggle('hidden', !hide);
}

function renderBoard(state) {
  const palette = state.players.map(p => p.color);
  updatePieces(state, palette);
  const actions = state.mode === 'ck' ? updateCKPieces(state, palette, onKnightClick) : null;
  renderBarbBar(state);
  return actions;
}

function renderAll() {
  if (!progressBoards.size) renderBoard(S);
  if (progAction?.card === 'smith') highlightKnights(progAction.sel); // 重渲染后重新套用选中高亮
  // 被间谍/大亨盯上时，脉冲高亮自己正被偷的那类卡
  const spyPick = S.mode === 'ck' ? S.ck?.pick : null;
  $('dev-cards').classList.toggle('being-spied', !!(spyPick && S.turn.state === 'pickProgress' && spyPick.from === myIndex));
  $('hand-cards').classList.toggle('being-spied', !!(spyPick && S.turn.state === 'pickCards' && spyPick.from === myIndex));
  renderStatus();
  renderPlayers();
  renderHand();
  renderDevCards();
  renderButtons();
  renderHotspots();
  renderLog();
  renderModals();
  renderDevPanel();
  renderTradeBanner();
}

// ---------- 野蛮人航道（画在棋盘海面上，见 render.js） ----------
function renderBarbBar(state) {
  if (state.mode !== 'ck' || state.phase === 'setup') {
    updateBarbarianTrack(null);
    updateProgressDecks(null);
    return;
  }
  const strength = Object.values(state.buildings).filter((b) => b.type === 'city').length;
  const defense = Object.values(state.ck.knights).filter((k) => k.active)
    .reduce((s, k) => s + k.level, 0);
  // 各玩家的城市数（兵力目标）与激活骑士防御贡献（悬浮明细）
  const detail = `野蛮人兵力（城市总数） ${strength}\n骑士总防御 ${defense}\n──────────\n`
    + state.players.map((p, i) => {
      const cities = Object.values(state.buildings).filter((b) => b.player === i && b.type === 'city').length;
      const def = Object.values(state.ck.knights).filter((k) => k.player === i && k.active).reduce((s, k) => s + k.level, 0);
      return `${p.name}：城市 ${cities} · 防御 ${def}`;
    }).join('\n');
  updateBarbarianTrack(state.ck, strength, defense, detail);
  // 牌堆下画自己的升级进度点；点牌堆打开升级面板（观战者只看牌堆数量）
  const mine = myIndex < 0 ? null : Object.fromEntries(TRACKS.map((t) => [t, {
    lvl: state.players[myIndex].improvements[t],
  }]));
  updateProgressDecks(state.ck.decks, () => openImproveModal(), mine);
  renderImproveModal(); // 面板开着时跟随状态刷新
}

// ---------- 城市升级面板（收纳原棋盘左列的升级轨道） ----------
// 每列一条升级轨道：等级点、解锁说明、大都会归属、购买按钮
function improveTrackData(t) {
  const canAct = (isMyTurn() && S.turn.state === 'main') || mySpecialBuild();
  // 起重机折扣只属于回合玩家本人的 main 阶段
  const craneOn = isMyTurn() && S.turn.state === 'main' && S.ck.crane;
  // 官方规则：没有城市时不能购买城市升级（已有等级保留）
  const hasCity = myIndex >= 0 && Object.values(S.buildings).some((b) => b.player === myIndex && b.type === 'city');
  const lvl = myIndex < 0 ? 0 : S.players[myIndex].improvements[t];
  const maxed = lvl >= 5;
  const cost = maxed ? 0 : Math.max(0, lvl + 1 - (craneOn ? 1 : 0));
  const have = myIndex < 0 ? 0 : S.you.hand[TRACK_META[t].com];
  const metro = S.ck.metropolis[t];
  return {
    lvl,
    maxed,
    cost,
    have,
    crane: craneOn && !maxed,
    canBuy: canAct && !maxed && hasCity && have >= cost,
    noCity: !hasCity,
    metroName: metro ? S.players[metro.player].name : null,
    metroMine: metro?.player === myIndex,
  };
}

function openImproveModal() {
  if (!S || S.mode !== 'ck' || S.phase === 'setup') return;
  setImproveDetails($('screen-game').classList.contains('guided'));
  $('modal-improve').querySelector('.improve-box').scrollTop = 0;
  renderImproveModal(true);
  $('modal-improve').classList.remove('hidden');
}

function renderImproveModal(force = false) {
  if (!force && $('modal-improve').classList.contains('hidden')) return;
  if (!S || S.mode !== 'ck' || S.phase === 'setup') {
    $('modal-improve').classList.add('hidden');
    return;
  }
  const box = $('improve-cols');
  box.innerHTML = '';
  for (const t of TRACKS) {
    const meta = TRACK_META[t];
    const d = improveTrackData(t);
    const col = document.createElement('div');
    col.className = `imp-col imp-${t}`;
    const [perk, effect] = meta.perk3.split('：');
    const commodity = RES_META[meta.com].name;
    const pips = Array.from({ length: 5 }, (_, k) => {
      const level = k + 1;
      const state = level <= d.lvl ? ' on' : level === d.lvl + 1 ? ' next' : '';
      return `<span class="imp-pip${state}">${level}</span>`;
    }).join('');
    const owner = d.metroMine ? '你' : d.metroName;
    const metro = owner ? `持有者 · ${esc(owner)}` : '尚未建造';
    col.innerHTML = `
      <div class="imp-head">
        <h3>${meta.name}</h3>
      </div>
      <div class="imp-body">
        <div class="imp-pips" aria-label="当前 ${d.lvl} 级，最高 5 级">${pips}</div>
        <div class="imp-stock">${resIcon(meta.com)}${commodity}
          <strong>${myIndex < 0 ? '' : `持有 ${d.have} 张`}</strong>
        </div>
        <div class="imp-perk${d.lvl >= 3 ? ' unlocked' : ''}">
          ${ic('star')}<b>3 级 · ${perk}</b>
          <span>${effect}</span>
        </div>
        <div class="imp-perk${d.metroMine ? ' unlocked' : ''}">
          ${ic('crown')}<b>4 级 · 大都会</b><em>+2 分</em>
          <span class="imp-owner">${metro}</span>
        </div>
        <div class="imp-players"><span>玩家等级</span></div>
      </div>`;
    const body = col.querySelector('.imp-body');
    body.querySelector('.imp-owner').title = d.metroName || '率先达到 4 级并有可用城市时获得大都会';
    const players = body.querySelector('.imp-players');
    S.players.forEach((p, i) => {
      const chip = document.createElement('span');
      chip.className = 'imp-plvl' + (i === myIndex ? ' mine' : '');
      chip.style.setProperty('--pc', p.color);
      chip.textContent = p.improvements[t];
      chip.title = `${p.name}${i === myIndex ? '（你）' : ''} · ${p.improvements[t]} 级`;
      chip.setAttribute('aria-label', chip.title);
      players.appendChild(chip);
    });
    const btn = document.createElement('button');
    btn.className = 'btn imp-buy';
    btn.disabled = !d.canBuy;
    if (d.maxed) {
      btn.classList.add('complete');
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg>已满级';
    } else {
      btn.innerHTML = `${d.crane ? ic('hammer') : ''}升至 ${d.lvl + 1} 级 <span>${resIcon(meta.com)} × ${d.cost}</span>`;
      btn.setAttribute('aria-label', `${meta.name}升至 ${d.lvl + 1} 级，花费 ${d.cost} 张${commodity}`);
      if (myIndex >= 0) btn.title = `持有 ${d.have} 张${commodity}，需要 ${d.cost} 张`;
      if (d.noCity && myIndex >= 0) btn.title = '需要至少拥有一座城市才能升级';
      else if (d.have < d.cost) btn.title = `还差 ${d.cost - d.have} 张${commodity}`;
      else if (d.crane) btn.title = '起重机已减免 1 张商品';
    }
    btn.onclick = () => send({ type: 'buyImprovement', track: t });
    body.appendChild(btn);
    box.appendChild(col);
  }
}
function setImproveDetails(expanded) {
  $('improve-cols').classList.toggle('expanded', expanded);
  $('imp-more').setAttribute('aria-expanded', String(expanded));
  $('imp-more').title = expanded ? '收起详情（H）' : '升级详情（H）';
}
function toggleImproveDetails() {
  setImproveDetails(!$('improve-cols').classList.contains('expanded'));
}
$('imp-more').onclick = toggleImproveDetails;
$('btn-improve').onclick = () => openImproveModal();

function renderStatus() {
  const cur = S.players[S.turn.player];
  let text = '';
  if (S.phase === 'setup') {
    const p = S.players[S.setup.current];
    const what = S.setup.awaiting === 'settlement'
      ? (S.setup.building === 'city' ? '城市' : '村庄') : '道路';
    text = S.setup.current === myIndex
      ? `请放置你的${what}（${S.setup.pos + 1}/${S.setup.total}）`
      : `等待 ${p.name} 放置${what}…`;
  } else if (S.phase === 'ended') {
    text = `${S.players[S.winner].name} 获胜！`;
  } else {
    const st = S.turn.state;
    if (st === 'preroll') text = isMyTurn() ? `轮到你掷骰，也可先打${S.mode === 'ck' ? '炼金术士' : '骑士卡'}` : `${cur.name} 的回合`;
    else if (st === 'discard') {
      const names = Object.keys(S.turn.pendingDiscards).map((i) => S.players[i].name).join('、');
      text = `等待弃牌：${names}`;
    } else if (st === 'robber') text = isMyTurn() ? '请点击一个板块移动强盗' : `${cur.name} 正在移动强盗…`;
    else if (st === 'steal') text = isMyTurn() ? '请选择偷取对象' : `${cur.name} 正在选择偷取对象…`;
    else if (st === 'roadbuilding') text = isMyTurn() ? `免费修路 ×${S.turn.freeRoads}` : `${cur.name} 正在修路…`;
    else if (st === 'aqueduct') {
      const names = S.ck.pendingAqueduct.map((i) => S.players[i].name).join('、');
      text = S.ck.pendingAqueduct.includes(myIndex) ? '引水渠：任选 1 张资源' : `等待 ${names} 选引水渠资源…`;
    } else if (st === 'barbarianLoss') {
      const names = S.ck.pendingCityLoss.map((i) => S.players[i].name).join('、');
      text = S.ck.pendingCityLoss.includes(myIndex)
        ? '点击你的一座城市（将被摧毁）'
        : `等待 ${names} 选择被毁城市…`;
    } else if (st === 'displace') {
      const d = S.ck.displace;
      if (d.reason === 'deserter') {
        text = d.owner === myIndex
          ? `放置获得的 ${d.level} 级骑士`
          : `等待 ${S.players[d.owner].name} 放置获得的骑士…`;
      } else {
        text = d.owner === myIndex
          ? '骑士被驱逐：点击新位置安置'
          : `等待 ${S.players[d.owner].name} 安置被驱逐的骑士…`;
      }
    } else if (st === 'deserterPick') {
      const d = S.ck.deserter;
      text = d.target === myIndex
        ? '逃兵：点击要交出的骑士'
        : `等待 ${S.players[d.target].name} 选择叛逃的骑士…`;
    } else if (st === 'metropolis') {
      const chooser = S.players[S.ck.metroPlayer] || cur;
      text = S.ck.metroPlayer === myIndex ? '请点击一座城市建立大都会' : `${chooser.name} 正在选择大都会城市…`;
    } else if (st === 'specialBuild') {
      const builder = S.players[S.turn.sb.queue[S.turn.sb.idx]];
      text = mySpecialBuild()
        ? '特别建设：轮到你'
        : `特别建设：${builder.name}`;
    } else if (st === 'pickCards') {
      text = isMyTurn()
        ? `商业大亨：拿 ${S.ck.pick.count} 张`
        : S.ck.pick.from === myIndex ? `${cur.name} 正在拿你的手牌`
          : `${cur.name} 正在拿取 ${S.players[S.ck.pick.from].name} 的手牌…`;
    } else if (st === 'pickProgress') {
      text = isMyTurn() ? '间谍：选一张进步卡'
        : S.ck.pick.from === myIndex ? `${cur.name} 正在偷你的进步卡`
          : `${cur.name} 正在查看 ${S.players[S.ck.pick.from].name} 的进步卡…`;
    } else if (st === 'wedding') {
      const names = Object.keys(S.ck.pendingGive).map((i) => S.players[i].name).join('、');
      text = S.ck.pendingGive[myIndex]
        ? `婚礼：送 ${S.ck.pendingGive[myIndex]} 张牌给 ${cur.name}`
        : `婚礼！等待 ${names} 送礼…`;
    } else if (st === 'defenderPick') {
      const names = S.ck.pendingDefenderPick.map((i) => S.players[i].name).join('、');
      text = S.ck.pendingDefenderPick.includes(myIndex)
        ? '防御并列第一：选一摞进步卡'
        : `防御成功！等待 ${names} 选择进步卡…`;
    } else if (st === 'progressDiscard') {
      const names = S.ck.pendingProgressDiscard.map((i) => S.players[i].name).join('、');
      text = S.ck.pendingProgressDiscard.includes(myIndex)
        ? '进步卡超过 4 张：放回多余的'
        : `等待 ${names} 弃回多余的进步卡…`;
    } else if (st === 'harbor') {
      const h = S.ck.harbor;
      if (h.stage === 'give') {
        text = isMyTurn() ? `商业港：给 ${S.players[h.current].name} 1 张资源` : `${cur.name} 正在商业港交换…`;
      } else {
        text = h.current === myIndex ? `商业港：给 ${cur.name} 1 张商品` : `等待 ${S.players[h.current].name} 返还商品…`;
      }
    } else text = isMyTurn() ? '你的回合' : `${cur.name} 的回合`;
  }
  const turn = S.phase === 'setup' ? '开局' : S.phase === 'ended' ? '终局' : `第 ${S.turn.count} 回合`;
  $('turn-label').textContent = (isSpectating ? '观战 · ' : '') + turn;
  $('status-text').textContent = $('guide-action').textContent = text;
  // 常规回合由操作键与当前玩家高亮传达。摆放、弃牌、选目标等仍常驻提示。
  $('status-text').classList.toggle('hidden', S.phase === 'play' && ['preroll', 'main'].includes(S.turn.state));

  // ck：第一颗是红骰（与事件骰城门配合决定进步卡派发）；setDie 依赖该类，需先设置
  $('die1').classList.toggle('red-die', S.mode === 'ck');
  $('die1').title = S.mode === 'ck' ? '红骰：掷出城门时决定谁获得进步卡' : '';
  if (S.turn.dice) {
    $('dice-box').classList.remove('hidden');
    // 骰子动画播放期间不提前显示最终点数
    if (Date.now() >= diceAnimUntil) {
      setDie($('die1'), S.turn.dice[0]);
      setDie($('die2'), S.turn.dice[1]);
      if (S.mode === 'ck' && S.ck.eventDie) setEventDie($('die3'), S.ck.eventDie);
    }
  } else if (Date.now() >= diceAnimUntil) {
    $('dice-box').classList.add('hidden');
  }
  $('die3').classList.toggle('hidden', S.mode !== 'ck');
}

function setEventDie(el, face) {
  if (el.classList.contains(`ev-${face}`)) return;
  if (el.dataset.face) el.classList.remove(`ev-${el.dataset.face}`);
  el.dataset.face = face;
  el.classList.add(`ev-${face}`);
  el.querySelector('use').setAttribute('href', `/assets/opt/marks.svg#ev-${face}`);
  el.title = EVENT_FACE[face];
  el.setAttribute('aria-label', el.title);
}

// ---------- 中央大骰子：真 3D 立方体 ----------
// 骰面布局（位置 → 点数，对面相加为 7）与事件骰布局（3 面野蛮人船 + 三色城门）
const CUBE_FACE_N = { front: 1, back: 6, right: 2, left: 5, top: 3, bottom: 4 };
const CUBE_FACE_EV = { front: 'ship', back: 'ship', right: 'politics', left: 'trade', top: 'science', bottom: 'ship' };
// 让某位置转到正前方所需的立方体姿态 [rotateX, rotateY]
const CUBE_TURN = { front: [0, 0], back: [0, 180], right: [0, -90], left: [0, 90], top: [-90, 0], bottom: [90, 0] };
const DIE_ORIENT = {};   // 点数 → 姿态
for (const [pos, n] of Object.entries(CUBE_FACE_N)) DIE_ORIENT[n] = CUBE_TURN[pos];
const EV_ORIENT = {};    // 事件面 → 姿态（重复面取最后一个位置即可）
for (const [pos, f] of Object.entries(CUBE_FACE_EV)) EV_ORIENT[f] = CUBE_TURN[pos];

function buildDiceCubes(ck) {
  for (const id of ['bdie1', 'bdie2']) {
    const red = id === 'bdie1' && ck;
    $(id).classList.toggle('red', red);
    $(id).querySelector('.cube').innerHTML = Object.entries(CUBE_FACE_N)
      .map(([pos, n]) => `<div class="face fp-${pos}"><img src="${(red && redDieSrc[n]) || `/assets/opt/die-${n}.webp`}" alt="${n}"></div>`)
      .join('');
    if (red) {
      for (const img of $(id).querySelectorAll('img')) {
        if (!redDieSrc[img.alt]) tintRedDie(img, Number(img.alt));
      }
    }
  }
  if (!ck) return;
  $('bdie3').querySelector('.cube').innerHTML = Object.entries(CUBE_FACE_EV)
    .map(([pos, f]) => `<div class="face fp-${pos} ev-${f}">${mark('ev-' + f)}</div>`)
    .join('');
}

// ---------- 掷骰物理模拟 ----------
// 不再用固定缓动曲线补间，而是先把整段运动按物理算出来：重力抛物线 + 逐次衰减的回弹、
// 每次撞桌削减角速度与水平速度、桌面滚动段用带初速度的阻尼弹簧收尾（微微越过目标面再回稳，
// 即 iOS 那种弹簧手感）。逐帧结果作为线性关键帧交给 Web Animations API 在合成线程播放，全程无断点。
// 旋转、平移、高度共用同一条进度曲线 P(t)：像真骰子一样，滚得越快转得越快，撞桌同时减速。
const DIE_PHYS = {
  g: 2600,        // 重力 px/s²（按 88px 骰子的观感调，比真实重力慢很多）
  h0: 150,        // 出手高度 px
  vUp: 260,       // 出手时微微向上的初速度 px/s（是抛，不是丢）
  e: 0.45,        // 回弹系数：每次撞桌保留的竖直速度比例
  spinLoss: 0.78, // 每次撞桌保留的角速度 / 水平速度比例
  zeta: 0.66,     // 桌面段弹簧阻尼比：<1 有轻微过冲回稳
  camY: 0.62,     // 高度映射到屏幕上移的比例（斜俯视机位）
  camZ: 650,      // 高度映射到放大的透视深度：scale = 1 + h / camZ
  dt: 1 / 60,
};

// 只算轨迹，不碰 DOM：返回逐时刻取值函数与撞桌时刻表（便于同步音效/震屏）
function simulateDie({ start, end }) {
  const { g, h0, vUp, e, spinLoss, zeta } = DIE_PHYS;
  // 竖直：h = h0 + vUp·τ − g·τ²/2 解首次落地，之后每次以 e 倍速度回弹，回弹太弱或剩余时间不够就贴桌
  const impacts = [];
  const tf = (vUp + Math.sqrt(vUp * vUp + 2 * g * h0)) / g;
  let t = start + tf;
  impacts.push({ t, v: g * tf - vUp });
  let vr = impacts[0].v * e;
  while (vr > 80 && t + 2 * vr / g < end - 0.4) {
    t += 2 * vr / g;
    impacts.push({ t, v: vr });
    vr *= e;
  }
  const tL = t; // 最后一次触桌，之后进入桌面滚动段
  const heightAt = (tt) => {
    if (tt <= start) return h0;
    if (tt >= tL) return 0;
    let base = h0, u = vUp, t0 = start;
    for (const im of impacts) {
      if (tt < im.t) break;
      base = 0; u = im.v * e; t0 = im.t;
    }
    const tau = tt - t0;
    return Math.max(0, base + u * tau - g * tau * tau / 2);
  };
  // 进度剖面：飞行段匀速（空中无外力），每次撞桌 ×spinLoss，桌面段弹簧
  const segs = [];
  let w = 1, acc = 0, prev = start;
  for (const im of impacts) {
    segs.push({ from: prev, to: im.t, w });
    acc += w * (im.t - prev);
    prev = im.t;
    w *= spinLoss;
  }
  const D = Math.max(0.2, end - tL);
  const wn = 5.9 / D;                          // 自然频率：保证在 D 内收敛
  const wd = wn * Math.sqrt(1 - zeta * zeta);
  const v0 = w;                                // 进入桌面段的速度（连续，不跳变）
  const E = 2 * zeta * v0 / wn * 0.75;         // 桌面段剩余行程：取得让它从一开始就在减速
  const total = acc + E;
  const B = (v0 - zeta * wn * E) / wd;
  const progressAt = (tt) => {
    if (tt <= start) return 0;
    let s = 0;
    if (tt < tL) {
      for (const sg of segs) {
        if (tt >= sg.to) s += sg.w * (sg.to - sg.from);
        else { s += sg.w * (tt - sg.from); break; }
      }
    } else {
      const tau = tt - tL;
      s = acc + E + Math.exp(-zeta * wn * tau) * (-E * Math.cos(wd * tau) + B * Math.sin(wd * tau));
    }
    return s / total;
  };
  return { impacts, tL, heightAt, progressAt, vMax: impacts[0].v };
}

// 抛掷一颗立方体：从画面左侧抛入，弹跳着滚到自己的位置，最终停在目标面。
// [fx, fy] 目标姿态；start/end 出手与静止时刻（秒）；dist 水平行程 px；onImpact(k, v) 每次撞桌回调。
// 返回音效用的事件表 [{ t, v }]（v 为 0-1 的强度）。
// 落定回调用 setTimeout 而非 anim.onfinish：页面不可见时 finish 事件会被无限推迟，回来后动画状态就错了
const dieTimers = new WeakMap();
function throwDie(el, [fx, fy], { start, end, dist, yOff = 0, lane = 0, onImpact }) {
  const body = el.querySelector('.body');
  const cube = el.querySelector('.cube');
  const shadow = el.querySelector('.shadow');
  const ring = el.querySelector('.ring');
  for (const n of [body, cube, shadow, ring]) n.getAnimations().forEach((a) => a.cancel());
  for (const id of dieTimers.get(el) || []) clearTimeout(id);
  const timers = [];
  dieTimers.set(el, timers);
  const { g, camY, camZ, dt } = DIE_PHYS;
  const sim = simulateDie({ start, end });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 目标姿态 + 整圈数：Y 轴（前进方向的滚动轴）转得最多，X/Z 轴少量翻滚增加随机感
  const rnd = (a, b) => a + Math.random() * (b - a);
  const faces = [...cube.querySelectorAll('.face')];
  const shadeFrames = faces.map(() => []);
  for (const face of faces) face.getAnimations().forEach(a => a.cancel());
  const ax0 = rnd(0, 360), ay0 = rnd(0, 360), az0 = Math.sign(Math.random() - 0.5) * rnd(200, 420);
  const axEnd = fx + (Math.random() < 0.5 ? -1 : 1) * 360 * (1 + Math.floor(Math.random() * 2));
  const ayEnd = fy + 360 * (2 + Math.floor(Math.random() * 2));
  const spinMax = Math.max(Math.abs(axEnd - ax0), Math.abs(ayEnd - ay0));
  const bodyKf = [], cubeKf = [], shadowKf = [];
  const hits = [];
  const n = Math.ceil(end / dt);
  let lastEdge = -1, prevS = 0;
  for (let i = 0; i <= n; i++) {
    const tt = Math.min(end, i * dt);
    const off = tt / end;
    const s = i === n ? 1 : sim.progressAt(tt);
    const h = sim.heightAt(tt);
    const x = -dist * (1 - Math.min(1, s)); // 平移不参与末段的过冲回摆（骰子不会倒滑），只有旋转会
    const y = yOff + lane * (1 - Math.min(1, s) ** 3); // 各走各的航道，临到位才收拢成一排，空中不叠成一团
    // 撞桌压扁：强度随撞击速度，0.13s 内压扁→回弹（横向略微鼓出，体积感）
    let sq = 0;
    for (const im of sim.impacts) {
      const p = (tt - im.t) / 0.13;
      if (p >= 0 && p < 1) sq = Math.max(sq, Math.min(0.24, im.v / 4200) * Math.sin(Math.PI * p));
    }
    const sc = 1 + h / camZ;
    const op = Math.min(1, Math.max(0, (tt - start) / 0.08));
    bodyKf.push({
      offset: off, opacity: op,
      transform: `translate(${x.toFixed(1)}px, ${(y - h * camY).toFixed(1)}px) scale(${(sc * (1 + sq * 0.55)).toFixed(4)}, ${(sc * (1 - sq)).toFixed(4)})`,
    });
    const rz = az0 * (1 - s); // 落定时回正，让结果面平行于屏幕
    const rx = ax0 + (axEnd - ax0) * s;
    const ry = ay0 + (ayEnd - ay0) * s;
    cubeKf.push({
      offset: off,
      transform: `rotateZ(${rz}deg) rotateX(${rx}deg) rotateY(${ry}deg)`,
    });
    // 左上方固定光源在骰子局部坐标中的方向。六个面按建模顺序成对取反。
    if (i % 4 === 0 || i === n) {
      const orientation = new DOMMatrix().rotateAxisAngle(0, 0, 1, rz).rotateAxisAngle(1, 0, 0, rx).rotateAxisAngle(0, 1, 0, ry);
      const light = orientation.inverse().transformPoint({ x: -0.38, y: -0.68, z: 0.62, w: 0 });
      [light.z, -light.z, light.x, -light.x, -light.y, light.y].forEach((dot, j) => {
        shadeFrames[j].push({ offset: off, filter: `brightness(${(0.57 + 0.52 * Math.max(0, dot)).toFixed(3)})` });
      });
    }
    // 投影留在桌面：骰子越高影子越大越淡（软光源），落定时最实
    shadowKf.push({
      offset: off, opacity: op * 0.62 * Math.max(0.08, 1 - h / 230),
      transform: `translate(${(x + 7 + h * 0.2).toFixed(1)}px, ${(y + 8 + h * 0.05).toFixed(1)}px) scale(${(1 + h / 420 + sq * 0.5).toFixed(3)}, ${(1 + h / 700).toFixed(3)})`,
    });
    // 桌面段每翻过一条棱（累计转过 90°）记一声轻响，越慢越轻；过冲回摆不算
    if (tt >= sim.tL && s > prevS) {
      const edge = Math.floor(spinMax * s / 90);
      if (edge !== lastEdge) {
        if (lastEdge >= 0) hits.push({ t: tt, v: Math.min(0.28, ((s - prevS) / dt) * 0.35) });
        lastEdge = edge;
      }
    }
    prevS = s;
  }
  const opts = { duration: reduced ? 1 : end * 1000, easing: 'linear', fill: 'forwards' };
  body.animate(bodyKf, opts);
  cube.animate(cubeKf, opts);
  faces.forEach((face, j) => face.animate(shadeFrames[j], opts));
  shadow.animate(shadowKf, opts);
  sim.impacts.forEach((im, k) => {
    const v = im.v / sim.vMax;
    hits.push({ t: im.t, v: 0.3 + 0.7 * v });
    if (!reduced && v > 0.3) {
      // 冲击环跟着骰子当时的位置扩散
      const p = Math.min(1, sim.progressAt(im.t));
      const x = -dist * (1 - p), y = yOff + lane * (1 - p ** 3);
      ring.animate([
        { transform: `translate(${x}px, ${y}px) scale(.72)`, opacity: 0.95 * v },
        { transform: `translate(${x}px, ${y}px) scale(1.55)`, opacity: 0 },
      ], { duration: 420, delay: im.t * 1000, easing: 'ease-out', fill: 'backwards' });
    }
    if (onImpact) timers.push(setTimeout(() => onImpact(k, v), im.t * 1000));
  });
  hits.sort((a, b) => a.t - b.t);
  return hits;
}

let prevStats = [];   // 每家上次显示的 分数/手牌/卡数，用于变化时的弹跳反馈

// 元素持久化后不能再靠「新建元素」触发一次性动画：先摘类、强制重排、再挂回去
function replayAnim(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// ---------- 玩家面板 ----------
// 卡片持久化：整块重建会把正在播的 bump / stat-pop / turn-flash 直接掐掉
// （产出时每张飞牌落地都会重绘一次，重建的话弹跳只能播到三分之一），
// 因此只在人数 / 名字 / 配色 / 模式变化时重建骨架，平时逐字段差量更新。
let playerEls = [];
let playersKey = '';

function buildPlayerCards() {
  const panel = $('players-panel');
  panel.innerHTML = '';
  const ckMode = S.mode === 'ck';
  $('guide-title').textContent = `${ckMode ? '城市与骑士' : '基础版'} · ${S.winGoal} 分获胜`;
  $('guide-stats').innerHTML = `${mark('cards')} 手牌数　${mark('progress')} ${ckMode ? '进步' : '发展'}卡数`;
  $('guide-tracks').innerHTML = ckMode
    ? '等级　' + TRACKS.map(t => `<span class="level-${t}">${mark('ev-' + t)} ${TRACK_META[t].name}</span>`).join('　')
    : '⚔️ 表示已打出的骑士数。';
  playerEls = S.players.map((p, i) => {
    const div = document.createElement('div');
    div.className = 'player-card';
    div.id = `player-card-${i}`;
    div.style.setProperty('--pc', p.color);
    div.innerHTML = `
      <div class="p-top">
        <span class="p-ava"></span>
        <span class="p-nm"></span>
        <span class="p-vp" title="胜利分"><b></b><small>分</small></span>
      </div>
      <div class="p-stats">
        <span class="p-hand" title="手牌">${mark('cards')} <span></span></span>
        <span class="p-dev" title="${ckMode ? '进步卡' : '发展卡'}">${mark('progress')} <span></span></span>
        ${ckMode ? TRACKS.map(t => `<span class="level-${t}" title="${TRACK_META[t].name}升级等级">${mark('ev-' + t)} <b></b></span>`).join('')
          : '<span class="p-army" title="已出骑士">⚔️ <span></span></span>'}
      </div>
      <div class="p-badges hidden"></div>`;
    panel.appendChild(div);
    return {
      div,
      nm: div.querySelector('.p-nm'),
      vp: div.querySelector('.p-vp b'),
      hand: div.querySelector('.p-hand span'),
      dev: div.querySelector('.p-dev span'),
      badges: div.querySelector('.p-badges'),
      army: div.querySelector('.p-army span'),
      levels: div.querySelectorAll('.p-stats b'),
      cache: {},
    };
  });
}

function renderPlayers() {
  const ckMode = S.mode === 'ck';
  const key = `${S.mode}|${S.players.map((p) => `${p.name}${p.color}`).join('|')}`;
  if (key !== playersKey) {
    playersKey = key;
    buildPlayerCards();
    prevStats = S.players.map(() => null);
  }
  if (prevStats.length !== S.players.length) prevStats = S.players.map(() => null);
  // 特别建设阶段（5-6 人）：当前建设窗口的玩家卡片高亮 + 🔨 角标
  const sbBuilder = S.phase === 'play' && S.turn.state === 'specialBuild' && S.turn.sb
    ? S.turn.sb.queue[S.turn.sb.idx] : -1;
  S.players.forEach((p, i) => {
    const el = playerEls[i];
    const c = el.cache;
    const active = (S.phase === 'setup' ? S.setup.current : S.turn.player) === i && S.phase !== 'ended';
    el.div.classList.toggle('active', active);
    el.div.classList.toggle('sb-builder', sbBuilder === i);
    el.div.classList.toggle('aqueduct-pending', ckMode && S.turn.state === 'aqueduct' && !!S.ck?.pendingAqueduct?.includes(i));

    const nm = `<span class="p-name">${esc(p.name)}</span>${i === myIndex ? '<small>（我）</small>' : ''}${sbBuilder === i ? ` <span class="sb-tag">${ic('hammer')}建设中</span>` : ''}${p.connected ? '' : ' <span class="offline">离线</span>'}`;
    if (nm !== c.nm) { el.nm.innerHTML = nm; c.nm = nm; }

    const vp = i === myIndex ? S.you.vpTotal : p.vp;
    const hand = p.handCount - (pendingCount[i] || 0);
    const dev = p.devCount - (pendingProg[i] || 0);
    if (String(vp) !== el.vp.textContent) el.vp.textContent = vp;
    const handTxt = String(hand);
    if (handTxt !== el.hand.textContent) el.hand.textContent = handTxt;
    const devTxt = String(dev);
    if (devTxt !== el.dev.textContent) el.dev.textContent = devTxt;

    if (el.army && el.army.textContent !== String(p.knightsPlayed)) el.army.textContent = p.knightsPlayed;
    el.levels.forEach((node, k) => {
      const value = p.improvements[TRACKS[k]];
      if (node.textContent !== String(value)) node.textContent = value;
    });

    const badges = [];
    if (S.awards.longestRoad?.player === i) badges.push(`<span class="badge">${ic('road')}最长道路</span>`);
    if (!ckMode && S.awards.largestArmy?.player === i) badges.push(`<span class="badge">${ic('swords')}最大军队</span>`);
    if (ckMode) {
      for (const t of TRACKS) {
        if (S.ck.metropolis[t]?.player === i) badges.push(`<span class="badge">${mark('crown')} ${TRACK_META[t].name}大都会</span>`);
      }
      if (S.ck.merchant?.player === i) badges.push(`<span class="badge">${opt('merchant')}商人</span>`);
      if (p.defenderVP > 0) badges.push(`<span class="badge">${ic('medal')}守护者×${p.defenderVP}</span>`);
    }
    const bHtml = badges.join('');
    if (bHtml !== c.badges) {
      el.badges.innerHTML = bHtml;
      el.badges.classList.toggle('hidden', !badges.length);
      c.badges = bHtml;
    }

    // 数值变化时弹一下（元素不再重建，改为重启动画）
    const prev = prevStats[i];
    if (prev) {
      if (vp !== prev.vp) replayAnim(el.vp, 'stat-pop');
      if (hand !== prev.hand) replayAnim(el.hand, 'stat-pop-sm');
      if (dev !== prev.dev) replayAnim(el.dev, 'stat-pop-sm');
    }
    prevStats[i] = { vp, hand, dev };
  });
}

// ---------- 手牌区 ----------
// 同样持久化：牌数固定（模式决定），重建会掐掉上一张飞牌落地的 bump
let handEls = new Map();
let handKey = '';

function renderHand() {
  const wrap = $('hand-cards');
  // 显示值 = 实际值 - 待结算产出（飞牌落地时逐张 +1）
  const displayed = (r) => S.you.hand[r] - (pendingSelf[r] || 0);
  const types = cardList();
  // 手牌数 / 弃牌上限（掷 7）
  const total = types.reduce((s, r) => s + displayed(r), 0);
  const limit = S.you.handLimit ?? 7;
  const hc = $('hand-count');
  if (hc) {
    const count = `${total} / ${limit}`;
    if (hc.lastElementChild.textContent !== count) hc.lastElementChild.textContent = count;
    hc.title = `手牌 ${total} 张 · 掷 7 弃牌上限 ${limit}（超过则弃一半）`;
    hc.classList.toggle('over', total > limit);
  }
  const key = types.join(',');
  if (key !== handKey) {
    handKey = key;
    handEls = new Map();
    wrap.innerHTML = '';
    for (const r of types) {
      const div = document.createElement('div');
      div.className = `res-card res-${r}`;
      // 资源与商品卡面都是插画（CSS 背景图）
      div.innerHTML = `<span class="res-name">${RES_META[r].name}</span><span class="cnt"></span>`;
      attachCardInspect(div, () => ({
        img: `/assets/opt/resource-${r}.webp`,
        name: RES_META[r].name,
        sub: `×${S.you.hand[r]} · 银行汇率 ${S.you.rates[r]}:1`,
      }));
      wrap.appendChild(div);
      handEls.set(r, { div, cnt: div.querySelector('.cnt') });
    }
  }
  const shown = {};
  for (const r of types) {
    const n = displayed(r);
    shown[r] = n;
    const { div, cnt } = handEls.get(r);
    if (cnt.textContent !== String(n)) cnt.textContent = n;
    const title = `${RES_META[r].name} ×${n}（银行汇率 ${S.you.rates[r]}:1）`;
    if (div.title !== title) div.title = title;
    if (prevHand && n > (prevHand[r] || 0)) replayAnim(div, 'bump');
  }
  prevHand = shown; // 记录的是显示值：每次 reveal 后重绘都会正确触发 bump
}

let devCardsKey = '';
function renderDevCards() {
  // 对手行动、资源飞入等不影响自己的卡牌时，保留原有按钮、插画与悬停状态。
  const key = JSON.stringify([S.mode, isMyTurn(), S.turn.state, S.turn.devPlayed, pendingProgSelf,
    S.mode === 'ck' ? S.you.progressCards : S.you.devCards, S.you.vpCards]);
  if (key === devCardsKey) return;
  devCardsKey = key;
  const wrap = $('dev-cards');
  wrap.innerHTML = '';
  if (S.mode === 'ck') {
    renderProgressCards(wrap);
    return;
  }
  const groups = {};
  // 刚买的卡藏到发放飞牌落地再出现（devCards 按购买顺序追加，末尾 pendingProgSelf 张即在途的）
  const cards = pendingProgSelf > 0 ? S.you.devCards.slice(0, -pendingProgSelf) : S.you.devCards;
  for (const c of cards) {
    if (c.played) continue;
    if (!groups[c.type]) groups[c.type] = { total: 0, playable: 0 };
    groups[c.type].total++;
    if (c.playable) groups[c.type].playable++;
  }
  for (const [type, g] of Object.entries(groups)) {
    const btn = document.createElement('button');
    btn.className = `dev-card t-${type}`;
    btn.innerHTML = `<small>${DEV_META[type].name}${g.total > 1 ? `×${g.total}` : ''}</small>`;
    const canPlay = g.playable > 0 && isMyTurn() && !S.turn.devPlayed
      && (type === 'knight'
        ? ['preroll', 'main'].includes(S.turn.state)
        : S.turn.state === 'main');
    btn.disabled = !canPlay || type === 'vp';
    if (type === 'vp') btn.title = '分数卡：保留在手中，计入总分';
    btn.onclick = () => playDevCard(type);
    attachCardInspect(btn, () => ({
      img: `/assets/opt/dev-${DEV_ASSET[type]}.webp`,
      name: `${DEV_META[type].name}${g.total > 1 ? ` ×${g.total}` : ''}`,
      desc: DEV_META[type].desc,
      boxed: true,
    }));
    wrap.appendChild(btn);
  }
}

function playDevCard(type) {
  if (type === 'yearOfPlenty') {
    yopSel = {};
    renderYopPickers();
    $('modal-yop').classList.remove('hidden');
  } else if (type === 'monopoly') {
    renderMonopolyButtons();
    $('modal-monopoly').classList.remove('hidden');
  } else {
    send({ type: 'playDev', card: type });
  }
}

// ---------- 进步卡（城市与骑士） ----------
function renderProgressCards(wrap) {
  const groups = {};
  // 待结算的新卡（在数组末尾）藏到发放飞牌落地：revealProgress 逐张放出
  const shownCards = pendingProgSelf > 0 ? S.you.progressCards.slice(0, -pendingProgSelf) : S.you.progressCards;
  for (const c of shownCards) {
    const key = c.type;
    if (!groups[key]) groups[key] = { deck: c.deck, n: 0 };
    groups[key].n++;
  }
  for (const [type, g] of Object.entries(groups)) {
    const btn = document.createElement('button');
    btn.className = `dev-card prog-card prog-${g.deck}`;
    btn.setAttribute('aria-label', `${PROG_META[type].name}，${g.n} 张`);
    btn.innerHTML = `<img src="/assets/opt/progress-${type}.webp" alt=""><small>${PROG_META[type].name}${g.n > 1 ? `×${g.n}` : ''}</small>`;
    btn.title = PROG_META[type].name;
    const st = S.turn.state;
    const canPlay = isMyTurn() && (type === 'alchemist' ? st === 'preroll' : st === 'main');
    btn.disabled = !canPlay;
    btn.onclick = () => playProgressCard(type);
    attachCardInspect(btn, () => ({
      img: `/assets/opt/progress-${type}.webp`,
      name: `${PROG_META[type].name}${g.n > 1 ? ` ×${g.n}` : ''}`,
      desc: PROG_META[type].desc,
      boxed: true,
    }));
    wrap.appendChild(btn);
  }
  // 分数进步卡（宪法/印刷机）：已亮出、计入总分，作为卡显示在自己界面
  for (const type of (S.you.vpCards || [])) {
    const btn = document.createElement('button');
    btn.className = 'dev-card prog-card vp-card';
    btn.setAttribute('aria-label', `${PROG_META[type].name}，1 分`);
    btn.disabled = true;
    btn.innerHTML = `<img src="/assets/opt/progress-${type}.webp" alt=""><small>${mark('crown')} ${PROG_META[type].name}</small>`;
    btn.title = `${PROG_META[type].name}：分数卡，已亮出 +1 分`;
    attachCardInspect(btn, () => ({
      img: `/assets/opt/progress-${type}.webp`,
      name: `${PROG_META[type].name}（+1 分）`,
      desc: PROG_META[type].desc,
      boxed: true,
    }));
    wrap.appendChild(btn);
  }
}

const sendProg = (card, payload = {}) => send({ type: 'playProgress', card, payload });

// 打出前二次确认，防止误触立即生效的卡效
function confirmProg(msg, onYes) {
  openPickModal(msg, [{ label: '确定打出', onPick: onYes }]); // 取消走弹窗自带的关闭按钮
}

function playProgressCard(type) {
  cancelProgAction();
  switch (type) {
    // 无目标、立即生效 —— 打出前确认，防误触
    case 'warlord': case 'crane': case 'irrigation': case 'mining':
    case 'commercialHarbor': case 'wedding': case 'saboteur': case 'roadBuilding':
      confirmProg(`打出「${PROG_META[type].name}」？`, () => sendProg(type));
      break;
    // 选一种牌
    case 'merchantFleet':
      openPickModal('商船队：选择 2:1 的牌', cardList().map(cardOption((r) => sendProg(type, { res: r }))));
      break;
    case 'resourceMonopoly':
      openPickModal('资源垄断：选择资源', RES.map(cardOption((r) => sendProg(type, { res: r }))));
      break;
    case 'tradeMonopoly':
      openPickModal('商品垄断：选择商品', COM.map(cardOption((r) => sendProg(type, { res: r }))));
      break;
    // 选一名玩家
    case 'spy': {
      const opts = S.players.map((p, i) => ({ i, p })).filter(({ i, p }) => i !== myIndex && p.devCount > 0)
        .map(({ i, p }) => ({ label: `${p.name}（${p.devCount} 张进步卡）`, onPick: () => sendProg(type, { target: i }) }));
      if (opts.length === 0) return toast('没有持有进步卡的对手');
      openPickModal('间谍：选择目标', opts);
      break;
    }
    case 'masterMerchant': {
      const myVp = S.you.vpTotal;
      const opts = S.players.map((p, i) => ({ i, p })).filter(({ i, p }) => i !== myIndex && p.vp > myVp)
        .map(({ i, p }) => ({ label: `${p.name}（${p.vp} 分，${p.handCount} 张手牌）`, onPick: () => sendProg(type, { target: i }) }));
      if (opts.length === 0) return toast('没有分数比你高的玩家');
      openPickModal('商业大亨：选择目标', opts);
      break;
    }
    // 棋盘交互
    case 'bishop':
      startProgAction(type, '主教：点击强盗的新位置');
      break;
    case 'merchant':
      if (!(S.you.hints.merchantHexes || []).length) return toast('没有可放置商人的板块');
      startProgAction(type, '商人：点击自己建筑相邻的板块');
      break;
    case 'inventor':
      startProgAction(type, '发明家：点击第一块板块（数字 3/4/5/9/10/11）');
      break;
    case 'medicine': {
      const mine = Object.keys(S.buildings).filter((v) => S.buildings[v].player === myIndex && S.buildings[v].type === 'settlement');
      if (mine.length === 0) return toast('没有可升级的村庄');
      startProgAction(type, '医学：点击要升级的村庄（2矿 1麦）');
      break;
    }
    case 'engineer':
      if (!(S.you.hints.wallSpots || []).length) return toast('没有可修城墙的城市');
      startProgAction(type, '工程师：点击要修城墙的城市');
      break;
    case 'diplomat':
      if (!(S.you.hints.openRoads || []).length) return toast('场上没有开放道路');
      startProgAction(type, '外交官：点击要移除的开放道路');
      break;
    case 'intrigue':
      if (!(S.you.hints.intrigueKnights || []).length) return toast('你的道路上没有对手骑士');
      startProgAction(type, '阴谋：点击你道路上的对手骑士');
      break;
    case 'deserter': {
      const targets = S.players.map((_, i) => i).filter((i) => i !== myIndex
        && Object.values(S.ck.knights).some((k) => k.player === i));
      if (!targets.length) return toast('对手没有骑士');
      openPickModal('逃兵：指定一名对手', targets.map((i) => ({
        label: `${esc(S.players[i].name)}（${Object.values(S.ck.knights).filter((k) => k.player === i).length} 名骑士）`,
        onPick: () => confirmProg(`确定对 ${S.players[i].name} 使用逃兵？`, () => sendProg('deserter', { target: i })),
      })));
      break;
    }
    case 'smith': {
      const upgradable = Object.entries(S.you.hints.myKnights || {}).filter(([, k]) => k.upgrade);
      if (upgradable.length === 0) return toast('没有可升级的骑士');
      startProgAction(type, '铁匠：点击 1-2 名自己的骑士，然后确认', { confirm: true });
      break;
    }
    case 'alchemist':
      openAlchemist();
      break;
    default:
      break;
  }
}

// 多步进步卡的客户端状态机：{card, step, data, confirm}
let progAction = null;
function startProgAction(card, tip, opts = {}) {
  progAction = { card, step: 0, data: {}, sel: [], ...opts };
  $('prog-banner-text').textContent = tip;
  $('prog-confirm').classList.toggle('hidden', !opts.confirm);
  $('prog-confirm').disabled = true;
  $('prog-banner').classList.remove('hidden');
  renderHotspots();
}
function cancelProgAction() {
  progAction = null;
  $('prog-banner').classList.add('hidden');
  highlightKnights([]);
  if (S) renderHotspots();
}
$('prog-cancel').onclick = () => cancelProgAction();
$('prog-confirm').onclick = () => {
  if (progAction?.card === 'smith' && progAction.sel.length >= 1) {
    const vs = [...progAction.sel];
    cancelProgAction();
    sendProg('smith', { vertices: vs });
  }
};

// 通用选择弹窗（进步卡：选牌 / 选玩家）；forced 时不可取消（必须选）
function openPickModal(title, options, { forced = false } = {}) {
  $('pick-modal-title').textContent = title;
  const box = $('pick-modal-btns');
  box.innerHTML = '';
  for (const o of options) {
    const b = document.createElement('button');
    if (o.img || o.desc) {
      // 富卡片选项：卡面缩略图 + 名称（如间谍偷进步卡）；效果说明不铺开，悬停放大卡面时再看
      b.className = 'btn pick-rich';
      b.innerHTML = `${o.img ? `<img class="pr-img" src="${o.img}" alt="">` : ''}`
        + `<span class="pr-txt"><b>${o.label}</b>${o.desc && !o.img ? `<small>${o.desc}</small>` : ''}</span>`;
      if (o.img) attachCardInspect(b, () => ({ img: o.img, name: o.label, sub: o.desc }));
    } else {
      b.className = 'btn primary';
      b.innerHTML = o.label;
    }
    b.onclick = () => {
      $('modal-pick').classList.add('hidden');
      o.onPick();
    };
    box.appendChild(b);
  }
  document.querySelector('#modal-pick .modal-close').classList.toggle('hidden', forced);
  $('modal-pick').classList.remove('hidden');
}
const cardOption = (fn) => (r) => ({ label: `${resIcon(r)} ${RES_META[r].name}`, onPick: () => fn(r) });

// 炼金术士：两个 1-6 选择器
let alchSel = [null, null];
function openAlchemist() {
  alchSel = [null, null];
  const box = $('alchemist-picks');
  box.innerHTML = '';
  [0, 1].forEach((di) => {
    const col = document.createElement('div');
    col.className = 'alch-col';
    col.innerHTML = `<p class="trade-label small">${di === 0 ? '红骰（决定进步卡）' : '黄骰'}</p>`;
    const row = document.createElement('div');
    row.className = 'alch-btns';
    for (let n = 1; n <= 6; n++) {
      const b = document.createElement('button');
      b.className = 'btn small';
      b.textContent = n;
      b.onclick = () => {
        alchSel[di] = n;
        for (const x of row.children) x.classList.remove('active');
        b.classList.add('active');
        $('alchemist-confirm').disabled = alchSel.some((v) => v === null);
      };
      row.appendChild(b);
    }
    col.appendChild(row);
    box.appendChild(col);
  });
  $('alchemist-confirm').disabled = true;
  $('modal-alchemist').classList.remove('hidden');
}
$('alchemist-confirm').onclick = () => {
  $('modal-alchemist').classList.add('hidden');
  sendProg('alchemist', { d1: alchSel[0], d2: alchSel[1] });
};

// ---------- 城市升级面板 ----------

function renderButtons() {
  const my = isMyTurn();
  const sbMine = mySpecialBuild();
  // 建造类按钮在自己回合 main 或特别建设窗口都可用；交易只限自己回合
  const main = (my && S.turn.state === 'main') || sbMine;
  const hand = S.you.hand;
  const ckMode = S.mode === 'ck';
  // 中央大掷骰按钮：只在自己回合的掷骰阶段弹出
  $('roll-big-wrap').classList.toggle('hidden', !(my && S.turn.state === 'preroll'));
  $('btn-road').disabled = !(main && hand.wood >= 1 && hand.brick >= 1 && (S.you.hints.roads || []).length > 0);
  $('btn-settlement').disabled = !(main && hand.wood >= 1 && hand.brick >= 1 && hand.sheep >= 1 && hand.wheat >= 1 && (S.you.hints.settlements || []).length > 0);
  $('btn-city').disabled = !(main && hand.wheat >= 2 && hand.ore >= 3 && (S.you.hints.cities || []).length > 0);
  $('btn-buydev').classList.toggle('hidden', ckMode);
  $('btn-buydev').disabled = !(main && hand.sheep >= 1 && hand.wheat >= 1 && hand.ore >= 1 && S.bank.devDeck > 0);
  $('btn-knight').classList.toggle('hidden', !ckMode);
  $('btn-wall').classList.toggle('hidden', !ckMode);
  $('btn-improve').classList.toggle('hidden', !ckMode || S.phase === 'setup');
  if (ckMode) {
    $('btn-knight').disabled = !(main && hand.sheep >= 1 && hand.ore >= 1 && (S.you.hints.knightSpots || []).length > 0);
    $('btn-wall').disabled = !(main && hand.brick >= 2 && (S.you.hints.wallSpots || []).length > 0);
    // 升级面板随时可看；有能买的升级时高亮提醒
    $('btn-improve').disabled = false;
    $('btn-improve').classList.toggle('can-buy', S.phase === 'play' && TRACKS.some((t) => improveTrackData(t).canBuy));
  }
  $('btn-trade').disabled = !(my && S.turn.state === 'main');
  $('btn-end').disabled = !main;
  const sbSec = sbMine ? sbCountdownSec() : null;
  $('btn-end').textContent = sbMine
    ? (sbSec !== null ? `结束建设（${sbSec}）` : '结束建设') : '结束回合';

  for (const [id, kind] of [['btn-road', 'road'], ['btn-settlement', 'settlement'], ['btn-city', 'city'], ['btn-knight', 'knight'], ['btn-wall', 'wall']]) {
    $(id).classList.toggle('armed', armed === kind);
  }

  // 建造总按钮：收纳修路/村庄/城市/发展卡/骑士/城墙；已选类型时显示放置中状态
  const ARMED_LABEL = { road: '修路', settlement: '村庄', city: '城市', knight: '骑士', wall: '城墙' };
  $('btn-build').disabled = !main;
  $('btn-build').classList.toggle('armed', !!armed);
  $('btn-build').lastElementChild.textContent = armed ? `${ARMED_LABEL[armed]}：点棋盘放置` : '建造';
  if (!main) $('build-menu').classList.add('hidden');

  // 房主随时可结束本局
  $('btn-endgame').classList.toggle('hidden', !amHost());
}

// 建造菜单开合：点按钮切换，点菜单里任意可用项或菜单外收起
$('btn-build').onclick = () => $('build-menu').classList.toggle('hidden');
$('build-menu').addEventListener('click', (e) => {
  if (e.target.closest('button:not(:disabled)')) $('build-menu').classList.add('hidden');
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('#build-box')) $('build-menu').classList.add('hidden');
});

// ---------- 热点交互 ----------
// 悬停放置点时显示的半透明预览棋子（自己的颜色）
const ghostOf = (kind) => ({ kind, color: S.players[myIndex].color });

function renderHotspots() {
  if (isMySetup()) {
    if (S.setup.awaiting === 'settlement') {
      showVertexSpots(S.you.hints.settlements || [], (v) => send({ type: 'setupSettlement', vertex: v }), ghostOf(S.setup.building || 'settlement'));
    } else {
      showEdgeSpots(S.you.hints.roads || [], (e) => send({ type: 'setupRoad', edge: e }), ghostOf('road'));
    }
    return;
  }
  // 野蛮人毁城：轮到谁选都要显示（不一定是当前回合玩家）
  if (S.turn.state === 'barbarianLoss' && (S.you.hints.cityLoss || []).length) {
    showVertexSpots(S.you.hints.cityLoss, (v) => send({ type: 'chooseCityLoss', vertex: v }));
    return;
  }
  // 被驱逐骑士安置：同样可能不是当前回合玩家
  if (S.turn.state === 'displace' && (S.you.hints.displaceSpots || []).length) {
    showVertexSpots(S.you.hints.displaceSpots, (v) => send({ type: 'placeDisplaced', vertex: v }));
    return;
  }
  // 逃兵：受害者点选交出的骑士（非当前回合玩家）
  if (S.turn.state === 'deserterPick' && (S.you.hints.deserterKnights || []).length) {
    showVertexSpots(S.you.hints.deserterKnights, (v) => send({ type: 'deserterPick', vertex: v }));
    return;
  }
  // 大都会选城：选择者可能是特别建设阶段的建设者（不是回合玩家），按 metroPlayer 判断
  if (S.turn.state === 'metropolis') {
    if (S.ck?.metroPlayer === myIndex) {
      showVertexSpots(S.you.hints.metroSpots || [], (v) => send({ type: 'chooseMetropolis', vertex: v }));
    } else {
      clearHotspots();
    }
    return;
  }
  // 建造放置：自己回合 main，或特别建设窗口轮到自己
  if (armed && ((isMyTurn() && S.turn.state === 'main') || mySpecialBuild())) {
    if (armed === 'road') {
      showEdgeSpots(S.you.hints.roads || [], (e) => { armed = null; send({ type: 'buildRoad', edge: e }); }, ghostOf('road'));
    } else if (armed === 'settlement') {
      showVertexSpots(S.you.hints.settlements || [], (v) => { armed = null; send({ type: 'buildSettlement', vertex: v }); }, ghostOf('settlement'));
    } else if (armed === 'city') {
      showVertexSpots(S.you.hints.cities || [], (v) => { armed = null; send({ type: 'buildCity', vertex: v }); }, ghostOf('city'));
    } else if (armed === 'knight') {
      showVertexSpots(S.you.hints.knightSpots || [], (v) => { armed = null; send({ type: 'buildKnight', vertex: v }); });
    } else if (armed === 'wall') {
      showVertexSpots(S.you.hints.wallSpots || [], (v) => { armed = null; send({ type: 'buildWall', vertex: v }); });
    }
    return;
  }
  if (isMyTurn()) {
    const st = S.turn.state;
    if (st === 'robber') {
      showRobberSpots(S.robber, (h) => send({ type: 'moveRobber', hex: h }));
      return;
    }
    if (st === 'roadbuilding') {
      showEdgeSpots(S.you.hints.roads || [], (e) => send({ type: 'buildRoad', edge: e }), ghostOf('road'));
      return;
    }
    if (st === 'main' && progAction) {
      renderProgSpots();
      return;
    }
  }
  clearHotspots();
}

// 多步进步卡当前步骤的可点目标
function renderProgSpots() {
  const pa = progAction;
  if (!pa) return;
  switch (pa.card) {
    case 'bishop':
      showRobberSpots(S.robber, (h) => { cancelProgAction(); sendProg('bishop', { hex: h }); });
      break;
    case 'merchant':
      showHexSpots(S.you.hints.merchantHexes || [], (h) => { cancelProgAction(); sendProg('merchant', { hex: h }); });
      break;
    case 'inventor': {
      const ok = S.board.hexes.filter((h) => [3, 4, 5, 9, 10, 11].includes(h.number)).map((h) => h.id);
      if (pa.step === 0) {
        showHexSpots(ok, (h) => {
          pa.step = 1;
          pa.data.h1 = h;
          $('prog-banner-text').textContent = '发明家：点击第二块板块';
          showHexSpots(ok.filter((x) => x !== h), (h2) => { cancelProgAction(); sendProg('inventor', { h1: h, h2 }); });
        });
      }
      break;
    }
    case 'medicine': {
      const mine = Object.keys(S.buildings)
        .filter((v) => S.buildings[v].player === myIndex && S.buildings[v].type === 'settlement')
        .map(Number);
      showVertexSpots(mine, (v) => { cancelProgAction(); sendProg('medicine', { vertex: v }); }, ghostOf('city'));
      break;
    }
    case 'engineer':
      showVertexSpots(S.you.hints.wallSpots || [], (v) => { cancelProgAction(); sendProg('engineer', { vertex: v }); });
      break;
    case 'diplomat':
      showEdgeSpots(S.you.hints.openRoads || [], (e) => { cancelProgAction(); sendProg('diplomat', { edge: e }); });
      break;
    case 'intrigue':
    case 'smith':
      clearHotspots(); // 点击骑士棋子完成
      break;
    default:
      clearHotspots();
  }
}

// 骑士棋子被点击：优先交给进行中的进步卡流程，否则打开自己骑士的操作菜单
function onKnightClick(v, k) {
  if (progAction && isMyTurn()) {
    const pa = progAction;
    if (pa.card === 'intrigue' && (S.you.hints.intrigueKnights || []).includes(v)) {
      cancelProgAction();
      sendProg('intrigue', { vertex: v });
      return;
    }
    if (pa.card === 'smith' && k.player === myIndex) {
      const hint = (S.you.hints.myKnights || {})[v];
      if (!hint?.upgrade) return toast('该骑士本回合不能升级');
      const i = pa.sel.indexOf(v);
      if (i >= 0) pa.sel.splice(i, 1);
      else if (pa.sel.length < 2) pa.sel.push(v);
      highlightKnights(pa.sel);
      $('prog-banner-text').textContent = `铁匠：已选 ${pa.sel.length} 名骑士（可选 1-2 名）`;
      $('prog-confirm').disabled = pa.sel.length < 1;
      return;
    }
    return;
  }
  // 自己回合 main 或特别建设窗口（窗口内只能激活/升级，服务端 hints 已把移动/驱逐置空）
  if (k.player !== myIndex || !((isMyTurn() && S.turn.state === 'main') || mySpecialBuild())) return;
  openKnightMenu(v, k);
}

// 自己骑士的操作菜单
function openKnightMenu(v, k) {
  const hint = (S.you.hints.myKnights || {})[v];
  if (!hint) return;
  $('knightmenu-title').textContent = `${k.level} 级骑士（${k.active ? '已激活' : '未激活'}）`;
  const box = $('knightmenu-btns');
  box.innerHTML = '';
  const hand = S.you.hand;
  const addBtn = (label, enabled, fn, tip = '') => {
    const b = document.createElement('button');
    b.className = 'btn primary';
    b.innerHTML = label;
    b.disabled = !enabled;
    if (tip) b.title = tip;
    b.onclick = () => {
      $('modal-knightmenu').classList.add('hidden');
      fn();
    };
    box.appendChild(b);
  };
  if (hint.activate) {
    addBtn(`激活 · 1 ${resIcon('wheat')}`, hand.wheat >= 1,
      () => send({ type: 'activateKnight', vertex: v }));
  }
  addBtn(`升级 · 1 ${resIcon('sheep')} 1 ${resIcon('ore')}`,
    hint.upgrade && hand.sheep >= 1 && hand.ore >= 1,
    () => send({ type: 'upgradeKnight', vertex: v }),
    hint.upgrade ? '' : '本回合招募/已升级过、等级或政治等级不足时不能升级');
  const targets = [...(hint.moves || []), ...(hint.displaces || [])];
  addBtn('移动', targets.length > 0, () => {
    showVertexSpots(targets, (to) => send({ type: 'moveKnight', from: v, to }));
  }, k.active ? '沿自己的道路移动（可驱逐低级敌方骑士）' : '需要先激活，激活当回合不能行动');
  addBtn('驱逐强盗', !!hint.chase, () => send({ type: 'chaseRobber', vertex: v }),
    '骑士需已激活、与强盗相邻，且野蛮人已来袭过');
  $('modal-knightmenu').classList.remove('hidden');
}

for (const [id, kind] of [['btn-road', 'road'], ['btn-settlement', 'settlement'], ['btn-city', 'city'], ['btn-knight', 'knight'], ['btn-wall', 'wall']]) {
  $(id).onclick = () => {
    cancelProgAction();
    armed = armed === kind ? null : kind;
    renderButtons();
    renderHotspots();
  };
}
$('zoom-in').onclick = () => zoomAt(1.35);
$('zoom-out').onclick = () => zoomAt(1 / 1.35);
$('zoom-reset').onclick = () => resetZoom();

$('roll-big').onclick = () => { $('roll-big-wrap').classList.add('hidden'); send({ type: 'roll' }); };
$('btn-buydev').onclick = () => send({ type: 'buyDev' });
$('btn-end').onclick = () => { armed = null; send({ type: mySpecialBuild() ? 'sbPass' : 'endTurn' }); };

// 设置弹窗：声音音量 + 结束本局
$('btn-settings').onclick = () => $('modal-settings').classList.remove('hidden');

// 结束本局（房主，入口在设置弹窗里）：需二次确认；胜利弹窗里的「再来一局」直接结束
$('btn-endgame').onclick = () => {
  $('modal-settings').classList.add('hidden');
  $('modal-endgame').classList.remove('hidden');
};
$('endgame-confirm').onclick = () => { $('modal-endgame').classList.add('hidden'); socket.emit('endGame'); };
$('btn-again').onclick = () => socket.emit('endGame');

// ---------- 日志 ----------
// 按服务端的日志 seq 增量渲染（发送的是最近 60 条的滑动窗口，不能按数组下标对齐）
let lastLogSeq = 0;
let firstLogSeq = 0;    // 已渲染的最早 seq：滚动到顶时以此为界拉取更早的历史
let logHistoryDone = false;
let logLoading = false;
let logFilter = 'all';       // 类别过滤：all / chat / dice / progress / game
let logPlayerFilter = null;  // 玩家过滤：null = 全部，否则玩家下标

// 日志文本装饰：玩家名染色 + 资源词配图标；返回 { html, players:提到的玩家下标 }
let logNameRegex = null;
let logNameMap = new Map(); // 转义后的玩家名 -> { idx, color }
let logPlayersKey = '';
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LOG_RES_ICON = {
  木材: 'wood', 砖块: 'brick', 羊毛: 'sheep', 小麦: 'wheat', 矿石: 'ore',
  布匹: 'cloth', 铸币: 'coin', 纸张: 'paper',
};
const LOG_RES_RE = /木材|砖块|羊毛|小麦|矿石|布匹|铸币|纸张/g;
function ensureLogPlayerUI() {
  const key = S.players.map((p) => p.name + p.color).join('|');
  if (key === logPlayersKey) return;
  logPlayersKey = key;
  logNameMap = new Map(S.players.map((p, i) => [esc(p.name), { idx: i, color: p.color }]));
  // 长名优先匹配，避免「Wen」抢走「Wenlong」的前缀
  const names = [...logNameMap.keys()].sort((a, b) => b.length - a.length).map(escRe);
  logNameRegex = names.length ? new RegExp(`(${names.join('|')})`, 'g') : null;
  // 玩家过滤色点（类别按钮之后）
  let pf = $('log-pf');
  if (!pf) {
    pf = document.createElement('span');
    pf.id = 'log-pf';
    $('log-filter').appendChild(pf);
  }
  pf.innerHTML = '';
  S.players.forEach((p, i) => {
    const b = document.createElement('button');
    b.className = 'log-pf-dot';
    b.dataset.lp = i;
    b.title = `只看 ${p.name}`;
    b.style.setProperty('--dot', p.color);
    pf.appendChild(b);
  });
  logPlayerFilter = null;
}
function decorateLogText(escText) {
  const players = new Set();
  let html = escText;
  if (logNameRegex) {
    html = html.replace(logNameRegex, (m) => {
      const info = logNameMap.get(m);
      if (!info) return m;
      players.add(info.idx);
      // 与羊皮纸底色混入少量深色，浅色玩家（白/黄）也能读清
      return `<b class="log-pn" style="color:color-mix(in srgb, ${info.color} 72%, #3a2f1c)">${m}</b>`;
    });
  }
  // 资源词配小图标：只处理标签外的文本段，避免打断已生成的染色标签
  html = html.split(/(<[^>]+>)/).map((seg) => (seg.startsWith('<') ? seg
    : seg.replace(LOG_RES_RE, (w) => `<img class="log-ico" src="/assets/opt/icon-${LOG_RES_ICON[w]}.webp" alt="">${w}`))).join('');
  return { html, players: [...players] };
}

function renderLog() {
  ensureLogPlayerUI();
  // 公开 log + 只发给我的私密 log（偷牌具体牌等），按 seq 合并
  const entries = [...(S.log || []), ...((S.you && S.you.privLog) || [])].sort((a, b) => a.seq - b.seq);
  let appended = false;
  for (const entry of entries) {
    if (entry.seq <= lastLogSeq) continue;
    lastLogSeq = entry.seq;
    if (!firstLogSeq) firstLogSeq = entry.seq;
    const { html, players } = decorateLogText(esc(entry.text));
    appendLog(html, false, entry.cat || 'game', players);
    appended = true;
  }
  if (appended) $('log-list').scrollTop = $('log-list').scrollHeight;
}

// 类别 / 玩家过滤：回合分隔线不参与过滤，任何视图下都保留骨架
function entryVisibility(div) {
  const cat = div.dataset.cat;
  let hide = false;
  if (cat !== 'turn') {
    if (logFilter !== 'all' && cat !== logFilter) hide = true;
    if (logPlayerFilter !== null
      && !(div.dataset.players || '').split(',').includes(String(logPlayerFilter))) hide = true;
  }
  div.classList.toggle('log-hidden', hide);
}
function refilterLog() {
  for (const div of $('log-list').children) entryVisibility(div);
}
$('log-filter').addEventListener('click', (e) => {
  const pb = e.target.closest('[data-lp]');
  if (pb) { // 玩家色点：再点一次取消
    const idx = Number(pb.dataset.lp);
    logPlayerFilter = logPlayerFilter === idx ? null : idx;
    for (const d of document.querySelectorAll('#log-pf .log-pf-dot')) {
      d.classList.toggle('active', Number(d.dataset.lp) === logPlayerFilter);
    }
    refilterLog();
    return;
  }
  const b = e.target.closest('[data-lf]');
  if (!b) return;
  logFilter = b.dataset.lf;
  for (const x of $('log-filter').querySelectorAll('[data-lf]')) x.classList.toggle('active', x.dataset.lf === logFilter);
  refilterLog();
});

function makeLogEntry(html, cat, players = []) {
  const div = document.createElement('div');
  div.className = cat === 'turn' ? 'log-entry log-sep' : 'log-entry';
  div.dataset.cat = cat;
  div.dataset.players = players.join(',');
  div.innerHTML = html;
  entryVisibility(div);
  return div;
}

function appendLog(html, scroll, cat = 'chat', players = []) {
  $('log-list').appendChild(makeLogEntry(html, cat, players));
  if (scroll) $('log-list').scrollTop = $('log-list').scrollHeight;
  // 折叠时累计未读角标（聊天/表情才提醒，流水账不打扰）
  if ($('log-panel').classList.contains('collapsed') && cat === 'chat') {
    logUnread++;
    const badge = $('log-unread');
    badge.textContent = logUnread > 99 ? '99+' : logUnread;
    badge.classList.remove('hidden');
  }
}

// 滚动到顶：向服务端拉取更早的日志，前插并保持视口位置不跳
$('log-list').addEventListener('scroll', () => {
  if ($('log-list').scrollTop > 30 || logHistoryDone || logLoading || firstLogSeq <= 1) return;
  logLoading = true;
  socket.emit('logBefore', { before: firstLogSeq });
});
socket.on('logChunk', ({ entries }) => {
  logLoading = false;
  const fresh = (entries || []).filter((e) => e.seq < firstLogSeq).sort((a, b) => a.seq - b.seq);
  if (!fresh.length) {
    logHistoryDone = true;
    return;
  }
  const list = $('log-list');
  const prevH = list.scrollHeight;
  const frag = document.createDocumentFragment();
  for (const en of fresh) {
    const { html, players } = decorateLogText(esc(en.text));
    frag.appendChild(makeLogEntry(html, en.cat || 'game', players));
  }
  firstLogSeq = fresh[0].seq;
  list.insertBefore(frag, list.firstChild);
  list.scrollTop += list.scrollHeight - prevH; // 补偿高度差，视口停在原处
});

// ---------- 战报/聊天抽屉：默认折叠，减少常驻信息（Master Duel 式收纳） ----------
let logUnread = 0;
function setLogCollapsed(collapsed) {
  $('log-panel').classList.toggle('collapsed', collapsed);
  $('log-panel').querySelector('.lh-arrow').textContent = collapsed ? '▸' : '▾';
  localStorage.setItem('catan_log_open', collapsed ? '' : '1');
  if (!collapsed) {
    logUnread = 0;
    $('log-unread').classList.add('hidden');
    $('log-list').scrollTop = $('log-list').scrollHeight;
  }
}
$('log-head').onclick = () => setLogCollapsed(!$('log-panel').classList.contains('collapsed'));
setLogCollapsed(localStorage.getItem('catan_log_open') !== '1');

// ---------- 战报框拖拽调高：顶边手柄上下拖动，高度持久化 ----------
{
  const panel = $('log-panel');
  const savedH = parseInt(localStorage.getItem('catan_log_h'), 10);
  if (Number.isFinite(savedH)) {
    panel.style.height = `${savedH}px`;
    panel.style.maxHeight = `${savedH}px`;
  }
  $('log-resize').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = panel.getBoundingClientRect().height;
    panel.classList.add('resizing');
    const move = (ev) => {
      const h = Math.round(Math.min(window.innerHeight * 0.85, Math.max(180, startH + (startY - ev.clientY))));
      panel.style.height = `${h}px`;
      panel.style.maxHeight = `${h}px`;
    };
    const up = () => {
      panel.classList.remove('resizing');
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      const h = parseInt(panel.style.height, 10);
      if (Number.isFinite(h)) localStorage.setItem('catan_log_h', String(h));
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  });
}

$('chat-send').onclick = sendChat;
$('chat-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
function sendChat() {
  const text = $('chat-input').value.trim();
  if (!text) return;
  socket.emit('chat', { text });
  $('chat-input').value = '';
}

// ---------- 表情包 ----------
// 与服务端 index.js 的 EMOTES 白名单保持一致
const EMOTES = ['😄', '😂', '😭', '😡', '🤔', '😱', '👍', '👎', '👏', '🎉', '❤️', '🐑'];
for (const em of EMOTES) {
  const b = document.createElement('button');
  b.className = 'emote-item';
  b.textContent = em;
  b.onclick = () => {
    socket.emit('emote', { emoji: em });
    $('emote-panel').classList.add('hidden');
  };
  $('emote-panel').appendChild(b);
}
$('emote-btn').onclick = () => $('emote-panel').classList.toggle('hidden');
// 点面板外任意处收起（emote-btn 自己的 onclick 先执行 toggle，这里跳过 emote-box 内部的点击）
document.addEventListener('click', (e) => {
  if (!e.target.closest('#emote-box')) $('emote-panel').classList.add('hidden');
});

socket.on('emote', ({ index, name, emoji }) => {
  const pi = S ? S.players.findIndex((pl) => pl.name === name) : -1;
  appendLog(`<span class="chat-msg">${emoji} ${esc(name)}</span>`, true, 'chat', pi >= 0 ? [pi] : []);
  emoteBurst(index, emoji);
});

// 大表情从发送者的玩家卡片旁弹出
function emoteBurst(playerIdx, emoji) {
  const card = $(`player-card-${playerIdx}`);
  if (!card) return;
  const rect = card.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'emote-burst';
  d.textContent = emoji;
  d.style.left = `${rect.left - 46}px`;
  d.style.top = `${rect.top + rect.height / 2}px`;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 2600);
}

// ---------- 资源选择器组件 ----------
function makePickers(container, sel, limits, onChange) {
  container.innerHTML = '';
  for (const r of cardList()) {
    const div = document.createElement('div');
    div.className = 'res-picker';
    div.innerHTML = `
      <div class="rp-card res-${r}" title="${RES_META[r].name}"><span class="rp-cnt">${sel[r] || 0}</span></div>
      <div class="rp-btns">
        <button data-d="-1">−</button>
        <button data-d="1">＋</button>
      </div>
      ${limits ? `<div class="avail">有${limits[r]}</div>` : ''}`;
    for (const b of div.querySelectorAll('button')) {
      b.onclick = () => {
        const d = Number(b.dataset.d);
        const cur = sel[r] || 0;
        const next = cur + d;
        if (next < 0) return;
        if (limits && next > limits[r]) return;
        sel[r] = next;
        div.querySelector('.rp-cnt').textContent = next;
        onChange?.();
      };
    }
    container.appendChild(div);
  }
}

// ---------- 弃牌 ----------
let discardOpen = false;
// 状态驱动的选牌弹窗内容：返回 {title, options} 或 null
let statePickOpen = false;
function statePickSpec() {
  if (S.mode !== 'ck' || S.phase !== 'play') return null;
  const st = S.turn.state;
  const H = S.you.hints;
  const opt = (r, n, msg) => ({
    label: `${resIcon(r)} ${RES_META[r].name}${n > 1 ? ` ×${n}` : ''}`,
    onPick: () => send(msg),
  });
  if (st === 'pickCards' && isMyTurn() && H.pickHand) {
    return {
      title: `商业大亨：从 ${S.players[S.ck.pick.from].name} 的手牌中拿取（还差 ${S.ck.pick.count} 张）`,
      options: cardList().filter((r) => H.pickHand[r] > 0)
        .map((r) => opt(r, H.pickHand[r], { type: 'pickCard', card: r })),
    };
  }
  if (st === 'pickProgress' && isMyTurn() && H.pickList) {
    return {
      title: `间谍：偷取 ${S.players[S.ck.pick.from].name} 的一张进步卡`,
      options: H.pickList.map((t) => ({
        label: PROG_META[t].name,
        img: `/assets/opt/progress-${t}.webp`,
        desc: PROG_META[t].desc,
        onPick: () => send({ type: 'pickProgress', card: t }),
      })),
    };
  }
  if (st === 'wedding' && H.weddingGive) {
    return {
      title: `婚礼：选 ${H.weddingGive} 张牌送给 ${S.players[S.turn.player].name}`,
      options: cardList().filter((r) => S.you.hand[r] > 0)
        .map((r) => opt(r, S.you.hand[r], { type: 'weddingGive', card: r })),
    };
  }
  if (st === 'progressDiscard' && (S.ck.pendingProgressDiscard || []).includes(myIndex)) {
    const extra = S.you.progressCards.length - 4;
    return {
      title: `进步卡超过 4 张：选 ${extra} 张放回牌堆底`,
      options: S.you.progressCards.map((c) => ({
        label: PROG_META[c.type].name,
        img: `/assets/opt/progress-${c.type}.webp`,
        desc: PROG_META[c.type].desc,
        onPick: () => send({ type: 'progressDiscard', card: c.type }),
      })),
    };
  }
  if (st === 'defenderPick' && H.defenderPick) {
    return {
      title: '防御并列第一：选一种颜色抽 1 张进步卡',
      options: TRACKS.filter((t) => S.ck.decks[t] > 0).map((t) => ({
        label: `${resIcon(TRACK_META[t].com)} ${TRACK_META[t].name}（剩 ${S.ck.decks[t]} 张）`,
        onPick: () => send({ type: 'defenderPick', deck: t }),
      })),
    };
  }
  if (st === 'harbor' && S.ck.harbor) {
    const h = S.ck.harbor;
    if (h.stage === 'give' && isMyTurn() && H.harborGive) {
      return {
        title: `商业港：选 1 张资源交给 ${S.players[h.current].name}`,
        options: RES.filter((r) => S.you.hand[r] > 0)
          .map((r) => opt(r, S.you.hand[r], { type: 'harborGive', res: r })),
      };
    }
    if (h.stage === 'take' && h.current === myIndex && H.harborTake) {
      return {
        title: `商业港：选 1 张商品交给 ${S.players[S.turn.player].name}`,
        options: COM.filter((r) => S.you.hand[r] > 0)
          .map((r) => opt(r, S.you.hand[r], { type: 'harborTake', com: r })),
      };
    }
  }
  return null;
}

function renderModals() {
  // 卡牌演出播放中：先让全桌看完发生了什么，选择框（弃牌/送礼/选牌…）等演完再弹
  const held = sceneHolding();
  const needDiscard = !held && S.turn.state === 'discard' && S.turn.pendingDiscards[myIndex];
  if (needDiscard && !discardOpen) {
    discardOpen = true;
    discardSel = {};
    $('discard-need').textContent = needDiscard;
    makePickers($('discard-pickers'), discardSel, S.you.hand, () => {
      const total = cardList().reduce((s, r) => s + (discardSel[r] || 0), 0);
      $('discard-count').textContent = total;
      $('discard-confirm').disabled = total !== needDiscard;
    });
    $('discard-count').textContent = '0';
    $('discard-confirm').disabled = true;
    $('modal-discard').classList.remove('hidden');
  } else if (!needDiscard) {
    discardOpen = false;
    $('modal-discard').classList.add('hidden');
  }

  // 偷牌
  const stealing = isMyTurn() && S.turn.state === 'steal';
  $('modal-steal').classList.toggle('hidden', !stealing);
  if (stealing) {
    const box = $('steal-targets');
    box.innerHTML = '';
    for (const t of S.turn.stealTargets) {
      const b = document.createElement('button');
      b.className = 'btn primary';
      b.textContent = `${S.players[t].name}（${S.players[t].handCount} 张手牌）`;
      b.onclick = () => send({ type: 'steal', target: t });
      box.appendChild(b);
    }
  }

  // 交互式选牌（商业大亨/间谍/婚礼/商业港）：状态驱动的强制选择
  const spec = held ? null : statePickSpec();
  if (spec) {
    openPickModal(spec.title, spec.options, { forced: true });
    statePickOpen = true;
  } else if (statePickOpen) {
    statePickOpen = false;
    $('modal-pick').classList.add('hidden');
  }

  // 引水渠：任选 1 张资源
  const aqueduct = S.mode === 'ck' && S.turn.state === 'aqueduct' && S.ck.pendingAqueduct.includes(myIndex);
  $('modal-aqueduct').classList.toggle('hidden', !aqueduct);
  if (aqueduct && !$('aqueduct-btns').childElementCount) {
    const box = $('aqueduct-btns');
    for (const r of RES) {
      const b = document.createElement('button');
      b.className = 'btn primary';
      b.innerHTML = `${resIcon(r)} ${RES_META[r].name}`;
      b.onclick = () => send({ type: 'aqueductPick', res: r });
      box.appendChild(b);
    }
  }

  // 胜利结算舞台
  if (S.phase === 'ended') {
    $('winner-title').textContent = `${S.players[S.winner].name} 获胜！`;
    // 排名榜：按分数降序，冠军行金色高亮，逐行滑入
    const medals = [ic('trophy'), '2', '3'];
    const order = S.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.vp - a.p.vp || (a.i === S.winner ? -1 : 1));
    $('winner-scores').innerHTML = order.map(({ p, i }, rank) =>
      `<div class="vic-row${i === S.winner ? ' first' : ''}" style="animation-delay:${0.55 + rank * 0.18}s">`
      + `<span class="vic-medal">${medals[rank] || '·'}</span>`
      + `<span class="vic-name" style="color:${p.color}">${esc(p.name)}</span>`
      + `<span class="vic-vp">${p.vp} 分</span></div>`).join('')
      + `<p class="vic-sub">本局共 ${S.turn.count} 回合 · 点「复盘本局」可回看地图与战报</p>`;
    $('btn-again').classList.toggle('hidden', !amHost());
    $('winner-hint').classList.toggle('hidden', amHost());
    if (!reviewMode) $('modal-winner').classList.remove('hidden');
    $('btn-victory-back').classList.toggle('hidden', !reviewMode);
    if (!victoryCelebrated) {
      // 音乐 + 礼花只在结算首次出现时放一次；BGM 同步压低让位
      victoryCelebrated = true;
      sfx.victory();
      duckBgm(8200);
      startConfetti($('victory-confetti'), { grand: true });
    }
  }
}

// 复盘模式：收起结算舞台看地图和战报，可随时返回
let victoryCelebrated = false;
let reviewMode = false;
$('btn-review').onclick = () => {
  reviewMode = true;
  $('modal-winner').classList.add('hidden');
  $('btn-victory-back').classList.remove('hidden');
  stopConfetti();
  setLogCollapsed(false); // 复盘直接展开战报，往上滚可加载全部历史
};
$('btn-victory-back').onclick = () => {
  reviewMode = false;
  $('btn-victory-back').classList.add('hidden');
  $('modal-winner').classList.remove('hidden');
  startConfetti($('victory-confetti'), { grand: false });
};

$('discard-confirm').onclick = () => {
  send({ type: 'discard', resources: discardSel });
  discardOpen = false;
  $('modal-discard').classList.add('hidden');
};

// ---------- 交易 ----------
$('btn-trade').onclick = () => {
  tradeGive = {}; tradeGet = {};
  makePickers($('trade-give'), tradeGive, S.you.hand);
  makePickers($('trade-get'), tradeGet, null);
  renderBankPane();
  $('modal-trade').classList.remove('hidden');
};

$('tab-player').onclick = () => switchTradeTab(true);
$('tab-bank').onclick = () => switchTradeTab(false);
function switchTradeTab(player) {
  $('tab-player').classList.toggle('active', player);
  $('tab-bank').classList.toggle('active', !player);
  $('trade-player-pane').classList.toggle('hidden', !player);
  $('trade-bank-pane').classList.toggle('hidden', player);
}

function renderBankPane() {
  bankGiveSel = null; bankGetSel = null;
  updateBankRate();
  for (const [containerId, isGive] of [['bank-give', true], ['bank-get', false]]) {
    const c = $(containerId);
    c.innerHTML = '';
    for (const r of cardList()) {
      const b = document.createElement('button');
      b.className = `res-${r}`;
      b.title = `${RES_META[r].name}${isGive ? `（${S.you.rates[r]}:1）` : ''}`;
      b.onclick = () => {
        if (isGive) bankGiveSel = r; else bankGetSel = r;
        for (const x of c.children) x.classList.remove('sel');
        b.classList.add('sel');
        updateBankRate();
      };
      c.appendChild(b);
    }
  }
}

function updateBankRate() {
  $('bank-rate').textContent = bankGiveSel ? S.you.rates[bankGiveSel] : '?';
  $('bank-confirm').disabled = !bankGiveSel || !bankGetSel || bankGiveSel === bankGetSel
    || S.you.hand[bankGiveSel] < S.you.rates[bankGiveSel];
}

$('bank-confirm').onclick = () => {
  send({ type: 'bankTrade', give: bankGiveSel, get: bankGetSel });
  $('modal-trade').classList.add('hidden');
};

$('trade-offer').onclick = () => {
  send({ type: 'offerTrade', give: tradeGive, get: tradeGet });
  $('modal-trade').classList.add('hidden');
};

for (const btn of document.querySelectorAll('.modal-close')) {
  btn.onclick = () => $(btn.dataset.close).classList.add('hidden');
}

function renderTradeBanner() {
  const banner = $('trade-banner');
  if (!S.trade || S.phase !== 'play') {
    banner.classList.add('hidden');
    return;
  }
  const t = S.trade;
  const fmt = (m) => cardList().filter((r) => m[r]).map((r) => `${m[r]}${resIcon(r)}`).join(' ') || '无';
  banner.classList.remove('hidden');
  banner.innerHTML = '';

  const iAmFrom = t.from === myIndex;
  const iAmPlayer = myIndex >= 0 && !!S.players[myIndex];

  const title = document.createElement('div');
  title.className = 'trade-title';
  title.textContent = '交易提议';
  banner.appendChild(title);

  const label = document.createElement('div');
  label.className = 'trade-desc';
  label.innerHTML = iAmFrom
    ? `你发起的交易：出 ${fmt(t.give)} → 换 ${fmt(t.get)}`
    : `${esc(S.players[t.from].name)} 想用 ${fmt(t.give)} 换 ${fmt(t.get)}`;
  banner.appendChild(label);

  // 全局视角：所有对手的应答状态，人人（含观战者）可见
  const chips = document.createElement('div');
  chips.className = 'trade-chips';
  S.players.forEach((p, i) => {
    if (i === t.from) return;
    const resp = t.responses[i];
    if (iAmFrom && resp === 'accept') {
      // 发起者：同意者变成「成交」按钮
      const b = document.createElement('button');
      b.className = 'btn primary small';
      b.textContent = `与 ${p.name} 成交`;
      b.onclick = () => send({ type: 'acceptTradeWith', target: i });
      chips.appendChild(b);
      return;
    }
    const chip = document.createElement('span');
    chip.className = 'trade-chip';
    chip.classList.add(`resp-${resp || 'wait'}`); // 同意/拒绝/考虑中用颜色区分
    chip.textContent = `${p.name}${i === myIndex ? '（你）' : ''} · ${resp === 'accept' ? '同意' : resp === 'decline' ? '拒绝' : '考虑中'}`;
    chips.appendChild(chip);
  });
  banner.appendChild(chips);

  // 视角相关操作按钮（观战者无）
  const actions = document.createElement('div');
  actions.className = 'trade-actions';
  if (iAmFrom) {
    const cancel = document.createElement('button');
    cancel.className = 'btn small';
    cancel.textContent = '取消交易';
    cancel.onclick = () => send({ type: 'cancelTrade' });
    actions.appendChild(cancel);
  } else if (iAmPlayer) {
    // 成交前随时可以改主意：同意后按钮变成「撤回同意」，拒绝后也能改回同意
    const resp = t.responses[myIndex];
    const yes = document.createElement('button');
    yes.className = 'btn primary';
    yes.textContent = resp === 'accept' ? '已同意' : '同意';
    yes.disabled = resp === 'accept';
    yes.onclick = () => send({ type: 'respondTrade', accept: true });
    const no = document.createElement('button');
    no.className = 'btn';
    no.textContent = resp === 'accept' ? '撤回同意' : resp === 'decline' ? '已拒绝' : '拒绝';
    no.disabled = resp === 'decline';
    no.onclick = () => send({ type: 'respondTrade', accept: false });
    actions.append(yes, no);
  }
  if (actions.childElementCount) banner.appendChild(actions);
}

// ---------- 丰收之年 / 垄断 ----------
function renderYopPickers() {
  makePickers($('yop-pickers'), yopSel, null, () => {
    const total = RES.reduce((s, r) => s + (yopSel[r] || 0), 0);
    $('yop-confirm').disabled = total !== 2;
  });
  $('yop-confirm').disabled = true;
}

$('yop-confirm').onclick = () => {
  const picked = [];
  for (const r of RES) for (let i = 0; i < (yopSel[r] || 0); i++) picked.push(r);
  if (picked.length !== 2) return;
  send({ type: 'playDev', card: 'yearOfPlenty', payload: { r1: picked[0], r2: picked[1] } });
  $('modal-yop').classList.add('hidden');
};

function renderMonopolyButtons() {
  const box = $('monopoly-btns');
  box.innerHTML = '';
  for (const r of RES) {
    const b = document.createElement('button');
    b.className = 'btn primary';
    b.innerHTML = `${resIcon(r)} ${RES_META[r].name}`;
    b.onclick = () => {
      send({ type: 'playDev', card: 'monopoly', payload: { res: r } });
      $('modal-monopoly').classList.add('hidden');
    };
    box.appendChild(b);
  }
}

// ---------- 动画事件 ----------
const DICE_ROLL_MS = 2000;    // 掷骰演出时长：最后一颗骰子静止的时刻
const GAIN_STAGGER_MS = 900;  // 每条产出事件的间隔
const FLY_MS = 1500;          // 单张产出飞牌全程时长（破土 + 悬停 + 抛飞）
const FLY_STAGGER = 220;      // 同一条产出内逐张起飞的间隔
let diceAnimUntil = 0;
let diceRollTimer = null;
let lastDiceTotal = 0;       // 最近一次掷骰点数：产出飞卡动画据此反查产出地块

let diceStageTimer = null;
function animateDiceRoll(d1, d2, eventFace = null) {
  const total = d1 + d2;
  lastDiceTotal = total;
  diceAnimUntil = Date.now() + DICE_ROLL_MS;
  $('roll-big-wrap').classList.add('hidden');
  $('dice-box').classList.remove('hidden');
  // 屏幕中央的大骰子（Master Duel 式：关键信息居中演出）：
  // 三颗从画面左侧同一只「手」里抛出，重力弹跳着滚向各自位置；离手越远的滚得越久，
  // 于是自然形成先后落定（近的先停，压轴的最后停），角落小骰子同步翻滚
  const stage = $('dice-stage');
  // 对准岛屿中心而非容器中心（ck 的 viewBox 向左多扩了海面，两者不重合），并跟随当前缩放/平移；
  // 缩放到岛心出画面时收回到可视范围内
  const wrap = $('board-area').getBoundingClientRect();
  const center = islandCenterScreen();
  const sx = center.x - wrap.left, sy = center.y - wrap.top;
  stage.style.left = `${sx}px`;
  stage.style.top = `${sy}px`;
  const overlayEl = $('roll-overlay');
  overlayEl.style.left = `${sx}px`;
  overlayEl.style.top = `${sy + 100}px`;   // 结果数字在骰子正下方
  stage.classList.remove('hidden', 'out');
  clearTimeout(diceStageTimer);
  const dies = [$('die1'), $('die2')];
  const evDie = $('die3');
  const bigEvDie = $('bdie3');
  const evFaces = Object.keys(EVENT_FACE);
  dies[0].classList.toggle('red-die', !!eventFace);
  evDie.classList.toggle('hidden', !eventFace);
  bigEvDie.classList.toggle('hidden', !eventFace);
  // 舞台里从左到右：第一颗 → 事件骰 → 第二颗。行程递增；滚得最远的那颗最先离手、飞得最快，
  // 始终跑在前面不会追尾越过别人，各颗按自己的物理过程先后停稳
  const slotW = $('bdie1').offsetWidth + 22;
  const throws = [
    { el: $('bdie1'), orient: DIE_ORIENT[d1] },
    eventFace && { el: bigEvDie, orient: EV_ORIENT[eventFace] },
    { el: $('bdie2'), orient: DIE_ORIENT[d2] },
  ].filter(Boolean);
  let hits = [];
  throws.forEach((th, k) => {
    hits = hits.concat(throwDie(th.el, th.orient, {
      start: (throws.length - 1 - k) * 0.15,
      end: DICE_ROLL_MS / 1000,
      dist: 210 + k * slotW + Math.random() * 30,
      yOff: (Math.random() - 0.5) * 22,  // 落点略有高低，不像列队
      lane: (k - (throws.length - 1) / 2) * 70, // 出手时上下错开的航道
      onImpact: k === throws.length - 1 ? (i) => { if (i === 0) shakeBoard(); } : null, // 最先出手那颗砸桌时震一震屏
    }));
  });
  hits.sort((a, b) => a.t - b.t);
  sfx.dice(hits);
  // 角落小骰子仍用换面翻滚
  const small = eventFace ? [...dies, evDie] : dies;
  for (const d of small) {
    d.classList.remove('rolling', 'settle');
    void d.offsetWidth;
    d.classList.add('rolling');
  }
  clearInterval(diceRollTimer);
  const t0 = Date.now();
  diceRollTimer = setInterval(() => {
    if (Date.now() - t0 < DICE_ROLL_MS - 160) {
      // 翻滚中显示随机骰面
      for (const d of dies) setDie(d, 1 + Math.floor(Math.random() * 6));
      if (eventFace) setEventDie(evDie, evFaces[Math.floor(Math.random() * evFaces.length)]);
      return;
    }
    clearInterval(diceRollTimer);
    setDie(dies[0], d1);
    setDie(dies[1], d2);
    if (eventFace) setEventDie(evDie, eventFace);
    for (const d of small) {
      d.classList.remove('rolling');
      void d.offsetWidth;
      d.classList.add('settle');
    }
    // 大骰子定格片刻后淡出（别停太久：产出闪烁时要能看清棋盘上的数字圈）
    diceStageTimer = setTimeout(() => {
      stage.classList.add('out');
      diceStageTimer = setTimeout(() => stage.classList.add('hidden'), 500);
    }, 1000);
    if (total === 7) {
      showSevenStage(); // 强盗现身全屏演出（替代大数字）
    } else {
      // 中央大数字砸落 + 产出板块闪烁
      const overlay = $('roll-overlay');
      overlay.textContent = total;
      overlay.classList.remove('seven', 'show');
      void overlay.offsetWidth;
      overlay.classList.add('show');
      setTimeout(() => overlay.classList.remove('show'), 4600);
      if (S) highlightProducingHexes(total, S.robber);
    }
  }, 170);
}

// 掷出 7：暗场压幕 → 强盗砸进画面（震屏）→ 猩红大 7 盖章 → 冲击波扩散
let sevenTimer = null;
function showSevenStage() {
  const st = $('seven-stage');
  st.classList.remove('hidden');
  // 重启全部入场动画（同一局可能连续掷出 7）
  const els = [st, ...st.querySelectorAll('*')];
  for (const el of els) el.style.animation = 'none';
  void st.offsetWidth;
  for (const el of els) el.style.animation = '';
  playSevenRobber(); // 3D 强盗砸落（未就绪时插画照常演出）
  sfx.seven();
  setTimeout(() => shakeBoard(), 380); // 强盗落地瞬间震屏
  clearTimeout(sevenTimer);
  sevenTimer = setTimeout(() => st.classList.add('hidden'), 2750);
}

// 中断掷骰演出并复位（回大厅/换局时调用）：翻滚 interval 与几个收尾定时器不清的话，
// 会在对局已重置后继续跑（里面要读 S，而此时 S 已是 null），还会把 7 的演出播在大厅背后
function stopDiceAnim() {
  clearInterval(diceRollTimer);
  clearTimeout(diceStageTimer);
  clearTimeout(sevenTimer);
  stopSevenRobber();
  diceAnimUntil = 0;
  for (const id of ['bdie1', 'bdie2', 'bdie3']) {
    const el = $(id);
    for (const t of dieTimers.get(el) || []) clearTimeout(t);
    dieTimers.set(el, []);
    for (const n of el.querySelectorAll('.body, .cube, .shadow, .ring')) {
      n.getAnimations().forEach((a) => a.cancel());
    }
  }
  $('dice-stage').classList.add('hidden');
  $('dice-stage').classList.remove('out');
  $('seven-stage').classList.add('hidden');
  $('roll-overlay').classList.remove('show', 'seven');
  for (const d of [$('die1'), $('die2'), $('die3')]) d.classList.remove('rolling', 'settle');
  const banner = $('turn-banner');
  clearTimeout(banner._timer);
  banner.classList.remove('show');
}

// ---------- 动画时间线：按事件顺序串行播放 ----------
// 服务端 events 序列即规则的实际执行顺序（掷骰 → 野蛮人来袭 → 毁城 → 产出 → 进步卡…），
// 播放也必须按这个顺序：中央演出（spotlight）阻塞后续步骤直到播完（点击跳过则提前放行），
// 相邻的产出飞牌仍按 GAIN_STAGGER_MS 错开重叠，但不会抢到演出前面。
const animSteps = [];
let animRunning = false;
let timelineId = 0;
function resetTimeline() {
  timelineId++;
  animSteps.length = 0;
  animRunning = false;
  clearSpotlight();
}
let lastFlightEnd = 0; // 最后一张资源飞牌的落地时刻（绝对时间戳）：进步卡发放安排在这之后
function animStep(fn) { // fn(done)：步骤完成时调用 done() 推进下一步
  animSteps.push(fn);
  if (!animRunning) runAnimSteps();
}
function runAnimSteps() {
  const fn = animSteps.shift();
  if (!fn) { animRunning = false; return; }
  animRunning = true;
  const id = timelineId;
  let called = false;
  fn(() => {
    if (called || id !== timelineId) return;
    called = true;
    runAnimSteps();
  });
}
// 中央演出作为一个步骤：spotlight 播完/被点击跳过才放行时间线
function stepSpotlight(item) {
  animStep((done) => spotlight({ ...item, onDone: done }));
}

function chapterItem(key, title, accent) {
  return { kind: 'card', progressCard: key, title, accent, dur: durationSeconds(key) * 1000 };
}

// 等待期间才有效，掷骰或换局后不要补播排队中的提醒。
socket.on('rollReminder', ({ count, player }) => {
  const waiting = () => S?.phase === 'play' && S.turn.count === count
    && S.turn.player === player && S.turn.state === 'preroll' && !S.turn.rolled;
  if (!waiting()) return;
  animStep(done => {
    if (!waiting()) return done();
    spotlight({
      ...chapterItem('snooze', `轮到 ${S.players[player].name} 掷骰了`, '#ffd582'),
      onRoll: isMyTurn() ? () => { if (waiting()) $('roll-big').click(); } : null,
      onDone: done,
    });
  });
});

function stepRaidScene(ev) {
  animStep(async done => {
    try {
      const id = timelineId;
      if (ev.type === 'barbarian') sfx.barbarian(ev.win);
      await showRaid(ev, () => {
        if (id !== timelineId) return;
        if (ev.type !== 'pillage') {
          toast(`${ev.win ? '海盗被击退' : '海盗登陆'} · 兵力 ${ev.strength} · 防御 ${ev.defense}`);
          return;
        }
        // 海盗抵达城市时切入原过场；过场演完，棋盘上海盗才回船、船沿航线驶回。
        return new Promise(resolve => spotlight({
          kind: 'card', progressCard: 'pillage', ev, dur: 4200,
          img: '/assets/opt/piece-city-white.webp', accent: '#eb9864',
          title: `${S.players[ev.player].name} 的城市被摧毁`,
          name: '城市陷落', desc: ev.downgraded ? '城市降为村庄' : '城市被夷平',
          onShow: () => sfx.siegeRumble(), onDone: resolve,
        }));
      });
    } catch (err) {
      console.warn('海盗登陆显示失败', err);
    } finally {
      done();
    }
  });
}

// ---------- 卡牌发动演出（card-scenes.js） ----------
// 状态到达时登记本批有演出的打牌事件（renderAll 之前），演完之前选择类弹窗一律压住
const SCENE_EVENTS = new Set(['playProgress', 'playDev', 'progressVP']);
let sceneHold = 0;
let sceneHoldAt = 0;
let lastSceneSeq = 0;
// 每次打牌保留对应的棋盘快照，后续推送不能在过场期间抢先移动棋子。
const progressBoards = new Map();
// 军阀促成本局首次激活：入伍章节直接当这张牌的过场，紧随其后的 legion 事件不再单独演
let mergedLegionSeq = 0;
function resetCardScenes() {
  progressBoards.clear();
  sceneHold = lastSceneSeq = mergedLegionSeq = 0;
}
function registerCardScenes() {
  const seen = Math.max(lastSeq, lastSceneSeq);
  for (const ev of S.events) {
    if (ev.seq <= seen) continue;
    lastSceneSeq = Math.max(lastSceneSeq, ev.seq);
    if (ev.type === 'playProgress') progressBoards.set(ev.seq, S);
    if (SCENE_EVENTS.has(ev.type) && (ev.type !== 'playDev' || hasCardScene(ev.card))) {
      sceneHold++;
      sceneHoldAt = Date.now();
    }
  }
}
const sceneHolding = () => {
  if (sceneHold > 0 && Date.now() - sceneHoldAt > 15000) sceneHold = 0; // 兜底：演出出意外也不会永远压住选择
  return sceneHold > 0;
};
function releaseSceneHold() {
  sceneHold = Math.max(0, sceneHold - 1);
  if (S) renderModals();
}
function cardSceneSpec(ev) {
  const prog = ev.type !== 'playDev';
  return {
    card: ev.card,
    img: prog ? `/assets/opt/progress-${ev.card}.webp` : `/assets/opt/dev-${DEV_ASSET[ev.card] || 'knight'}.webp`,
    accent: prog ? TRACK_META[ev.deck]?.color : '#8a5fc0',
    title: ev.type === 'progressVP' ? `${S.players[ev.player]?.name || ''} 抽到分数卡（+1 分）`
      : `${S.players[ev.player]?.name || ''} 打出${prog ? '进步卡' : '发展卡'}`,
    name: (prog ? PROG_META : DEV_META)[ev.card]?.name || '',
    desc: (prog ? PROG_META : DEV_META)[ev.card]?.desc || '',
    ev,
    players: S.players.map((p) => ({ name: p.name, color: p.color })),
    resName: (r) => RES_META[r]?.name || r,
    board: S.board,
    state: S,
  };
}
// 3D 演出开场只亮卡名，规则说明不铺开（剧情本身就在演；想细看可悬停手牌放大卡面）
// chapter：用一段剧情章节代替这张牌自己的过场（spotlight 项，见 chapterItem）
function startCardScene(ev, chapter = null) {
  if (chapter) return new Promise((resolve) => spotlight({ ...chapter, ev, onDone: resolve }));
  const spec = cardSceneSpec(ev);
  if (ev.type === 'playDev') return playCardScene({ ...spec, desc: '' });
  // 调试演示和实战共用同一入口，跳过或播完后才继续骰子与玩家选择。
  const vp = ev.type === 'progressVP';
  return new Promise((resolve) => spotlight({
    ...spec, kind: 'card', progressCard: ev.card, dur: isStory(ev.card) || isChapter(ev.card) ? durationSeconds(ev.card) * 1000 : vp ? 3400 : 3600,
    onShow: vp && !isChapter(ev.card) ? () => sfx.fanfare() : undefined, onDone: resolve,
  }));
}
async function showProgressBoard(ev) {
  const state = progressBoards.get(ev.seq);
  if (!state) return; // 炼金术士由掷骰冻结窗口接管，换局时也会清空快照。
  try {
    const knights = renderBoard(state);
    const pieces = $('board').getAnimations({ subtree: true })
      .filter(a => ['piece-pop', 'knight-promote', 'knight-knock'].includes(a.animationName));
    if (!document.hidden) await Promise.allSettled([knights, ...pieces.map(a => a.finished)]);
  } finally {
    if (progressBoards.get(ev.seq) === state) {
      progressBoards.delete(ev.seq);
      if (!progressBoards.size && S && S !== state) renderBoard(S);
    }
  }
}

function stepCardScene(ev, chapter = null) {
  animStep((done) => {
    const id = timelineId;
    const finish = () => { if (id === timelineId) releaseSceneHold(); done(); };
    const p = startCardScene(ev, chapter);
    if (p) {
      p.then(() => {
        if (id === timelineId && ev.type === 'playProgress') return showProgressBoard(ev);
      })
        .catch(err => console.warn('卡牌演出失败', err)).finally(finish);
      return;
    }
    // 3D 不可用：回退平面大卡
    const spec = cardSceneSpec(ev);
    spotlight({ kind: 'card', title: spec.title, img: spec.img, name: spec.name, desc: spec.desc, accent: spec.accent, dur: 3600, onShow: () => sfx.card(), onDone: finish });
  });
}

// 过场素材预取（cutin-warm.js）：手里的进步卡随时插队；其余按大致出场顺序，
// 等开场演出放完（它自己要拉 14 MB 视频）、对局稳定几秒后再在后台慢慢取
const WARM_BASE = ['snooze', 'firstCity', 'longestRoad', 'roadLost'];
const WARM_CK = ['storm', 'legion', 'pillage', 'metro-science', 'metro-trade', 'metro-politics', 'triumph', 'metroLoss'];
let warmAllAt = 0;
function warmUpcomingCutins() {
  if (!S) return;
  if (S.mode === 'ck' && S.you.progressCards?.length) warmCutins(S.you.progressCards.map((c) => c.type), { front: true });
  if (warmAllAt || document.getElementById('opening')) return;
  warmAllAt = Date.now();
  setTimeout(() => {
    if (!S || !warmAllAt) return;
    warmCutins(S.mode === 'ck' ? [...WARM_BASE, ...WARM_CK, ...Object.keys(PROG_META)] : WARM_BASE);
  }, 5000);
}

// 开场演出（opening.js）：潮起之时 → 烫金标题 → 玩家按摆放顺序登场 → 界面滑入，随后横幅点名先手。
// 演出期间棋盘锁定（不可点、不显示落子热区），点击任意处跳过
function playOpening() {
  const boardEl = $('board');
  const first = S.setup.current;
  const n = S.players.length;
  const order = Array.from({ length: n }, (_, k) => (first + k) % n);
  boardEl.classList.add('board-intro');
  animStep((done) => runOpening({
    players: order.map((i) => ({ name: S.players[i].name, color: S.players[i].color, me: i === myIndex })),
    mode: `${S.mode === 'ck' ? '城市与骑士' : '基础版'}${n >= 5 ? ' · 5-6 人扩展' : ''}`,
    goal: S.winGoal,
    onDone: () => {
      boardEl.classList.remove('board-intro');
      done();
      warmUpcomingCutins();
    },
  }));
  animStep((done) => {
    showStartBanner(first);
    done();
  });
}

function playEvents(upTo = Infinity) { // upTo：只播放该 seq 及之前的事件（冲刷被新掷骰打断的上一批）
  const progressEvents = []; // 抽进步卡单独攒起来，等资源全部落地后作为第二阶段播放
  for (const ev of S.events) {
    if (ev.seq <= lastSeq || ev.seq > upTo) continue;
    lastSeq = ev.seq;
    if (ev.type === 'progress') {
      progressEvents.push(ev);
      continue;
    }
    switch (ev.type) {
      case 'gain': {
        const { player, res, n } = ev;
        // 入队时捕获本批点数：后续批次的掷骰会立即覆盖 lastDiceTotal，晚运行的步骤不能再读它
        const rollTotal = lastDiceTotal;
        animStep((done) => {
          // 从产出地块飞牌：自己飞进手牌，别人飞到其状态栏卡片；条件不满足时回落为飘字
          if (flyResourceFromHex(res, n, player, rollTotal, ev.source)) {
            lastFlightEnd = Math.max(lastFlightEnd, Date.now() + FLY_MS + (Math.min(n, 6) - 1) * FLY_STAGGER);
          } else {
            floatOverPlayer(player, `+${n} ${resIcon(res)}`);
            for (let k = 0; k < n; k++) revealGain(player, res); // 无动画则立即结清数字
          }
          setTimeout(done, GAIN_STAGGER_MS); // 下一条产出错开起飞；飞行本身可与后续步骤重叠
        });
        break;
      }
      case 'build':
        if (ev.firstCity) stepSpotlight(chapterItem('firstCity', S.players[ev.player].name + ' 建成了第一座城市', '#ffbc79'));
        animStep((done) => {
          sfx.build(ev.kind);
          // 村庄升级城市（含药剂师半价建城）：城头撒金色星光庆祝
          if (ev.kind === 'city' && ev.vertex !== undefined) {
            const pos = vertexPixelPosition(ev.vertex, $('board'));
            if (pos) {
              burstAt(pos.x, pos.y - 14, 'star');
              setTimeout(() => burstAt(pos.x + 20, pos.y - 34, 'star'), 180);
              setTimeout(() => burstAt(pos.x - 18, pos.y - 26, 'star'), 340);
            }
          }
          done();
        });
        break;
      // 骑士行军：3D 层沿道路走过去；驱逐对方骑士时就地对战（按攻击方等级出招）
      case 'knightMove':
        animStep((done) => {
          sfx.build('knight');
          playKnightMoveBoard(ev).then(done);
        });
        break;
      // 骑士驱逐强盗：先放中央特写（点击可跳过），再在棋盘上演出招、强盗被打退缩成一团
      case 'knightChase': {
        const k = S.ck?.knights?.[ev.vertex];
        const pl = S.players[ev.player];
        animStep((done) => playChaseCinematic({ level: k?.level || 1, color: pl.color, name: pl.name }).then(done));
        animStep((done) => playChaseBoard(ev).then(done));
        break;
      }
      case 'improve':
        animStep((done) => { sfx.improve(); done(); });
        break;
      case 'steal':
        animStep((done) => {
          sfx.steal();
          floatOverPlayer(ev.from, `${ic('cards')}−1`);
          // 数字被扣住到卡背落地才 +1（进步卡偷取结算 🎴 数与底栏新卡）
          const onArrive = ev.progress ? () => revealProgress(ev.to) : () => revealSteal(ev.to);
          // 卡背从受害者飞向偷牌者；条件不满足（元素缺失等）回落为飘字并立即结清
          if (!flyStealCard(ev.from, ev.to, onArrive)) {
            floatOverPlayer(ev.to, `${ic('cards')}+1`);
            onArrive?.();
          }
          setTimeout(done, 600); // 飞行后半程可与后续步骤重叠
        });
        break;
      case 'monopoly':
        animStep((done) => {
          sfx.coin();
          floatOverPlayer(ev.player, `+${ev.n} ${resIcon(ev.res)}`);
          // 各受害者面板飞出上缴的牌（旧版服务端无 from 字段时只有飘字）
          flyMonopolyCards(ev.player, ev.res, ev.from);
          setTimeout(done, 500); // 飞行后半程可与后续步骤重叠
        });
        break;
      case 'buyDev':
        animStep((done) => {
          sfx.card();
          // 银行发一张卡背给买家；新卡藏到落地才出现（revealProgress），无动画则立即结清
          if (!flyDevCard(ev.player, () => revealProgress(ev.player))) {
            floatOverPlayer(ev.player, `${ic('cardback')}+1`);
            revealProgress(ev.player);
          }
          setTimeout(done, 450);
        });
        break;
      case 'aqueduct': {
        // 引水渠触发：中央横幅点名 + 相关玩家面板泛水光（面板高亮随 turn.state 由 renderPlayers 维持）
        const names = ev.players.map((i) => `<b class="sp-aq-player" style="--player-color:${S.players[i].color}">${esc(S.players[i].name)}</b>`).join('、');
        stepSpotlight({
          kind: 'banner',
          icon: ic('water'),
          title: '引水渠',
          html: `<div class="sp-aqueduct">${names} 任选 1 张资源</div>`,
          accent: '#3aa0c8',
          dur: 3200,
          onShow: () => sfx.aqueduct(),
        });
        break;
      }
      case 'discard':
        animStep((done) => {
          sfx.discard();
          if (!flyDiscardCards(ev.player, ev.cards)) floatOverPlayer(ev.player, '弃牌');
          setTimeout(done, 400); // 抛散后半程可与后续步骤（如强盗移动）重叠
        });
        break;
      case 'trade': {
        // 中央成交演出：全桌看清谁和谁换了什么（give/get 由服务端随事件下发）
        if (!ev.give) { // 旧版服务端无内容字段时退回小飘字
          animStep((done) => {
            floatOverPlayer(ev.a, ic('trade'));
            floatOverPlayer(ev.b, ic('trade'));
            done();
          });
          break;
        }
        const A = S.players[ev.a];
        const B = S.players[ev.b];
        const goods = (m) => cardList().filter((r) => m[r] > 0)
          .map((r) => `<span class="sp-goodline">${resIcon(r)}×${m[r]}</span>`).join('')
          || '<span class="sp-goodline dim">什么都没有</span>';
        stepSpotlight({
          kind: 'banner',
          icon: ic('trade'),
          title: '交易达成',
          html: `<div class="sp-tradebox">
            <div class="sp-tr-side">
              <b style="color:${A.color}">${esc(A.name)}</b>
              <span class="sp-tr-lab">付出</span>
              <div class="sp-goods">${goods(ev.give)}</div>
            </div>
            <div class="sp-tr-x">⇄</div>
            <div class="sp-tr-side">
              <b style="color:${B.color}">${esc(B.name)}</b>
              <span class="sp-tr-lab">付出</span>
              <div class="sp-goods">${goods(ev.get)}</div>
            </div>
          </div>`,
          accent: '#3a8fb5',
          dur: 4800,
          onShow: () => sfx.coin(),
        });
        break;
      }
      case 'turnEnd':
        animStep((done) => { showTurnBanner(ev.to); done(); });
        break;
      // 最长道路 / 最大军队易主：中央公告（+2 分的大事件，值得全桌看清）
      case 'award': {
        const film = roadAwardScene(ev);
        if (film) {
          const winner = S.players[ev.player];
          const previous = S.players[ev.from];
          const title = winner
            ? `${winner.name} ${previous ? '夺得' : '获得'}最长道路 · ${ev.n} 段 · +2 分`
            : `${previous.name} 失去最长道路 · 奖励空置`;
          stepSpotlight({
            kind: 'card', progressCard: film, accent: winner?.color || '#bb6742',
            title, dur: durationSeconds(film) * 1000,
          });
          break;
        }
        const meta = ev.award === 'largestArmy'
          ? { icon: ic('swords'), name: '最大军队' }
          : { icon: ic('road'), name: '最长道路' };
        if (ev.player === null || ev.player === undefined) {
          stepSpotlight({
            kind: 'banner',
            icon: meta.icon,
            title: `${meta.name}奖励空置`,
            sub: '道路被截断，长度并列',
            accent: '#8d939c',
            dur: 2800,
          });
        } else {
          const p = S.players[ev.player];
          stepSpotlight({
            kind: 'banner',
            icon: meta.icon,
            title: `${p.name} ${ev.from !== null && ev.from !== undefined ? '夺得' : '获得'}${meta.name}！`,
            sub: ev.award === 'largestArmy'
              ? `已出动 ${ev.n} 名骑士 · +2 分`
              : `连续 ${ev.n} 段道路 · +2 分`,
            accent: p.color,
            dur: 3200,
            onShow: () => sfx.fanfare(),
          });
        }
        break;
      }
      // 特别建设阶段开启（5-6 人）：轻量横幅提示，不打断节奏
      case 'sbStart':
        animStep((done) => {
          showSbBanner('特别建设阶段');
          sfx.sbStart();
          setTimeout(done, 700); // 若自己是首位建设者，随后的个人横幅稍后接上
        });
        break;
      // 发明家：两枚数字令牌互飞对调（不再整盘重建）
      case 'inventor':
        animStep((done) => {
          sfx.card();
          swapNumberTokens(ev.h1, ev.h2, done);
        });
        break;
      case 'robber':
        if (isRobberFlee(ev)) { // 被骑士驱逐后的那次移动：强盗连滚带爬逃到新地块
          animStep((done) => {
            sfx.robber();
            playRobberFlee().then(done);
          });
        } else animStep((done) => { sfx.robber(); done(); });
        break;
      // 基础版发展卡打出：中央大卡演出
      case 'playDev':
        if (hasCardScene(ev.card)) { stepCardScene(ev); break; }
        stepSpotlight({
          kind: 'card',
          title: `${S.players[ev.player].name} 打出发展卡`,
          img: `/assets/opt/dev-${DEV_ASSET[ev.card] || 'knight'}.webp`,
          name: DEV_META[ev.card]?.name || '',
          desc: DEV_META[ev.card]?.desc || '',
          accent: '#8a5fc0',
          dur: 3600,
          onShow: () => sfx.card(),
        });
        break;
      // ---- 城市与骑士 ----
      case 'legion':
        if (ev.seq === mergedLegionSeq) break; // 已并进军阀的过场
        stepSpotlight(chapterItem('legion', `${S.players[ev.player].name} 首次激活骑士`, '#eaa548'));
        break;
      case 'ship': {
        const near = ev.pos === S.ck.barbarians.track - 1;
        animStep(async done => {
          try {
            sfx.ship();
            await advanceShip(ev);
            if (near) await new Promise(resolve => setTimeout(resolve, 350));
          } finally {
            done();
          }
        });
        if (near) stepSpotlight(chapterItem('storm', '海盗距离登陆仅剩一格', '#d75049'));
        break;
      }
      case 'barbarian':
        stepRaidScene(ev);
        break;
      case 'pillage':
        stepRaidScene({ ...ev, downgraded: S.buildings[ev.vertex]?.type === 'settlement' });
        break;
      case 'saboteur':
        animStep((done) => {
          for (const i of ev.players) floatOverPlayer(i, `${ic('fire')}弃一半`);
          done();
        });
        break;
      case 'defender':
        stepSpotlight(chapterItem('triumph', `${S.players[ev.player].name} 成为卡坦守护者 · +1 分`, '#ffd584'));
        break;
      case 'metropolis': {
        if (ev.from != null && ev.from !== ev.player) {
          const city = TRACK_META[ev.track].name + '大都会';
          stepSpotlight(chapterItem('metroLoss', `${S.players[ev.player].name} 从 ${S.players[ev.from].name} 手中夺走了${city} · +2 分`, '#e27965'));
          break;
        }
        const key = 'metro-' + ev.track;
        stepSpotlight({
          kind: 'card', progressCard: key,
          title: S.players[ev.player].name + ' 建立了' + TRACK_META[ev.track].name + '大都会 · +2 分',
          name: '', desc: '', accent: TRACK_META[ev.track].color,
          dur: durationSeconds(key) * 1000,
        });
        break;
      }
      case 'progressVP':
      case 'playProgress': {
        const legion = ev.card === 'warlord'
          && S.events.find((e) => e.type === 'legion' && e.seq === ev.seq + 1 && e.player === ev.player);
        if (legion) mergedLegionSeq = legion.seq;
        stepCardScene(ev, legion
          ? chapterItem('legion', `${S.players[ev.player].name} 打出军阀 · 首次激活骑士`, '#eaa548')
          : null);
        break;
      }
      default:
        break;
    }
  }
  // 第二阶段：抽进步卡的飞牌等所有资源飞牌落地后再逐张播放（先发资源，再发进步卡）
  if (progressEvents.length) {
    animStep((done) => setTimeout(done, Math.max(0, lastFlightEnd + 350 - Date.now())));
    for (const ev of progressEvents) {
      const { player, deck } = ev;
      animStep((done) => {
        // 新卡藏到飞牌落地才出现（revealProgress）；无动画则立即结清
        if (!flyProgressCard(deck, player, () => revealProgress(player))) {
          floatOverPlayer(player, `${ic('cardback')}+1`);
          revealProgress(player);
        }
        setTimeout(done, 450);
      });
    }
  }
  // 兜底结清由看门狗负责（registerPendingGains 登记 pending 时武装）：
  // 它只在时间线空闲且天上没有飞牌时才动手，后续批次排队多久都不会被提前结清
}

function showTurnBanner(to) {
  const p = S.players[to];
  const mine = to === myIndex;
  // 轮到自己时中央大掷骰按钮（含「你的回合」字样）就是回合提醒，横幅会与其重叠，不再显示
  if (!mine) {
    const banner = $('turn-banner');
    const inner = banner.querySelector('.turn-banner-inner');
    inner.textContent = `轮到 ${p.name} 的回合`;
    inner.classList.remove('mine');
    paintBannerColor(inner, p.color);
    banner.classList.remove('show');
    void banner.offsetWidth;
    banner.classList.add('show');
    clearTimeout(banner._timer);
    banner._timer = setTimeout(() => banner.classList.remove('show'), 4600);
  }

  // 新玩家卡片闪烁 + 骰子传递飘字
  const card = $(`player-card-${to}`);
  if (card) {
    card.classList.remove('turn-flash');
    void card.offsetWidth;
    card.classList.add('turn-flash');
  }
  floatOverPlayer(to, ic('dice'));
}

// 横幅底色使用玩家颜色；浅色（如白色玩家）自动改用深色文字
function paintBannerColor(inner, color) {
  inner.style.background = `linear-gradient(135deg, ${color}e6, ${color}b0)`;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const light = 0.299 * r + 0.587 * g + 0.114 * b > 186;
  inner.style.color = light ? '#334' : '#fff';
  inner.style.textShadow = light ? 'none' : '0 2px 6px rgba(0,0,0,.35)';
}

// 开场点名先手：自己先手时用大号字
function showStartBanner(first) {
  const p = S.players[first];
  const mine = first === myIndex;
  const banner = $('turn-banner');
  const inner = banner.querySelector('.turn-banner-inner');
  inner.textContent = mine ? '你先放置' : `${p.name} 先放置`;
  inner.classList.toggle('mine', mine);
  paintBannerColor(inner, p.color);
  banner.classList.remove('show');
  void banner.offsetWidth;
  banner.classList.add('show');
  clearTimeout(banner._timer);
  banner._timer = setTimeout(() => banner.classList.remove('show'), 4600);
  const card = $(`player-card-${first}`);
  if (card) {
    card.classList.remove('turn-flash');
    void card.offsetWidth;
    card.classList.add('turn-flash');
  }
}

// 特别建设阶段横幅（5-6 人）：琥珀色，区别于回合横幅的玩家色
function showSbBanner(text, mine = false) {
  const banner = $('turn-banner');
  const inner = banner.querySelector('.turn-banner-inner');
  inner.textContent = text;
  inner.classList.toggle('mine', mine);
  inner.style.background = 'linear-gradient(135deg, rgba(201,138,42,.92), rgba(160,100,20,.82))';
  inner.style.color = '#fff';
  inner.style.textShadow = '0 2px 6px rgba(0,0,0,.35)';
  banner.classList.remove('show');
  void banner.offsetWidth;
  banner.classList.add('show');
  clearTimeout(banner._timer);
  banner._timer = setTimeout(() => banner.classList.remove('show'), 4600);
}

// 建设窗口轮转检测：轮到自己时横幅+音效提醒（走动画队列，排在 sbStart 横幅之后）
let prevSbBuilder = null;
function checkSbWindow() {
  const sbNow = S.phase === 'play' && S.turn.state === 'specialBuild' && S.turn.sb
    ? S.turn.sb.queue[S.turn.sb.idx] : null;
  if (sbNow === prevSbBuilder) return;
  prevSbBuilder = sbNow;
  if (sbNow === myIndex && !isSpectating) {
    animStep((done) => {
      showSbBanner('轮到你建设了', true);
      sfx.sbCall();
      done();
    });
  }
}

// 产出飞卡：按掷骰点数反查产出该资源的地块，把资源图标从地块飞到底部对应手牌
const RES_TERRAIN = {
  wood: 'forest', brick: 'hills', sheep: 'pasture', wheat: 'fields', ore: 'mountains',
  paper: 'forest', cloth: 'pasture', coin: 'mountains', // CK：城市在对应地形产出商品，同样从该地块飞出
};
// ---------- 飞牌物理：通用抛掷关键帧 ----------
// 产出、偷牌、进步卡/发展卡发放、垄断收牌共用同一套运动模型，整段按物理算好后交给 WAAPI 线性播放
// （不拼接多段缓动，段与段之间没有速度跳变）。屏幕采用斜俯视机位：高度 h 映射为屏幕上移与放大。
//   起手（pre）：
//     pop  从地块里立起来（rotateX 从躺平翻到面朝镜头），匀减速上抛到悬停高度，再悬停片刻让人看清（产出）
//     tug  被拽：沿航线方向被拉出一截又被扯回，拉两下第三下才挣脱（偷牌 / 垄断上缴）
//     deal 从牌堆或手里抬起（发牌）
//   抛飞：地面投影沿直线匀速略带空气阻力地飞向目标，高度走抛物线落地归零；
//         整张牌绕法线自转约一圈、落地回正，并带越飞越小的三维翻摆
//   落地：按 targetScale 收拢（飞进自己手牌时正好变成那张卡）；fadeOut 则末段渐隐（飞进别人的面板）
const TOSS = { hover: 26, camY: 1, camZ: 520, drag: 0.9 };
const TOSS_PRE = { pop: [0.16, 0.3], tug: [0.3, 0.36], deal: [0.1, 0.16], none: [0, 0] }; // [起手结束, 出手时刻]
function tossKeyframes(from, to, o = {}) {
  const { dur = 1500, pre = 'pop', targetScale = 1, fadeOut = false, idx = 0, spin = 1, hover = TOSS.hover } = o;
  const [P1, LAUNCH] = TOSS_PRE[pre] || TOSS_PRE.none;
  const { camY, camZ, drag } = TOSS;
  const dx = to.x - from.x, dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const ux = dist ? dx / dist : 0, uy = dist ? dy / dist : 0;   // 航线方向
  const nx = -uy, ny = ux;                                       // 航线法向
  // 每张略有不同：拱高、横向偏摆、自转方向与初始歪斜
  const peak = Math.min(230, Math.max(90, dist * 0.3)) * (0.88 + Math.random() * 0.24);
  const side = (Math.random() - 0.5) * 36 * (idx ? 1 : 0.4);
  const spinDir = Math.random() < 0.5 ? -1 : 1;
  const theta0 = (Math.random() - 0.5) * 40;
  const wobX = 14 + Math.random() * 10, wobY = 10 + Math.random() * 8;
  const wobPhase = Math.random() * Math.PI * 2;
  const pull = pre === 'tug' ? 20 : 0;                          // 被拽出的距离 px
  const frames = [];
  const N = Math.ceil(dur / (1000 / 60));
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    let gx = 0, gy = 0, h = 0, sc = 1, op = 1, rz = theta0, rx = 0, ry = 0;
    if (t < P1) {
      const u = t / P1;
      if (pre === 'pop') {
        h = hover * (2 * u - u * u);                    // 上抛减速到顶
        rx = -78 * (1 - u) * (1 - u);                   // 从躺平翻立起来，越到后面越慢
        sc = 0.55 + 0.45 * (1 - (1 - u) * (1 - u));
        op = Math.min(1, u * 2.4);
      } else if (pre === 'tug') {
        const d = Math.abs(Math.sin(Math.PI * 2.5 * u)) * (0.45 + 0.55 * u) * pull; // 拉两下又被扯回，第三下拽出
        gx = ux * d; gy = uy * d;
        h = hover * u * u;
        rz = theta0 * u + 7 * Math.sin(Math.PI * 5 * u) * (1 - u * 0.5);
        sc = 0.9 + 0.1 * u;
        op = Math.min(1, u * 3);
      } else if (pre === 'deal') {
        h = hover * (2 * u - u * u);
        sc = 0.85 + 0.15 * (1 - (1 - u) * (1 - u));
        rz = theta0 * u;
        op = Math.min(1, u * 3);
      }
    } else if (t < LAUNCH) {
      const u = (t - P1) / (LAUNCH - P1);
      gx = ux * pull; gy = uy * pull;
      h = hover + 3 * Math.sin(u * Math.PI * 2);      // 悬停轻浮
      rz = theta0 + 4 * Math.sin(u * Math.PI * 2);
    } else {
      const u = (t - LAUNCH) / (1 - LAUNCH);
      const p = (1 - Math.exp(-drag * u)) / (1 - Math.exp(-drag)); // 空气阻力：越飞越慢一点
      gx = dx * p + nx * side * Math.sin(Math.PI * p) + ux * pull * (1 - p);
      gy = dy * p + ny * side * Math.sin(Math.PI * p) + uy * pull * (1 - p);
      h = hover * (1 - u) + 4 * peak * u * (1 - u);   // 抛物线，落地时 h = 0
      rz = theta0 + (spinDir * 360 * spin - theta0) * p; // 自转，落地时回正
      const fade = (1 - u) * (1 - u);                 // 翻摆越飞越小，临近目标归零
      rx = wobX * Math.sin(u * Math.PI * 3 + wobPhase) * fade;
      ry = wobY * Math.sin(u * Math.PI * 2.4 + wobPhase * 0.7) * fade;
      sc = 1 + (targetScale - 1) * p * p;             // 接近目标才向目标尺寸收拢
      if (fadeOut) op = 1 - Math.max(0, (u - 0.82) / 0.18) * 0.85; // 末段渐隐没入
    }
    const scale = sc * (1 + h / camZ);
    frames.push({
      offset: t, opacity: op,
      transform: `translate3d(${gx.toFixed(1)}px, ${(gy - h * camY).toFixed(1)}px, 0) perspective(600px) `
        + `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
    });
  }
  return frames;
}
// 抛开（弃牌）：从手里随机方向甩出去，重力坠落、三轴翻滚，掉出桌面范围后淡出
function tossAwayKeyframes(o = {}) {
  const { dur = 900 } = o;
  const g = 2200;                                              // px/s²
  const vx = (Math.random() - 0.5) * 460;
  const vy = -(240 + Math.random() * 180);                     // 向上为负
  const wz = (Math.random() - 0.5) * 760, wx = (Math.random() - 0.5) * 520, wy = (Math.random() - 0.5) * 520; // 角速度 deg/s
  const T = dur / 1000;
  const frames = [];
  const N = Math.ceil(dur / (1000 / 60));
  for (let k = 0; k <= N; k++) {
    const t = (k / N) * T;
    const x = vx * (1 - Math.exp(-1.4 * t)) / 1.4;              // 水平带阻力
    const y = vy * t + 0.5 * g * t * t;
    const sc = 0.6 + 0.4 * Math.min(1, t / 0.1);                // 离手瞬间长到实际大小
    const op = Math.min(1, t / 0.06) * Math.max(0, 1 - Math.max(0, y - 120) / 140);
    frames.push({
      offset: k / N, opacity: op,
      transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) perspective(600px) `
        + `rotateX(${(wx * t).toFixed(1)}deg) rotateY(${(wy * t).toFixed(1)}deg) rotateZ(${(wz * t).toFixed(1)}deg) scale(${sc.toFixed(3)})`,
    });
  }
  return frames;
}
// 岛屿中心的屏幕坐标（银行发牌的出发点；ck 的 viewBox 向左多扩了海面，不能用容器中心），夹在可视范围内
function islandCenterScreen() {
  const wrap = $('board-area').getBoundingClientRect();
  let x = wrap.left + wrap.width / 2, y = wrap.top + wrap.height * 0.44;
  const ctm = $('board').getScreenCTM();
  if (ctm && S?.board?.hexes.length) {
    const mx = S.board.hexes.reduce((a, h) => a + h.x, 0) / S.board.hexes.length;
    const my = S.board.hexes.reduce((a, h) => a + h.y, 0) / S.board.hexes.length;
    const p = new DOMPoint(mx, my).matrixTransform(ctm);
    x = Math.min(Math.max(p.x, wrap.left + wrap.width * 0.2), wrap.left + wrap.width * 0.8);
    y = Math.min(Math.max(p.y, wrap.top + wrap.height * 0.25), wrap.top + wrap.height * 0.7);
  }
  return { x, y };
}

function flyResourceFromHex(res, n, player, rollTotal = lastDiceTotal, source = null) {
  if (!S) return false;
  if (source === 'aqueduct') return flyAqueductCard(res, player);
  if (!rollTotal) return false;
  // 该玩家的建筑相邻的地块集合（商品只有城市产出，只算城市旁）
  const isCommodity = res === 'paper' || res === 'cloth' || res === 'coin';
  const mine = new Set();
  for (const [vid, b] of Object.entries(S.buildings)) {
    if (b.player !== player) continue;
    if (isCommodity && b.type !== 'city') continue;
    for (const hid of S.board.vertices[vid].hexes) mine.add(hid);
  }
  const hexes = S.board.hexes.filter(
    (h) => h.number === rollTotal && h.terrain === RES_TERRAIN[res] && h.id !== S.robber
      && mine.has(h.id),
  );
  if (!hexes.length) return false;
  // 目标：自己 → 对应手牌卡；别人 → 其状态栏玩家卡片
  const targetEl = player === myIndex
    ? document.querySelector(`#hand-cards .res-card.res-${res}`)
    : $(`player-card-${player}`);
  if (!targetEl) return false;
  const rect = targetEl.getBoundingClientRect();
  const ex = rect.left + rect.width / 2;
  const ey = rect.top + rect.height / 2;
  const shown = Math.min(n, 6);
  // 先算好全部起点，任一缺失则整体回落飘字（避免飞了一半发现算不出坐标）
  const froms = [];
  for (let i = 0; i < shown; i++) {
    const from = hexPixelPosition(hexes[i % hexes.length].id, $('board'));
    if (!from) return false;
    froms.push(from);
  }
  // 目标大小：飞到自己手牌时缩放到与手牌卡一样大，落下去就「变成」那张卡；飞向别人面板时收小
  const targetScale = player === myIndex ? Math.min(1.5, Math.max(0.8, rect.width / 50)) : 0.5;
  for (let i = 0; i < shown; i++) {
    const from = froms[i];
    const f = document.createElement('div');
    f.className = 'fly-rescard';
    f.style.backgroundImage = `url("/assets/opt/resource-${res}.webp")`;
    f.style.left = `${from.x}px`;
    f.style.top = `${from.y}px`;
    document.body.appendChild(f);
    f.animate(tossKeyframes(from, { x: ex, y: ey }, { dur: FLY_MS, pre: 'pop', targetScale, fadeOut: targetScale < 1, idx: i }), {
      duration: FLY_MS, delay: i * FLY_STAGGER, easing: 'linear', fill: 'both',
    });
    flightStarted(player === myIndex ? res : null);
    const isLast = i === shown - 1;
    // 落地回调用 setTimeout 而非 anim.onfinish：页面被遮挡/切走时 finish 事件不触发，牌会永远悬着
    setTimeout(() => {
      if (!f.isConnected) return; // 对局重置已清场：计数器已整体复位，不再结算
      f.remove();
      flightEnded(player === myIndex ? res : null);
      // 落地才 +1：先解锁数字（renderHand/renderPlayers 重绘并 bump），再撒一圈金光
      sfx.gainTick(i);
      revealGain(player, res);
      if (isLast) for (let k = shown; k < n; k++) revealGain(player, res); // 超出 6 张的部分随末张结清
      sparkleAt(ex, ey);
      const c = player === myIndex
        ? document.querySelector(`#hand-cards .res-card.res-${res}`)
        : $(`player-card-${player}`);
      if (c) {
        c.classList.remove('bump');
        void c.offsetWidth;
        c.classList.add('bump');
      }
    }, FLY_MS + i * FLY_STAGGER);
  }
  return true;
}

// ---------- 弃牌动画 ----------
// 弃牌信息公开：真实卡面从玩家处（自己=手牌区，别人=状态栏卡片）向四周抛散坠落淡出
function flyDiscardCards(playerIdx, cards) {
  const el = stealAnchorEl(playerIdx);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  if (!r.width) return false;
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const list = [];
  for (const [res, n] of Object.entries(cards)) for (let k = 0; k < n; k++) list.push(res);
  const shown = list.slice(0, 8); // 最多抛 8 张，再多视觉上已无增益
  shown.forEach((res, i) => {
    const f = document.createElement('div');
    f.className = 'fly-discard';
    f.style.backgroundImage = `url("/assets/opt/resource-${res}.webp")`;
    f.style.left = `${cx}px`;
    f.style.top = `${cy}px`;
    document.body.appendChild(f);
    // 每张随机方向甩出，重力坠落、翻滚、掉出桌面淡出
    f.animate(tossAwayKeyframes({ dur: 900 }), { duration: 900, delay: i * 90, easing: 'linear', fill: 'both' });
    setTimeout(() => f.remove(), 900 + i * 90); // 不用 onfinish：页面不可见时不触发
  });
  if (list.length > shown.length) floatOverPlayer(playerIdx, `−${list.length}`);
  return true;
}

// ---------- 偷牌动画 ----------
// 一张卡背从受害者处被「拔出来」（挣扎抖动），沿弧线飞给偷牌者；全程只见卡背不剧透。
// 锚点：当事人是自己时用底部手牌区，别人用其状态栏卡片。
const STEAL_MS = 1300;
function stealAnchorEl(idx) {
  return idx === myIndex ? $('hand-cards') : $(`player-card-${idx}`);
}
function flyStealCard(fromIdx, toIdx, onArrive = null) {
  const fromEl = stealAnchorEl(fromIdx);
  const toEl = stealAnchorEl(toIdx);
  if (!fromEl || !toEl) return false;
  const fr = fromEl.getBoundingClientRect();
  const tr = toEl.getBoundingClientRect();
  if (!fr.width || !tr.width) return false;
  const from = { x: fr.left + fr.width / 2, y: fr.top + fr.height / 2 };
  const to = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
  // 受害者卡片抖一下：牌被人抽走了
  fromEl.classList.remove('stolen-shake');
  void fromEl.offsetWidth;
  fromEl.classList.add('stolen-shake');
  const f = document.createElement('div');
  f.className = 'fly-stealcard';
  f.style.left = `${from.x}px`;
  f.style.top = `${from.y}px`;
  document.body.appendChild(f);
  // 被拽：沿航线方向拉两下又被扯回（受害者面板同步抖动），第三下挣脱后抛向偷牌者，卡背自转一圈落进面板
  f.animate(tossKeyframes(from, to, { dur: STEAL_MS, pre: 'tug', targetScale: toIdx === myIndex ? 0.9 : 0.55, fadeOut: true }), {
    duration: STEAL_MS, easing: 'linear', fill: 'both',
  });
  flightStarted();
  setTimeout(() => { // 不用 onfinish：页面不可见时不触发
    if (!f.isConnected) return; // 对局重置已清场
    f.remove();
    flightEnded();
    onArrive?.(); // 落地才结清数字：对应资源卡随重绘 bump +1
    sparkleAt(to.x, to.y);
    // 结清过程中面板可能已重绘，重新取一次锚点（旧引用可能已脱离文档，bump 就看不见了）
    replayAnim(stealAnchorEl(toIdx), 'bump');
  }, STEAL_MS);
  return true;
}

// ---------- 垄断收牌 ----------
// 各受害者面板各飞出自己上缴的那几张真实卡面（垄断公开资源种类），被拽出来后抛给发动者；最多 8 张
function flyMonopolyCards(player, res, from) {
  if (!from) return false;
  const toEl = (player === myIndex && document.querySelector(`#hand-cards .res-card.res-${res}`)) || stealAnchorEl(player);
  if (!toEl) return false;
  const tr = toEl.getBoundingClientRect();
  if (!tr.width) return false;
  const to = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
  const targetScale = player === myIndex ? Math.min(1.5, Math.max(0.8, tr.width / 50)) : 0.5;
  const list = [];
  for (const [i, n] of Object.entries(from)) for (let k = 0; k < n; k++) list.push(+i);
  const shown = list.slice(0, 8);
  if (!shown.length) return false;
  const MONO_MS = 1300, MONO_STAGGER = 150;
  let launched = 0;
  shown.forEach((victim, k) => {
    const el = stealAnchorEl(victim);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    if (k === shown.indexOf(victim)) replayAnim(el, 'stolen-shake');
    const f = document.createElement('div');
    f.className = 'fly-rescard';
    f.style.backgroundImage = `url("/assets/opt/resource-${res}.webp")`;
    f.style.left = `${r.left + r.width / 2}px`;
    f.style.top = `${r.top + r.height / 2}px`;
    document.body.appendChild(f);
    f.animate(tossKeyframes({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, to,
      { dur: MONO_MS, pre: 'tug', targetScale, fadeOut: player !== myIndex, idx: k }), {
      duration: MONO_MS, delay: k * MONO_STAGGER, easing: 'linear', fill: 'both',
    });
    launched++;
    flightStarted();
    setTimeout(() => {
      if (!f.isConnected) return;
      f.remove();
      flightEnded();
      sfx.gainTick(k);
      sparkleAt(to.x, to.y);
      replayAnim((player === myIndex && document.querySelector(`#hand-cards .res-card.res-${res}`)) || stealAnchorEl(player), 'bump');
    }, MONO_MS + k * MONO_STAGGER);
  });
  return launched > 0;
}

// ---------- 发展卡发放（基础版） ----------
// 银行从桌子中央（岛心）发一张卡背给买家：自己飞进底栏发展卡区，别人飞到其面板；落地才让新卡出现 / 计数 +1
function flyDevCard(player, onArrive = null) {
  let toEl;
  if (player === myIndex) {
    toEl = ['dev-cards', 'btn-buydev', 'hand-cards'].map((id) => $(id)).find((el) => el && el.getBoundingClientRect().width > 0);
  } else {
    toEl = $(`player-card-${player}`);
  }
  if (!toEl) return false;
  const tr = toEl.getBoundingClientRect();
  if (!tr.width) return false;
  const from = islandCenterScreen();
  const to = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
  const f = document.createElement('div');
  f.className = 'fly-stealcard deal';
  f.style.left = `${from.x}px`;
  f.style.top = `${from.y}px`;
  document.body.appendChild(f);
  const DEAL_MS = 1200;
  f.animate(tossKeyframes(from, to, { dur: DEAL_MS, pre: 'deal', targetScale: player === myIndex ? 1.1 : 0.55, fadeOut: true }), {
    duration: DEAL_MS, easing: 'linear', fill: 'both',
  });
  flightStarted();
  setTimeout(() => {
    if (!f.isConnected) return;
    f.remove();
    flightEnded();
    onArrive?.();
    sparkleAt(to.x, to.y);
    replayAnim(player === myIndex ? $('dev-cards') : $(`player-card-${player}`), 'bump');
  }, DEAL_MS);
  return true;
}

// ---------- 引水渠取牌 ----------
// 科学 3 级的引水渠：无产出时任选的那张资源从科学牌堆（引水渠所属轨道）带着水光飞出
function flyAqueductCard(res, player) {
  const from = deckPixelPosition('science', $('board')) || islandCenterScreen();
  const toEl = (player === myIndex && document.querySelector(`#hand-cards .res-card.res-${res}`)) || stealAnchorEl(player);
  if (!toEl) return false;
  const tr = toEl.getBoundingClientRect();
  if (!tr.width) return false;
  const to = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
  const targetScale = player === myIndex ? Math.min(1.5, Math.max(0.8, tr.width / 50)) : 0.5;
  const f = document.createElement('div');
  f.className = 'fly-rescard aqua';
  f.style.backgroundImage = `url("/assets/opt/resource-${res}.webp")`;
  f.style.left = `${from.x}px`;
  f.style.top = `${from.y}px`;
  document.body.appendChild(f);
  f.animate(tossKeyframes(from, to, { dur: FLY_MS, pre: 'pop', targetScale, fadeOut: player !== myIndex }), {
    duration: FLY_MS, easing: 'linear', fill: 'both',
  });
  flightStarted(player === myIndex ? res : null);
  sfx.aqueduct();
  setTimeout(() => {
    if (!f.isConnected) return;
    f.remove();
    flightEnded(player === myIndex ? res : null);
    sfx.gainTick(2);
    revealGain(player, res);
    sparkleAt(to.x, to.y, 'aqua');
    replayAnim((player === myIndex && document.querySelector(`#hand-cards .res-card.res-${res}`)) || stealAnchorEl(player), 'bump');
  }, FLY_MS);
  return true;
}

// 落点金光四溅（轻量：几个小光点向四周飞散）
function sparkleAt(x, y, tone = '') {
  for (let i = 0; i < 6; i++) {
    const s = document.createElement('div');
    s.className = `spark${tone ? ` ${tone}` : ''}`;
    const a = (Math.PI * 2 * i) / 6 + Math.random() * 0.8;
    const d = 26 + Math.random() * 22;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.setProperty('--sx', `${Math.cos(a) * d}px`);
    s.style.setProperty('--sy', `${Math.sin(a) * d - 10}px`);
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 700);
  }
}

// 只有抽牌从牌堆飞向玩家，始终显示牌背。
function flyProgressCard(deck, playerIdx, onArrive) {
  const meta = TRACK_META[deck];
  const deckPos = deckPixelPosition(deck, $('board'));
  const panel = $(`player-card-${playerIdx}`);
  if (!meta || !deckPos || !panel) return false;
  const r = panel.getBoundingClientRect();
  const from = deckPos;
  const to = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  const f = document.createElement('div');
  f.className = 'fly-progcard back';
  f.style.background = meta.color;
  const em = document.createElement('img');
  em.src = `/assets/opt/progress-${deck}.webp`;
  f.appendChild(em);
  f.style.left = `${from.x}px`;
  f.style.top = `${from.y}px`;
  document.body.appendChild(f);
  f.animate(tossKeyframes(from, to, { dur: 1300, pre: 'deal', targetScale: 0.6, fadeOut: true }), {
    duration: 1300, easing: 'linear', fill: 'both',
  });
  flightStarted();
  setTimeout(() => { // 不用 onfinish：页面不可见时不触发
    if (!f.isConnected) return; // 对局重置已清场
    f.remove();
    flightEnded();
    onArrive?.(); // 落地才结算：新卡此刻出现在底栏 / 🎴 计数 +1
  }, 1300);
  return true;
}

// html 只拼接内部常量（图标 img / emoji / 数字），无用户输入
// 在屏幕坐标放一个放大爆开的表情（毁城等强反馈）
function burstAt(x, y, icon) {
  const b = document.createElement('div');
  b.className = 'fx-burst';
  b.innerHTML = ic(icon);
  b.style.left = `${x}px`;
  b.style.top = `${y}px`;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 1200);
}
function shakeBoard() {
  const el = $('board-area');
  if (!el) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
  setTimeout(() => el.classList.remove('shake'), 500);
}

function floatOverPlayer(playerIdx, html) {
  const card = $(`player-card-${playerIdx}`);
  if (!card) return;
  const rect = card.getBoundingClientRect();
  const f = document.createElement('div');
  f.className = 'floater';
  f.innerHTML = html;
  f.style.left = `${rect.left - 60 + Math.random() * 30}px`;
  // 垂直锚定在卡片中线，配合较小的上飘幅度，保证全程贴着自己的卡片
  f.style.top = `${rect.top + rect.height / 2 - 4}px`;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 5000);
}
