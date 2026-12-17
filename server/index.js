// HTTP 静态服务 + Socket.IO 房间管理
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import { Server } from 'socket.io';
import { syncRollReminder } from './rollReminder.js';
import { Game } from './game.js';
import { PLAYER_COLORS, COLOR_NAMES } from './constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
// 只压缩网页和脚本等文本，已编码的图片、字体和音频直接发送。
app.use(compression());
const staticOpts = {
  setHeaders(res, filePath) {
    // html/js/css 每次都向服务器校验新鲜度（ETag 304，代价极小）：
    // 否则 Chrome 按启发式缓存旧 JS，部署新版后会出现新旧代码混跑（渲染中断、弹窗不出）
    if (/\.(html|js|css)$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
    else res.setHeader('Cache-Control', 'public, max-age=86400'); // 插画/音频缓存一天
  },
};
app.use(express.static(path.join(__dirname, '..', 'public'), staticOpts));
// three.js（3D 强盗）：直接提供依赖里的 ES 模块，无构建步骤；前端经 import map 解析 'three'
const THREE_DIR = path.join(__dirname, '..', 'node_modules', 'three');
app.use('/vendor/three/build', express.static(path.join(THREE_DIR, 'build'), staticOpts));
app.use('/vendor/three/examples/jsm', express.static(path.join(THREE_DIR, 'examples', 'jsm'), staticOpts));

const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 20000 });

// code -> { code, hostToken, players: [{token, name, socketId, colorIdx}], game, picking, createdAt, spectators }
// picking：开局前的「选颜色/定先手」阶段 { colors: [colorIdx|null], first: -1 表示随机 }
// spectators：观战者 [{token, name, socketId}]
const rooms = new Map();

// 调试模式开关：默认开启，线上可用 DEV=0 关闭 createDevRoom
const DEV_ENABLED = process.env.DEV !== '0';

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

// 给房间内所有在线玩家发同一份数据；perPlayer 提供时按玩家下标生成各自的负载
function roomEmit(room, event, data, perPlayer = null) {
  room.players.forEach((p, i) => {
    if (p.socketId) io.to(p.socketId).emit(event, perPlayer ? perPlayer(i) : data);
  });
}

function emitSpectators(room, event, data) {
  if (!room.spectators) return;
  room.spectators.forEach((sp) => {
    if (sp.socketId) io.to(sp.socketId).emit(event, data);
  });
}

function roomLobbyState(room) {
  return {
    code: room.code,
    started: !!room.game,
    players: room.players.map((p, i) => ({
      name: p.name,
      connected: !!p.socketId,
      isHost: p.token === room.hostToken,
      index: i,
    })),
  };
}

// 带上 you（接收者自己的下标）：有人退出后下标会移动，客户端不能沿用旧值
function broadcastLobby(room) {
  const st = roomLobbyState(room);
  roomEmit(room, 'lobby', null, (i) => ({ ...st, you: i }));
}

// 特别建设窗口的无操作超时：开窗/每次操作后重新计时，先静默 SB_IDLE_MS，
// 再显示 SB_COUNTDOWN_MS 的倒计时，到点仍无操作则服务端自动结束该窗口
const SB_IDLE_MS = 15000;
const SB_COUNTDOWN_MS = 10000;

function clearSbTimer(room) {
  clearTimeout(room.sbTimer);
  room.sbTimer = null;
  room.sbDeadline = null;
}

// 与当前游戏状态同步计时器：在建设窗口内则（重新）起表，否则清掉
function syncSbTimer(room) {
  clearSbTimer(room);
  const g = room.game;
  if (!g || g.turn.state !== 'specialBuild') return;
  const builder = g.sbBuilder();
  const idx = g.turn.sb.idx;
  room.sbDeadline = Date.now() + SB_IDLE_MS + SB_COUNTDOWN_MS;
  room.sbTimer = setTimeout(() => {
    room.sbTimer = null;
    room.sbDeadline = null;
    // 期间对局已换/状态已变/窗口已推进：本次超时作废
    if (room.game !== g || g.turn.state !== 'specialBuild'
      || g.sbBuilder() !== builder || g.turn.sb.idx !== idx) return;
    try {
      g.addLog(`${g.players[builder].name} 超时未操作，建设窗口自动结束`);
      g.sbPass(builder);
    } catch (e) {
      console.error(e);
      return;
    }
    syncSbTimer(room); // 下一位建设者接着计时
    broadcastGame(room);
  }, SB_IDLE_MS + SB_COUNTDOWN_MS);
}

