// 过场收场后短暂吞掉点击：想跳过时慢了半拍的那一下，不能穿透到底下的掷骰按钮或棋盘。
// 新一幕的遮罩照常可点（继续跳过），调试面板不拦。
const PASS = '#spotlight, #card-scene, #chase-stage, #dev-panel';
let until = 0;

window.addEventListener('click', (e) => {
  if (performance.now() >= until || e.target.closest?.(PASS)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

export function guardClicks(ms = 400) {
  until = Math.max(until, performance.now() + ms);
}
