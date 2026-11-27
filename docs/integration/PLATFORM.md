# V0.7 双构建与本地运行

Web Edition 在站点根路径提供游戏、Manifest 和 Service Worker。执行 `npm ci`、`npm run build`、`npm run preview:web -- --port 8797 --strictPort` 后访问 http://127.0.0.1:8797/。预览绑定回环接口，复用 Phase 3 的同源对话和题记代理。游戏在离线或无模型配置时可使用本地规则。

Portable Edition 的入口是 `dist/portable/index.html`。直接双击即可运行。为兼容 Phase 3 回归命令，`dist/index.html` 保留同一字节副本。`npm run build:portable` 和 `npm run build:web` 可分别构建。两版使用同一套业务模块和页面源码。

## 存储、缓存和预算

SW 安装时仅获取构建清单内的公共文件，逐一校验 SHA-256。主界面、默认酒馆及所需的角色图进入离线壳。Rainy 与 Midnight 在第一次选择时按同一清单校验并缓存。音乐及扩展字库使用普通 HTTP 缓存，可由浏览器清除。离线首次选择未曾下载的环境时依赖渲染层回退。双击 Portable 时所有内容都在文件内。

带查询参数、API、授权头和 Range 的请求不经过 SW。酒单、故事和偏好不进入公共缓存。新壳下载成功后等待所有旧版窗口关闭，当前会话可继续。安装时指纹不符只清除新壳，旧版继续工作。回退时恢复整套上个版本文件，浏览器仍按上述方式升级。每个 Web Edition 应使用独立站点根和 HTTPS，回环地址可直接验收。实体手机系统菜单安装仍需实机。

Web 预览从仓库根的服务端环境读取原有 Qwen 变量及 `BARTENDER_SESSION_ATTEMPTS`。默认额度为零。仅在 Owner 已核准本次预算时提供正整数和服务端密钥。重试、题记和对话各次出站均取额度，达到上限或取消后不会继续出站。重启预览会开始新会话。该本机额度只适用于单进程，今后多实例发布需部署共享计数器、合并供应商账单和复核域名。Phase 6A 的 Cloudflare 模板与 Durable Object 可在原实验室提交中审阅。Vite 本地预览不承担公开流量。

## 复验

- `npm run verify:editions` 在已有双构建上再构建一次，比较两版所有产物指纹并扫描客户端的服务端标记和测试金丝雀。
- `npm run test:editions` 覆盖三引擎及触屏模拟、PNG、真实手势长按、网络切断、更新等待与损坏版本、实际 Chromium 安装与独立窗口。测试使用回环、隔离配置和合成输入。
- `npm run measure:editions` 使用本机 Chromium、两个视口，每种版本三个新上下文，每个上下文各一次冷开和同上下文新标签热开。服务端报告 gzip 传输的响应体字节总数，首个操作记录从导航开始到成功展开开场对白的帧，不含人工输入。无 CPU/网络节流。原始请求与中位数写在 `test-results/editions/performance.json`，文件大小和指纹在 `dist/sizes.json`。Portable 的传输比较经 HTTP，直接磁盘离线另测。
- `scripts/prepare-web-fonts.py` 可在调整界面文案后再生字库。使用 fontTools 4.61.1、Brotli 1.2.0，普通构建直接使用已提交的派生文件。主字体保留随包的许可、署名和原始完整回退。新增字库来自项目原始 Fusion、VT323 与 Yellowtail，使用原字库授权 OFL（前两者）及 Apache-2.0。杯形图标复用 Phase 6A 程序原创像素画。品牌最终发行采纳、上游特定发布二进制签名仍待 Owner 核验。

## 引入的二进制 SHA-256

- `1341f3111af7d0a918ab770229a7f95e90fed4d5b53145215c3314713cce415e`　`app/src/assets/web-fonts/Club-Interface.woff2`
- `bc22fcc99c7cd83fd66abe420dfc985cc916e0b386d04782a7edc1da7110e2fa`　`app/src/assets/web-fonts/Club-Lettering.woff2`
- `0ed2d66771e3aa16c62aff65afb8712503bfbb8aaa64869b918743b408b389a4`　`app/src/assets/web-fonts/Club-Numbers.woff2`
- `e8ae586cd5f37da33cae9a277776912055d54e20bcd0ed00ed7fcc08ff51bf37`　`platform/icons/glass-192.png`
- `46f7ee34ae95132e56a8c417d0930c367cd2c966ee011c0cdf0f9f8bfd5c59ab`　`platform/icons/glass-512.png`
