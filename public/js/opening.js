// 《潮起之时》使用视频时钟同步字幕，末尾叠加本局的玩家和规则。
import { getSfxVolume, sfx } from './sfx.js';
import { duckBgm } from './sound.js';

// 字幕时间与配音对齐（配音由 tools/opening-voice 生成并混进 tide.mp4，重做配音后照 mix.py 的输出更新）
const captions = [
  [1.25, 3.55, '「看见了！那就是卡坦岛！」'],
  [3.9, 5.97, '我们开山铺路，沿河而居。'],
  [5.97, 9.04, '第一座城，靠一枚金币和一个约定起家。'],
  [9.04, 11.35, '可有人，早已把城门卖了。'],
  [11.5, 14.9, '「等到涨潮，放黑帆进港。」'],
  [14.9, 17.9, '「将军，醒醒……城里还有人！」'],
  [17.9, 20.9, '「点亮信标！让所有船都看见！」'],
  [20.9, 23.4, '这一回，谁来守住卡坦岛？'],
];

let abortCurrent = null;

// 换局/退出观战时中止仍在播放的开场：直接撤掉遮罩与界面隐藏，不回调 onDone（动画时间线已被清空）
export function stopOpening() {
  abortCurrent?.();
}

const esc = (s) => {
  const d = document.createElement('div');
  d.textContent = s ?? '';
  return d.innerHTML;
};

// opts：{ players: [{name, color, me}]（按摆放顺序，首位先手）, mode, goal, onDone }
export function playOpening({ players, mode, goal, onDone }) {
  const screen = document.getElementById('screen-game');
  stopOpening();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) { onDone?.(); return; }

  screen.classList.add('opening-hud'); // 界面元素先收到屏幕外
  duckBgm(35000);

  const root = document.createElement('div');
  root.id = 'opening';
  const plates = players.map((p, k) => `
    <div class="op-plate ${k % 2 ? 'from-right' : 'from-left'}" style="--seat:${p.color}; --k:${k}">
      <div class="op-plate-inner">
        <span class="op-seat-no">${k + 1}</span>
        <span class="op-seat-name">${esc(p.name)}${p.me ? '<small>我</small>' : ''}</span>
        ${k === 0 ? '<span class="op-first">先手</span>' : ''}
      </div>
    </div>`).join('');
  root.innerHTML = `
    <video playsinline preload="auto" src="/assets/opening/tide.mp4?v=33a8be40"></video>
    <div class="op-caption"></div>
    <div class="op-dim"></div>
    <div class="op-center">
      <div class="op-eyebrow">潮 起 之 时</div>
      <div class="op-rule"><i></i><b>◆</b><i></i></div>
      <div class="op-title"><span class="t-shadow">卡坦岛</span><span class="t-gold">卡坦岛</span><span class="t-shine">卡坦岛</span></div>
      <div class="op-sub">${esc(mode)}<span>·</span>先到 <b>${goal}</b> 分获胜</div>
      <div class="op-lineup">${plates}</div>
    </div>
    <button type="button" class="op-skip">跳过 ▸▸</button>`;
  document.body.appendChild(root);
  const video = root.querySelector('video');
  const caption = root.querySelector('.op-caption');
  const events = new AbortController();
  const { signal } = events;
  let ending = false;
  let stallTimer, exitTimer;

  function cleanup() {
    clearTimeout(stallTimer);
    clearTimeout(exitTimer);
    events.abort();
    video.pause();
    video.removeAttribute('src');
    video.load();
    root.remove();
    screen.classList.remove('opening-hud');
    duckBgm(0);
    abortCurrent = null;
  }
  abortCurrent = cleanup;

  function finish() {
    if (ending || signal.aborted) return;
    ending = true;
    clearTimeout(exitTimer);
    video.pause();
    root.classList.add('s-out');
    screen.classList.remove('opening-hud');
    exitTimer = setTimeout(() => {
      cleanup();
      onDone?.();
    }, 450);
  }

  function lineup() {
    if (ending || signal.aborted || root.classList.contains('s-lineup')) return;
    clearTimeout(stallTimer);
    video.pause();
    caption.textContent = '';
    root.classList.add('s-title', 's-shine', 's-lineup');
    sfx.openingPlate(0);
    exitTimer = setTimeout(finish, 1800 + players.length * 300);
  }

  // 资源缺失、加载卡住或浏览器禁止播放时仍能看到先手和目标分数。
  function sync() {
    if (ending || root.classList.contains('s-lineup')) return;
    clearTimeout(stallTimer);
    stallTimer = setTimeout(lineup, 4500);
    const t = video.currentTime;
    caption.textContent = captions.find(([start, end]) => t >= start && t < end)?.[2] ?? '';
    if (t >= 23.4) root.classList.add('s-title');
    if (t >= 24) root.classList.add('s-shine');
  }
  root.addEventListener('click', finish, { signal });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === ' ') {
      e.preventDefault();
      finish();
    }
  }, { signal });
  video.addEventListener('timeupdate', sync, { signal });
  video.addEventListener('ended', lineup, { signal });
  video.addEventListener('error', lineup, { signal });
  video.volume = getSfxVolume() * .78;
  video.muted = video.volume === 0;
  sync();
  video.play().catch(() => {
    if (ending || signal.aborted || root.classList.contains('s-lineup')) return;
    video.muted = true;
    video.play().catch(lineup);
  });
}
