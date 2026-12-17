import test from 'node:test';
import assert from 'node:assert/strict';
import { syncRollReminder } from '../server/rollReminder.js';

function waitingGame() {
  return { phase: 'play', turn: { count: 1, player: 0, state: 'preroll', rolled: false } };
}

test('掷骰提醒满 30 秒只发一次，重复广播不重置，下一回合独立计时', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const room = { game: waitingGame() };
  const events = [];
  const sync = () => syncRollReminder(room, e => events.push(e));
  sync();
  t.mock.timers.tick(29999);
  sync();
  assert.deepEqual(events, []);
  t.mock.timers.tick(1);
  sync();
  t.mock.timers.tick(60000);
  assert.deepEqual(events, [{ count: 1, player: 0 }]);
  room.game.turn.count++;
  room.game.turn.player = 1;
  sync();
  t.mock.timers.tick(30000);
  assert.deepEqual(events[1], { count: 2, player: 1 });
});

test('提前掷骰、回到大厅或重开游戏均取消旧计时', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const room = { game: waitingGame() };
  const events = [];
  const sync = () => syncRollReminder(room, e => events.push(e));
  sync();
  t.mock.timers.tick(25000);
  room.game.turn.rolled = true;
  sync();
  t.mock.timers.tick(30000);
  room.game = waitingGame();
  sync();
  t.mock.timers.tick(25000);
  room.game = null;
  sync();
  t.mock.timers.tick(30000);
  room.game = waitingGame();
  sync();
  t.mock.timers.tick(25000);
  room.game = waitingGame();
  sync();
  t.mock.timers.tick(5000);
  assert.deepEqual(events, []);
  t.mock.timers.tick(25000);
  assert.equal(events.length, 1);
});