function broadcastGame(room) {
  if (!room.game) return;
  syncRollReminder(room, (data) => {
    roomEmit(room, 'rollReminder', data);
    emitSpectators(room, 'rollReminder', data);
  });
  const pub = room.game.publicState();
  const hostIndex = room.players.findIndex((p) => p.token === room.hostToken);
  // sbRemaining：建设窗口自动结束的剩余毫秒（发相对值，客户端按收到时刻换算，不受时钟偏差影响）
  const sbRemaining = room.sbDeadline ? Math.max(0, room.sbDeadline - Date.now()) : null;
  const extra = { hostIndex, sbRemaining, sbCountdownMs: SB_COUNTDOWN_MS };
  roomEmit(room, 'state', null, (i) => ({ ...pub, ...extra, you: room.game.privateState(i) }));
  // 观战者：公开状态，不含手牌；存根须与 privateState 同构（含 ck 商品与 progressCards）
  emitSpectators(room, 'state', {
    ...pub,
    ...extra,
    you: {
      spectating: true, index: -1, hand: room.game.blankHand(),
      devCards: [], progressCards: [], rates: {}, hints: {}, vpTotal: 0,
    },
  });
}

// 选颜色阶段的状态快照，发给房间内所有人
function pickingState(room) {
  return {
    palette: PLAYER_COLORS.map((c, i) => ({ color: c, name: COLOR_NAMES[i] })),
    players: room.players.map((p, i) => ({
      name: p.name,
      connected: !!p.socketId,
      isHost: p.token === room.hostToken,
      colorIdx: room.picking.colors[i],
      index: i,
    })),
    first: room.picking.first, // -1 = 随机
    mode: room.picking.mode,   // 'base' | 'ck'
  };
}

function broadcastPicking(room) {
  if (!room.picking) return;
  const st = pickingState(room);
  roomEmit(room, 'picking', null, (i) => ({ ...st, you: i }));
  emitSpectators(room, 'picking', { ...st, you: -1, spectating: true });
}

// 公开的「正在等待玩家」的房间：未开始、未满、且至少有一名在线玩家
function openRoomsList() {
  const list = [];
  for (const room of rooms.values()) {
    if (room.game || room.picking) continue;
    if (room.players.length >= 6) continue;
    if (!room.players.some((p) => p.socketId)) continue;
    const host = room.players.find((p) => p.token === room.hostToken) || room.players[0];
    list.push({ code: room.code, hostName: host ? host.name : '房间', count: room.players.length });
  }
  return list;
}

function broadcastOpenRooms() {
  io.emit('openRooms', openRoomsList());
}

// 表情包白名单（与客户端 main.js 的 EMOTES 保持一致）
const EMOTES = ['😄', '😂', '😭', '😡', '🤔', '😱', '👍', '👎', '👏', '🎉', '❤️', '🐑'];

// 定期清理超过 24 小时的房间
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.createdAt > 24 * 3600 * 1000) { clearSbTimer(room); clearTimeout(room.rollWait?.timer); rooms.delete(code); }
  }
}, 3600 * 1000);

