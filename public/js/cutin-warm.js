import { hasScore } from './cutin-timing.js';
import { scoreUrl } from './cutin-score.js';
// 过场素材预取：空闲时把插画和配乐逐个拉进 HTTP 缓存，首播时只剩解码（约 0.1–0.3 秒）。
// 只取字节、不解码，不占内存；低优先级、一次一个，不和棋盘或正在加载的过场抢带宽。
// 省流模式（Save-Data）下只取手里的进步卡。
const fetched = new Set(); // 已取过或正在取的地址（跨局保留：缓存还在）
const seen = new Set();    // 本局已排过的过场
let queue = [];
let gen = 0;
let running = false;
let blocker = null;   // 正在播的过场还在加载：后台先停
let inflight = null;  // 后台正在取的那个请求

const saveData = () => !!navigator.connection?.saveData;
const idle = () => new Promise((r) => (window.requestIdleCallback
  ? requestIdleCallback(() => r(), { timeout: 2000 })
  : setTimeout(r, 60)));

// front：插到队首（手里的牌、马上可能播的）；否则排到队尾
export function warmCutins(keys, { front = false } = {}) {
  if (!front && saveData()) return;
  const fresh = keys.filter((k) => k && !seen.has(k));
  if (!fresh.length) return;
  queue = front
    ? [...new Set([...fresh, ...queue])]
    : [...new Set([...queue, ...fresh])];
  if (!running) run();
}

// 过场开始加载时调用：掐掉后台正在取的那个（让出带宽），等 ready 结束再继续
export function yieldWarm(ready) {
  inflight?.abort();
  const p = Promise.resolve(ready).catch(() => {}).finally(() => { if (blocker === p) blocker = null; });
  blocker = p;
}

// 换局/回大厅：丢掉没取的，正在取的也掐掉
export function stopWarm() {
  gen++;
  inflight?.abort();
  blocker = null;
  queue = [];
  seen.clear();
  running = false;
}

async function run() {
  running = true;
  const my = gen;
  let mod;
  try {
    mod = await import('./cutins.js');
  } catch {
    if (my === gen) running = false;
    return;
  }
  while (queue.length && my === gen) {
    const key = queue.shift();
    seen.add(key);
    const urls = mod.cutinFiles(key).map(mod.cutinUrl);
    if (urls.length && hasScore(key)) urls.push(scoreUrl(key));
    for (const url of urls) {
      if (my !== gen) return;
      if (fetched.has(url)) continue;
      while (blocker) await blocker;
      await idle();
      if (my !== gen) return;
      fetched.add(url);
      const ctrl = new AbortController();
      inflight = ctrl;
      try {
        const res = await fetch(url, { priority: 'low', signal: ctrl.signal });
        if (!res.ok) throw new Error(res.status);
        await res.arrayBuffer();
      } catch {
        fetched.delete(url); // 失败或被让路掐掉：被掐的稍后重取，其余留给播放时自己加载
        if (ctrl.signal.aborted && my === gen) urls.push(url);
      } finally {
        if (inflight === ctrl) inflight = null;
      }
    }
  }
  if (my === gen) running = false;
}
