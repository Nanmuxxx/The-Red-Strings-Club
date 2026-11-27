# V0.2 Engineering Foundation · 本地检查点

2026-11-27。产品候选版本停在 Phase 1，等待 Product Owner 验收。运行入口为 [本地开发服务](http://127.0.0.1:5173/) 或构建后的 dist/index.html。初赛与工程版各自支持单文件运行。

## 交付及证据

| 核对项 | 实测与状态 |
| --- | --- |
| 初赛交付件 | VERIFIED · 千问目录的 Isack 定稿、根 HTML、ZIP 成员、Git 历史与发布登记的 SHA-256 一致。competition/v0.1/SHA256SUMS 的 14 项通过。初赛作品链接在归档时返回 HTTP 200，游戏脚本、样式和九项内嵌素材均可找到。 |
| 本地 Git | VERIFIED · 原始提交 c9e3f72 保留。main 与 v0.1-competition 指向 69de84e。develop 包含模块、原始资产、工具链和测试。未执行 git push、正式部署或比赛页面更新。 |
| 安装、启动与构建 | VERIFIED · Node 24.22.0，npm 11.19.1。独立干净克隆执行 npm ci、npm run build、npm test、引擎差分和归档校验。两次构建得到字节相同的 HTML（2,540,272 字节），SHA-256 50c5d532c805cb2d10e5dae4c887bdbf75fc57fbb638a950ff62870e7066c726。构建会拒绝额外产物与遗漏媒体。开发 URL 实测返回 200，另以 Chromium 完成一杯并刷新读回。 |
| 类型与纯逻辑 | VERIFIED · tsc --noEmit 严格模式通过。Vitest 25/25。固定种子的 16,384 个新旧配方对照一致，包括自定义实量、文字步骤和弦比重。 |
| 调酒、存储、导出及响应式 | VERIFIED · 在最终构建上 CAPTURE_EVIDENCE=1 npm run test:e2e 得到 24 passed（23.5 秒）。其中初赛 8 项、工程版 16 项。真实 Chromium、移动触屏仿真、断网全流程、旧收藏、配额异常、双页保存和 PNG 实量均有断言。[浏览器报告与截图](FOUNDATION.md) |
| 美术、字体、声音 | VERIFIED · 三套字库、原曲、酒馆及四帧角色与定稿均字节一致。归档与新版在桌面与手机截图的酒馆区域 RGB 逐像素相同。测过音乐解码、时间推进与切换，未做音响或实体机主观试听。[资产登记](../design/ASSET_REGISTRY.md) |
| 通用网页检查 | IMPLEMENTED · GATE: OPEN，16 条开放，另有 3 条注明理由的豁免。指标包括屏幕结构、容器对齐等与游戏四幕设计的差异。性能脚本两视口传输量项 FAIL，3 WARN；脚本会额外抓取自身 HTML。实际单文件含完整字体与音轨，压缩后约 1.73 MB。该检查未取得 PASS。[逐项门禁、豁免及性能解释](../design/DESIGN_SYSTEM.md) |
| 工程与素材边界 | VERIFIED · 本轮 npm audit 报告 0 个已知依赖警报。对候选源码、归档文本及构建做常见密钥、私钥、带凭据 URL、绝对用户目录特征扫描。素材来源以交付声明和随附许可为据，创作源工程及公开发行权属仍待确认。新增 V2 海报、可编辑包及源目录来自同期工作区，未编入本次基线。 |
| 后续能力 | NOT STARTED · 真实模型、账户、云同步、PWA、商业化和公开部署。Phase 2–6 各阶段依赖、责任及验收条件见 [路线](../roadmap/ROADMAP.md)。 |

本轮采用 TypeScript strict、Vite、原生 DOM/Canvas 与细分状态模块。此选择保留了原版渲染、真实手动调酒与离线体积。推荐和实量的规范见 [DrinkSpec](../architecture/DRINK_SPEC.md)。本轮使用 Platform、Engine 与 Art 三个独立工作树，AI 接口随引擎交付。未单独启动真实模型开发。逐路径变更见 [变更清单](CHANGED_FILES.txt)。

## 仍需验收

- 产品所有者对 Isack 当前口吻、原作致敬名称与正式独立 IP 的决定。
- iOS、Android 真机、系统软键盘、Safari/Firefox、屏幕阅读器与实际扬声器体验。
- Phase 3 的饮品制作与具体品牌成分/过敏原复核。当前 validation 表示协议与用量通过。
- 通用网页门禁的开放项、离线文件体积以及 Phase 5 之前同源本地存储、无跨设备恢复的限制。
