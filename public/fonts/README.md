# 未来荧黑 Glow Sans SC

来源：https://github.com/welai/glow-sans （v0.93，SIL Open Font License 1.1，可免费商用）

浏览器加载 `GlowSansSC-UI-*.woff2`。它们包含游戏界面、日志、服务端提示用字，以及常用的数字和符号。玩家昵称和聊天中的其他字符使用系统字体。棋盘数字继续使用 Baloo 2。

新增文案后，在已安装 fontTools 和 Brotli 支持的 Python 环境中从项目根目录执行 `python3 tools/subset-fonts.py`。将生成的三个 UI 文件一同提交，正常启动游戏无需安装 Python。

原始 OTF 每字重约 7MB。仓库中的 `GlowSansSC-Regular.woff2`、`GlowSansSC-Bold.woff2` 和 `GlowSansSC-Heavy.woff2` 是生成 UI 字体所用的较大字库，来源如下。

- 字符集：ASCII + GB2312 全部汉字/全角符号 + 常用标点箭头（约 7500 字符）
- 命令：`python3 -m fontTools.subset GlowSansSC-Normal-<W>.otf --text-file=subset-chars.txt --layout-features='*' --flavor=woff2 --desubroutinize`
- 子集外的生僻字（如个别玩家昵称）按 CSS 字体栈回落到 PingFang SC / 微软雅黑

字重对应：Regular→400，Bold→700，Heavy→900（500/600/800 由浏览器就近匹配）。
