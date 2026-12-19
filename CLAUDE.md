# 卡坦岛 Online

浏览器多人卡坦岛（基础版 + 城市与骑士扩展）。Node.js + Express + Socket.IO，前端原生 JS + SVG（无构建步骤），界面全中文。

## 常用命令

- `npm start` — 启动服务器（PORT 环境变量可改端口，默认 3000）
- `npm test` — 单元测试（node:test）
- `node test/e2e-smoke.js` — 基础版端到端冒烟测试，需要服务器已在 3000 端口运行
- `node test/e2e-ck.js` — 城市与骑士端到端冒烟测试（同上）
- `node test/e2e-56.js` — 5-6 人扩展端到端冒烟测试（同上，5 客户端）
- `node test/fuzz-ck.js` — 城市与骑士随机对局模糊测试（直接驱动 Game 类，无需服务器）

## 架构要点

- **服务端权威**：所有规则在 `server/game.js` 的 `Game` 类中校验执行；客户端只发送意图（`action` 事件），收到完整状态后渲染。手牌等私密信息只发给对应玩家（`privateState`）。
- **坐标系**：`server/board.js` 用轴向坐标生成尖顶六边形，顶点/边通过像素坐标取整去重编号；客户端 SVG 直接使用同一套单位坐标（viewBox 缩放）。
- **断线重连**：玩家身份靠 `token`（UUID），客户端存 sessionStorage（优先）+ localStorage；URL 加 `?new` 强制新会话（同机多开测试用）。
- **动画**：状态里带 `events` 序列（自增 seq），客户端只播放未见过的事件；棋子出现用 CSS 动画类（`piece-pop` 等）。最长道路/最大军队易主发 `award` 事件（`player: null` 表示奖励空置）、特别建设阶段开启发 `sbStart` 事件，客户端播中央公告/横幅。所有飞牌（产出 `flyResourceFromHex`、偷牌 `flyStealCard`、进步卡 `flyProgressCard`、发展卡 `flyDevCard`、垄断 `flyMonopolyCards`、引水渠 `flyAqueductCard`）共用 `tossKeyframes` 物理关键帧（起手 pop/tug/deal + 抛物线飞行 + 按目标尺寸收拢），弃牌用 `tossAwayKeyframes` 重力坠落；`monopoly` 事件带 `from`（各受害者上缴数）、`buyDev` 事件驱动发牌并与进步卡一样经 `pendingProg` 扣住新卡到落地、`aqueduct` 事件播中央横幅、引水渠取牌的 `gain` 事件带 `source: 'aqueduct'`。骑士是持久化元素（`render.js` 的 `knightEls`，外层 `.knight-pos` 定位 + 内层样式类），移动/驱逐走 transform 过渡，按玩家配对新旧顶点识别移动；数字令牌在独立 `tokens` 图层（`tokenEls`），发明家换数字走 `swapNumberTokens` 令牌互飞（不再重建棋盘）。
- **3D 棋子（强盗 + 骑士）**：three.js 程式化建模，无模型文件。`three-figures.js` 放模型/材质/骑士姿态；`board3d.js` 是叠在 `svg#board` 上的透明 WebGL 画布（正交相机视野 = SVG 当前可见区域，与棋盘同坐标；开场镜头动画同步套到画布上），SVG 里的强盗/骑士插画保留为透明命中区；`stage3d.js` 演掷 7 与骑士驱逐强盗的中央特写、生成放大镜静帧。状态决定最终位置、事件决定怎么过去：`main.js` 在渲染前用 `expectBoardEvents` 登记本批事件，`knightMove`（行军/驱逐骑士的对战）、`knightChase`（服务端 `chaseRobber` 发出，仅供演出）及其后的那次 `robber`（强盗逃窜）在渲染时先按住，等时间线播到再演。three 由服务端直接从 `node_modules/three` 提供（`/vendor/three/…` + `index.html` 的 import map），加载失败或无 WebGL 时自动回退插画。
- **卡牌发动演出（3D 小剧场）**：全部进步卡与基础版发展卡（分数卡除外）都有演出。`card-scenes.js` 是宿主（另含破坏者/婚礼/间谍/主教/发明家），`scene-registry.js` 放场景表 `SCENES[card] = {light, camera, build, frame}` 与公用工具（走路、抛物线、地面、骑士演员、飞牌组），其余场景按牌堆分在 `scenes-trade.js` / `scenes-politics.js` / `scenes-science.js` / `scenes-dev.js`（垄断、修路两类场景进步卡与发展卡共用）；`scene-kit.js` 是程式化小人（`folk` + `POSE`）、道具、地块、标签与粒子池。分数卡（宪法、印刷机）走 `progressVP` 事件。基础版 `playDev` 用 `addEventBefore` 插到效果事件（垄断收牌等）之前。炼金术士：同批里的掷骰排进时间线，等定骰子的演出播完再翻滚；同理，掷骰到达时若有过场正在播或已登记待播（`spotlightBusy`/`cardSceneBusy`/`sceneHolding`），骰子也排到过场之后。军阀促成本局首次激活时，入伍章节（`legion`）直接当军阀的过场（`mergedLegionSeq`），不再连播两段。所有点击跳过的遮罩（spotlight、`#card-scene`、驱逐特写）收场后由 `click-guard.js` 吞掉 400ms 内落在别处的点击，防止跳过慢半拍误点到掷骰按钮/棋盘。每幕先播公共开场（3D 卡牌翻入、缩到左上角），再演该卡的故事，点击跳过；场景只读公开信息——服务端在 `playProgress` 事件上补演出字段（`spend()` 返回事件本身，例如破坏者 `victims`、婚礼 `guests`、间谍 `target`、主教 `hex`/`victims`、发明家 `h1`/`h2`/`n1`/`n2`、垄断 `res`/`from`、炼金术士 `d1`/`d2`、灌溉/采矿 `hexes`/`n`、铁匠 `levels`）。**先演后选**：`registerCardScenes` 在渲染前登记本批有演出的打牌事件，`renderModals` 在 `sceneHolding()` 期间压住弃牌/选牌/送礼等选择框，演完 `releaseSceneHold` 再弹（15 秒兜底）。海盗来袭不因过场省略棋盘动画：毁城过场期间海盗留在废墟旁，演完才跳回船，船掉头沿航线驶回（`render.js` 的 `sailShip`，`raidHold` 期间重绘不拉回船），到「差一格登陆」时也先等船驶完这一格再播「黑云压城」。主教的那次 `robber` 移动由 `expectBoardEvents` 按住，演完走 `playRobberFlee`。建模/逐帧出错即收场并回退平面大卡，不会卡住时间线。调试面板（`/?dev`）「🎬 演示动画」不改局面，按当前局面拼假事件直接播；「进步卡→电脑」给 NPC 发进步卡。新增一张卡的演出 = 在 `SCENES` 里加一项（需要的公开字段在服务端 `spend()` 返回的事件上补）。建模约定：道具方块用 `K.box()`（圆角），小人衣服用 `K.clothMat()`（绒面布料），村庄/城市是五边形棋子轮廓（`pieceBody`）；宿主开 PCFSoft 投影，`castShadows` 每帧给新出现的实体网格打标（`MeshBasic`/半透明/`userData.noShadow` 不参与）；大地块（r ≥ 1）由 `tileDressing` 沿后半圈按地形点缀小景，前半圈留空不挡镜头。
- **开场配音**（《潮起之时》`tide.mp4`）：`tools/opening-voice/` 用开源 Qwen3-TTS（mlx-audio，本机 Apple 芯片跑）生成——`cast.py` 角色表/台词，`design.py` 按描述生成各角色定妆音（`refs/<角色>.wav`），`lines.py` 用 Base 模型克隆定妆音生成台词（同一角色音色一致，Whisper + 拼音比对挑候选），`mix.py` 把台词混进原配乐 `music.m4a`（人声处自动压低配乐）并封装回 `tide.mp4`、打印字幕时间表；改台词后同步 `opening.js` 的 `captions` 与 `?v=` 缓存号。
- **界面图标**：不用 emoji（聊天表情除外），用 `public/js/icons.js` 的 `ic(name)`（`public/assets/icons/*.webp`，Codex 生成的手绘透明底图标，192px）或 `opt(name)`（复用 `assets/opt` 现成素材）；规则说明放 title/悬停，界面只留当下要做的事。
- **规则实现注意**：本回合买的发展卡不能用（`boughtTurn` 判断）；每回合限一张发展卡；骑士可在掷骰前打；银行资源不足且多人应得时该资源全员不发；最长道路被截断且并列时奖励空置。
- **5-6 人扩展**（人数 ≥5 自动启用，`game.big`，基础版与 ck 都支持）：大地图（`board.js` 行布局 3-4-5-6-5-4-3 共 30 格陆地、11 港、双沙漠、28 数字圈）；银行/牌库扩容（资源每种 24、商品每种 18、发展卡 34）；**特别建设阶段**——`endTurn` 后其余玩家按顺时针依次开建设窗口（`specialBuild` 状态，`turn.sb = {queue, idx, from}`），建造类动作经 `requireBuild` 放行（自己回合 main 或轮到自己的建设窗口），窗口内可建造/买发展卡/买城市升级/激活与升级骑士，禁交易、打牌、骑士行动；开窗与推进都会跳过无建设能力的玩家（`canSpecialBuild`），`sbPass` 手动结束窗口、`sbAutoAdvance`（index.js 每个动作后与掉线时调用）自动推进；窗口无操作超时由 index.js 计时（`syncSbTimer`，开窗/建设者每次操作或页面点击（`sbActivity` 事件，客户端节流 1 秒，服务端回轻量 `sbTimer`）重新起表，静默 `SB_IDLE_MS` 后进入 `SB_COUNTDOWN_MS` 倒计时，到点服务端代为 `sbPass`），状态里带 `sbRemaining`（剩余毫秒）与 `sbCountdownMs`，客户端 `tickSbCountdown` 把秒数显示在结束建设按钮（文字 + 底边进度条 `--sb-left`）与建设者玩家卡片的 🔨 标签里，不占状态栏布局；只有回合玩家能获胜（`checkWin` 只看 `turn.player`），建设窗口内买升级触发大都会时选择者记在 `metroChoice.player`。

