// 同一回合的重连、聊天和状态广播不能重置等待时间，也不能重复提醒。
export function syncRollReminder(room, notify) {
  const game = room.game;
  const wait = room.rollWait;
  const waiting = game?.phase === 'play' && game.turn.state === 'preroll' && !game.turn.rolled;
  const sameTurn = wait && wait.game === game && game && wait.count === game.turn.count
    && wait.player === game.turn.player;
  if (sameTurn && (wait.sent || (waiting && wait.timer))) return;
  clearTimeout(wait?.timer);
  room.rollWait = null;
  if (!waiting) return;

  const { count, player } = game.turn;
  const entry = { game, count, player, sent: false };
  room.rollWait = entry;
  entry.timer = setTimeout(() => {
    if (room.rollWait !== entry || room.game !== game || game.phase !== 'play'
      || game.turn.count !== count || game.turn.player !== player
      || game.turn.rolled || game.turn.state !== 'preroll') return;
    entry.sent = true;
    notify({ count, player });
  }, 30000);
}