io.on('connection', (socket) => {
  let myRoom = null;
  let myToken = null;

  const fail = (msg) => socket.emit('gameError', { msg });

  // 彻底离开当前（未开始的）房间：房主离开则移交，房间空了则删除
  function leaveCurrentRoom() {
    const room = myRoom;
    if (!room || room.game) return;
    const leftToken = myToken;
    const idx = room.players.findIndex((p) => p.token === leftToken);
    if (idx >= 0) room.players.splice(idx, 1);
    myRoom = null;
    myToken = null;
    if (room.players.length === 0) {
      rooms.delete(room.code);
    } else {
      if (room.hostToken === leftToken) room.hostToken = room.players[0].token;
      broadcastLobby(room);
    }
  }

  socket.on('listRooms', () => socket.emit('openRooms', openRoomsList()));

  socket.on('createRoom', ({ name }) => {
    name = String(name || '').trim().slice(0, 12);
    if (!name) return fail('请输入昵称');
    const code = makeCode();
    const token = crypto.randomUUID();
    const room = {
      code, hostToken: token, game: null, picking: null, createdAt: Date.now(),
      players: [{ token, name, socketId: socket.id }],
    };
    rooms.set(code, room);
    myRoom = room;
    myToken = token;
    socket.emit('joined', { code, token, index: 0 });
    broadcastLobby(room);
    broadcastOpenRooms();
  });

  // 单人调试房：1 真人 + 3 NPC，直接进 play。dev 房不进大厅/开放列表，与正常流程隔离
  socket.on('createDevRoom', ({ name } = {}) => {
    if (!DEV_ENABLED) return fail('调试模式未启用');
    name = String(name || '调试').trim().slice(0, 12) || '调试';
    const code = makeCode();
    const token = crypto.randomUUID();
    const room = {
      code, hostToken: token, game: null, picking: null, createdAt: Date.now(),
      players: [{ token, name, socketId: socket.id }],
    };
    const infos = [{ name }, { name: '电脑1' }, { name: '电脑2' }, { name: '电脑3' }];
    room.game = new Game(infos, Math.random, 0, 'ck', { dev: true });
    room.game.devQuickStart();
    rooms.set(code, room);
    myRoom = room;
    myToken = token;
    socket.emit('joined', { code, token, index: 0 });
    broadcastGame(room);
  });

  socket.on('joinRoom', ({ code, name, token }) => {
    code = String(code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return fail('房间不存在');

    // 重连：token 匹配已有玩家
    const existing = token && room.players.find((p) => p.token === token);
    if (existing) {
      existing.socketId = socket.id;
      myRoom = room;
      myToken = existing.token;
      if (room.game) room.game.players[room.players.indexOf(existing)].connected = true;
      socket.emit('joined', { code, token: existing.token, index: room.players.indexOf(existing) });
      broadcastLobby(room);
      broadcastGame(room);
      broadcastPicking(room); // 若正处于选颜色阶段，重连后直接回到选择界面
      broadcastOpenRooms();
      return;
    }

    if (room.game) return fail('游戏已开始，无法加入');
    if (room.picking) return fail('房间正在选择颜色，无法加入');
    if (room.players.length >= 6) return fail('房间已满（最多 6 人）');
    name = String(name || '').trim().slice(0, 12);
    if (!name) return fail('请输入昵称');
    if (room.players.some((p) => p.name === name)) return fail('昵称已被使用');

    // 从大厅切换到别人的房间：先退出原房间
    if (myRoom && myRoom !== room && !myRoom.game) leaveCurrentRoom();

    const newToken = crypto.randomUUID();
    room.players.push({ token: newToken, name, socketId: socket.id });
    myRoom = room;
    myToken = newToken;
    socket.emit('joined', { code, token: newToken, index: room.players.length - 1 });
    broadcastLobby(room);
    broadcastOpenRooms();
  });

  socket.on('spectateRoom', ({ code, name }) => {
    code = String(code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return fail('房间不存在');
    if (!room.game && !room.picking) return fail('游戏尚未开始，可直接加入房间游玩');
    name = String(name || '').trim().slice(0, 12);
    if (!name) return fail('请输入昵称');
    const token = crypto.randomUUID();
    if (!room.spectators) room.spectators = [];
    room.spectators.push({ token, name, socketId: socket.id });
    myRoom = room;
    myToken = token;
    socket.emit('joined', { code, token, index: -1, spectating: true });
    broadcastGame(room);
    broadcastPicking(room);
    broadcastOpenRooms();
  });

  // 房主点「开始游戏」：先进入选颜色/定先手阶段，确认后才真正开局
  socket.on('startGame', () => {
    const room = myRoom;
    if (!room) return fail('尚未加入房间');
    if (room.hostToken !== myToken) return fail('只有房主可以开始游戏');
    if (room.game) return fail('游戏已开始');
    if (room.picking) return fail('已在选择颜色阶段');
    if (room.players.length < 2) return fail('至少需要 2 名玩家（3-4 人标准，5-6 人自动启用扩展）');
    room.picking = {
      // 上一局选过的颜色作为默认（重开一局时不用重选）
      colors: room.players.map((p) => (Number.isInteger(p.colorIdx) ? p.colorIdx : null)),
      first: -1,
      mode: room.lastMode || 'base', // 上一局的模式作为默认
    };
    broadcastPicking(room);
    broadcastOpenRooms(); // 选择阶段的房间不再对外开放
  });

  // 选颜色：点自己已选的颜色可取消，点空闲颜色为选中/换色
  socket.on('pickColor', ({ colorIdx }) => {
    const room = myRoom;
    if (!room || !room.picking) return;
    const idx = room.players.findIndex((pl) => pl.token === myToken);
    if (idx < 0) return;
    if (!Number.isInteger(colorIdx) || colorIdx < 0 || colorIdx >= PLAYER_COLORS.length) return;
    const colors = room.picking.colors;
    if (colors[idx] === colorIdx) {
      colors[idx] = null; // 再点一次取消
    } else {
      if (colors.some((c, i) => c === colorIdx && i !== idx)) return fail('该颜色已被别人选走');
      colors[idx] = colorIdx;
    }
    broadcastPicking(room);
  });

  // 房主选择游戏模式（基础版 / 城市与骑士）
  socket.on('pickMode', ({ mode }) => {
    const room = myRoom;
    if (!room || !room.picking) return;
    if (room.hostToken !== myToken) return fail('只有房主可以选择模式');
    if (mode !== 'base' && mode !== 'ck') return;
    room.picking.mode = mode;
    broadcastPicking(room);
  });

  // 房主指定起始玩家（-1 = 随机）
  socket.on('pickFirst', ({ index }) => {
    const room = myRoom;
    if (!room || !room.picking) return;
    if (room.hostToken !== myToken) return fail('只有房主可以指定起始玩家');
    if (!Number.isInteger(index) || index < -1 || index >= room.players.length) return;
    room.picking.first = index;
    broadcastPicking(room);
  });

  // 房主取消，退回等待大厅
  socket.on('pickCancel', () => {
    const room = myRoom;
    if (!room || !room.picking) return;
    if (room.hostToken !== myToken) return fail('只有房主可以取消');
    room.picking = null;
    roomEmit(room, 'pickingCancelled');
    emitSpectators(room, 'pickingCancelled');
    room.spectators = []; // 观战者已被告知观战结束，从房间移除，避免下次开局把他们拽回来
    broadcastLobby(room);
    broadcastOpenRooms();
  });

  // 房主确认：全员已选颜色后正式开局
  socket.on('pickConfirm', () => {
    const room = myRoom;
    if (!room || !room.picking) return;
    if (room.hostToken !== myToken) return fail('只有房主可以开始对局');
    const { colors, first, mode } = room.picking;
    if (colors.some((c) => c === null)) return fail('还有玩家未选颜色');
    const start = first >= 0 ? first : Math.floor(Math.random() * room.players.length);
    room.players.forEach((p, i) => { p.colorIdx = colors[i]; }); // 记住选择，下局作为默认
    room.lastMode = mode;
    room.game = new Game(
      room.players.map((p, i) => ({
        name: p.name,
        color: PLAYER_COLORS[colors[i]],
        colorName: COLOR_NAMES[colors[i]],
      })),
      Math.random,
      start,
      mode,
    );
    room.picking = null;
    clearSbTimer(room);
    broadcastLobby(room);
    broadcastGame(room);
    broadcastOpenRooms();
  });

  // 房主结束本局：清空对局，全体回到本房间的等待大厅，可重新开始
  socket.on('endGame', () => {
    const room = myRoom;
    if (!room) return fail('尚未加入房间');
    if (room.hostToken !== myToken) return fail('只有房主可以结束本局');
    if (!room.game) return fail('游戏尚未开始');
    room.game = null;
    syncRollReminder(room);
    clearSbTimer(room);
    roomEmit(room, 'returnToLobby');
    emitSpectators(room, 'returnToLobby');
    broadcastLobby(room);
    broadcastOpenRooms();
  });

  // 非房主主动退出（未开始的）房间
  socket.on('leaveRoom', () => {
    const room = myRoom;
    if (!room) return fail('尚未加入房间');
    if (room.game) return fail('对局进行中，无法退出');
    // 选颜色阶段有人退出：取消本次选择（colors 数组按玩家下标对应，人变了就不再有效）
    if (room.picking) {
      room.picking = null;
      for (const p of room.players) {
        if (p.socketId && p.token !== myToken) io.to(p.socketId).emit('pickingCancelled');
      }
    }
    socket.emit('leftRoom');
    leaveCurrentRoom(); // 内部处理：移除玩家、空房删除、房主移交、广播大厅
    broadcastOpenRooms();
  });

  // 房主销毁房间：房间直接删除，全员回到首页
  socket.on('destroyRoom', () => {
    const room = myRoom;
    if (!room) return fail('尚未加入房间');
    if (room.hostToken !== myToken) return fail('只有房主可以销毁房间');
    rooms.delete(room.code);
    clearSbTimer(room);
    roomEmit(room, 'roomDestroyed');
    emitSpectators(room, 'roomDestroyed');
    // 清空残留引用：其他成员的连接仍握着此 room，防止销毁后继续收发
    room.players = [];
    room.game = null;
    syncRollReminder(room);
    room.picking = null;
    myRoom = null;
    myToken = null;
    broadcastOpenRooms();
  });

  socket.on('action', (data) => {
    const room = myRoom;
    if (!room || !room.game) return fail('游戏尚未开始');
    const p = room.players.findIndex((pl) => pl.token === myToken);
    if (p < 0) return fail('你不在该房间中');
    const g = room.game;
    try {
      switch (data?.type) {
        case 'setupSettlement': g.placeSetupSettlement(p, data.vertex); break;
        case 'setupRoad': g.placeSetupRoad(p, data.edge); break;
        case 'roll': g.roll(p); break;
        case 'discard': g.discard(p, data.resources || {}); break;
        case 'moveRobber': g.moveRobber(p, data.hex); break;
        case 'steal': g.steal(p, data.target); break;
        case 'buildRoad': g.buildRoad(p, data.edge); break;
        case 'buildSettlement': g.buildSettlement(p, data.vertex); break;
        case 'buildCity': g.buildCity(p, data.vertex); break;
        case 'buyDev': g.buyDev(p); break;
        case 'playDev': g.playDev(p, data.card, data.payload || {}); break;
        case 'bankTrade': g.bankTrade(p, data.give, data.get); break;
        case 'offerTrade': g.offerTrade(p, data.give, data.get); break;
        case 'cancelTrade': g.cancelTrade(p); break;
        case 'respondTrade': g.respondTrade(p, !!data.accept); break;
        case 'acceptTradeWith': g.acceptTradeWith(p, data.target); break;
        case 'endTurn': g.endTurn(p); break;
        case 'sbPass': g.sbPass(p); break;
        // ---- 城市与骑士 ----
        case 'buildKnight': g.buildKnight(p, data.vertex); break;
        case 'upgradeKnight': g.upgradeKnight(p, data.vertex); break;
        case 'activateKnight': g.activateKnight(p, data.vertex); break;
        case 'moveKnight': g.moveKnight(p, data.from, data.to); break;
        case 'chaseRobber': g.chaseRobber(p, data.vertex); break;
        case 'buyImprovement': g.buyImprovement(p, data.track); break;
        case 'buildWall': g.buildWall(p, data.vertex); break;
        case 'playProgress': g.playProgress(p, data.card, data.payload || {}); break;
        case 'aqueductPick': g.aqueductPick(p, data.res); break;
        case 'chooseCityLoss': g.chooseCityLoss(p, data.vertex); break;
        case 'placeDisplaced': g.placeDisplaced(p, data.vertex); break;
        case 'chooseMetropolis': g.chooseMetropolis(p, data.vertex); break;
        case 'pickCard': g.pickCard(p, data.card); break;
        case 'pickProgress': g.pickProgressCard(p, data.card); break;
        case 'progressDiscard': g.progressDiscardCard(p, data.card); break;
        case 'weddingGive': g.weddingGive(p, data.card); break;
        case 'harborGive': g.harborGive(p, data.res); break;
        case 'harborTake': g.harborTake(p, data.com); break;
        case 'defenderPick': g.defenderPickDeck(p, data.deck); break;
        case 'deserterPick': g.deserterPick(p, data.vertex); break;
        // ---- 调试模式（g.dev 为 false 时下列方法内部直接报错）----
        case 'devFill': g.devFill(0); break;
        case 'devGrantDev': g.devGrantDev(data.card); break;
        case 'devGrantProgress': g.devGrantProgress(data.card, data.to); break;
        case 'devSetDice': g.devSetDice(data.d1, data.d2, data.eventDie || null); break;
        case 'devGiveNPC': g.devGiveNPC(data.target, data.card, data.n || 1); break;
        default: return fail('未知操作');
      }
      // 特别建设阶段：动作结算后当前建设者已无事可做时自动推进
      g.sbAutoAdvance();
      syncSbTimer(room); // 开窗/推进/建设者每次操作都重新起表
      broadcastGame(room);
    } catch (e) {
      if (e.isGameError) fail(e.message);
      else {
        console.error(e);
        fail('服务器内部错误');
      }
    }
  });

  // 建设者在页面上有点击（不一定是游戏动作）：视为仍在思考，重新起表。
  // 客户端已按 ~1 秒节流；只回一个轻量 sbTimer 事件，不重发整份状态
  socket.on('sbActivity', () => {
    const room = myRoom;
    if (!room || !room.game) return;
    const p = room.players.findIndex((pl) => pl.token === myToken);
    const g = room.game;
    if (p < 0 || g.turn.state !== 'specialBuild' || g.sbBuilder() !== p) return;
    syncSbTimer(room);
    const payload = { sbRemaining: room.sbDeadline - Date.now() };
    roomEmit(room, 'sbTimer', payload);
    emitSpectators(room, 'sbTimer', payload);
  });

  // 战报框滚动到顶：增量拉取更早的日志
  socket.on('logBefore', ({ before } = {}) => {
    const room = myRoom;
    if (!room || !room.game) return;
    const p = room.players.findIndex((pl) => pl.token === myToken);
    socket.emit('logChunk', { entries: room.game.logBefore(Number(before) || 0, p) });
  });

  socket.on('chat', ({ text }) => {
    const room = myRoom;
    if (!room) return;
    let p = room.players.find((pl) => pl.token === myToken);
    if (!p && room.spectators) p = room.spectators.find((sp) => sp.token === myToken);
    text = String(text || '').trim().slice(0, 200);
    if (!p || !text) return;
    roomEmit(room, 'chat', { name: p.name, text });
    emitSpectators(room, 'chat', { name: p.name, text });
  });

  socket.on('emote', ({ emoji }) => {
    const room = myRoom;
    if (!room) return;
    const idx = room.players.findIndex((pl) => pl.token === myToken);
    // 发送者：玩家或观战者，统一防刷屏（每人至少间隔 1 秒）
    const sender = idx >= 0 ? room.players[idx]
      : room.spectators?.find((s) => s.token === myToken);
    if (!sender || !EMOTES.includes(emoji)) return;
    const now = Date.now();
    if (now - (sender.lastEmote || 0) < 1000) return;
    sender.lastEmote = now;
    roomEmit(room, 'emote', { index: idx, name: sender.name, emoji });
    emitSpectators(room, 'emote', { index: idx, name: sender.name, emoji });
  });

  // 观战者主动退出
  socket.on('leaveSpectate', () => {
    const room = myRoom;
    if (!room || !room.spectators) return;
    const i = room.spectators.findIndex((s) => s.token === myToken);
    if (i >= 0) room.spectators.splice(i, 1);
    myRoom = null;
    myToken = null;
  });

  socket.on('disconnect', () => {
    const room = myRoom;
    if (!room) return;
    let idx = room.players.findIndex((p) => p.token === myToken);
    if (idx < 0 && room.spectators) {
      idx = room.spectators.findIndex((s) => s.token === myToken);
      if (idx >= 0) { room.spectators.splice(idx, 1); myRoom = null; myToken = null; return; }
      return;
    }
    if (idx < 0) return;
    room.players[idx].socketId = null;
    if (room.game) {
      room.game.players[idx].connected = false;
      // 特别建设阶段的当前建设者掉线：自动跳过，避免卡住所有人
      const before = room.game.sbBuilder();
      room.game.sbAutoAdvance();
      if (room.game.sbBuilder() !== before) syncSbTimer(room); // 换了建设者才重新起表
      broadcastGame(room);
    } else if (room.hostToken === myToken && room.players.length === 1) {
      rooms.delete(room.code); // 空的未开始房间直接清理
    }
    broadcastPicking(room); // 选颜色阶段刷新在线状态
    broadcastLobby(room);
    broadcastOpenRooms();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`卡坦岛服务器已启动: http://localhost:${PORT}`);
});