## 城市与骑士（`mode: 'ck'`）

- 扩展规则集中在 `server/ck.js`（常量 + 方法，`Object.assign(Game.prototype, ckMethods)` 挂载）；`game.js` 内用 `this.ck` 分支。开局时房主在选颜色界面选模式。
- 商品（布匹/铸币/纸张）直接存放在 `player.hand` 里（与资源同构），`cardTypes()` 返回本模式全部牌类型——弃牌/偷牌/交易/银行全部自动覆盖商品。
- 掷骰流程：`roll()` → 事件骰（3/6 船）→ 野蛮人前进/来袭结算 → `finishRoll()`（产出/弃牌/进步卡/引水渠）。来袭需玩家选择时（选被毁城市 `barbarianLoss`、防御并列选进步卡 `defenderPick`）掷骰结算暂停，选完续跑 `finishRoll`。
- 新增回合状态：`aqueduct`（引水渠选资源）、`barbarianLoss`（选被毁城市）、`defenderPick`（防御并列第一各自选颜色抽进步卡）、`displace`（骑士待安置：被驱逐由主人安置 / 逃兵卡放置所获骑士，`reason` 区分）、`deserterPick`（逃兵卡受害者选交出的骑士）、`metropolis`（大都会选城）、`pickCards`/`pickProgress`（商业大亨/间谍选牌）、`wedding`（送礼方选牌）、`harbor`（商业港逐个交换）。这些选择类状态的数据都挂在 `this.turn` 上，提示经 `ckHints` 只发给该选择的玩家。
- 骑士记录在 `this.knights`（vertexId → {player, level, active, builtTurn, promotedTurn, activatedTurn, actedTurn}）：激活当回合不能行动、行动后休整（active=false）、每回合限一次行动/一次升级、本回合招募不能升级、三级需政治 3；对手骑士会截断最长道路与修路。被驱逐的骑士由其主人沿自己路网重新安置，无处可放则移回补给区。
- 进步卡从牌堆顶抽（`pop`）、用掉放回堆底（`unshift`）。ck 模式 `initBoard` 会把 viewBox 向左多扩 `CK_PANEL_W` 的海面，竖排三摞进步卡牌堆（`updateProgressDecks`，牌堆下画自己的升级进度点）；点牌堆或底栏「🏛️ 升级」打开城市升级弹窗（`renderImproveModal`，含各家等级一览与购买按钮）。抽进步卡时客户端播放飞牌动画（`flyProgressCard`，依赖事件里的 `deck` 字段）。
- **中央舞台**（`public/js/spotlight.js`，Master Duel 式演出）：打出进步卡/发展卡（服务端 `playDev` 事件）、野蛮人来袭结算、毁城、大都会、守护者、分数卡等关键事件在屏幕中央全屏演出，队列串行、点击跳过；掷骰时 `#dice-stage` 大骰子在棋盘中央同步翻滚：运动由 `simulateDie`/`throwDie` 物理模拟（重力弹跳、撞桌削减角速度、桌面段带初速度的阻尼弹簧收尾）逐帧生成关键帧交给 WAAPI 线性播放，旋转/平移/高度共用同一条进度曲线，撞桌时刻表同时驱动 `sfx.dice(hits)` 与震屏。过场插画/配乐由 `cutin-warm.js` 在空闲时低优先级逐个预取进 HTTP 缓存（只取字节不解码；手里的进步卡插队，其余等开场演出放完 5 秒后按出场顺序排队，省流模式只取手牌；过场开始加载时 `yieldWarm` 掐掉后台请求让带宽），文件清单与播放共用 `cutins.js` 的 `cutinFiles`/`cutinUrl`。右侧战报/聊天默认折叠（`#log-head` 展开，未读聊天有角标）。
