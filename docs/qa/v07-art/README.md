# V0.7 酒馆布景与道具

**IMPLEMENTED**　Heritage Noir 为临时默认环境。Rainy Cyberpunk 保留雨窗、高架列车与桌上暖光，Intimate Midnight 拉近人物与杯垫。Classic 返回 V0.4 房间，保留原角色帧与霓虹字。环境选择、静止画面和总音量在本次会话生效。舞台图片加载失败时保留已经点亮的机位。

**VERIFIED**　桌面 1440 × 900 和 390 × 844 模拟触屏 Chromium 从实际入口切换四种机位。减动态模式下三种新布景的画布指纹各异，在相隔 210ms 的两次取样中保持稳定。普通动态在房间可见时以约 12Hz 更新，离开房间、切到后台和打开静止画面均停表。真实输入触发倾听，网络请求未返回时思考，通过协议校验的回复触发说话，接受建议后回到倾听。这里的网络生命周期验证使用拦截响应。

**VERIFIED**　调酒台在同一次渲染中从当前候选、槽位和实际评估生成冻结的 art-frame/1，色调和液面只读该帧。实倒开始与停止驱动出液、摆瓶和反馈。开新冰和出杯各有拟音。最终酒单沿用正式 DrinkSpec。离线实测覆盖松手、替换、重置、有效偏量杯、收藏与 PNG 像素。

**素材**　四张 PNG 共 41,530 字节。继承 Phase 4A 原画、瓶身画谱与合成拟音，经 Vite 处理本地 URL。Web 环境在选择后解码相应布景；音轨在开启留声机后播放。原始像素、权利边界及原谱摘要见 [登记](assets.json)。

本批次构建通过类型检查及单文件素材指纹检查。Chromium 的 foundation、bartender、advanced 三组项目各跑桌面与模拟触屏，58 项通过（27.6 秒）。集成总数以最终分支复测为准。

**验收复现**　在完整构建后运行下列命令。浏览器项目沿用仓库锁定的 Playwright。CAPTURE_ART 开启后，桌面和模拟触屏项目分别写出三份当前版本画面。

```sh
npm run build
CAPTURE_ART=1 npx playwright test tests/e2e/advanced-art.spec.ts
npx playwright test tests/e2e/bartender.spec.ts -g 'Isack poses'
npx playwright test tests/e2e/club.spec.ts -g 'ambient character'
```

**视觉检查**　艺术方向以 Phase 4A 的 baseline-four-acts.jpg 为历史对照。默认机位先看店招、Isack 与整条吧台，雨夜与近景保留相同的输入区。沿用 Fusion、VT、Yellowtail 和原有低分辨率像素。无新增字体、第三方声音或图像模型生成的资产。渲染继续使用 Canvas 与离散帧，设备试听与实际手机触感留待 Owner 验收。

艺术批次独立构建的 design-taste-frontend 通用页面门禁为 GATE: FAIL 18。以下逐项对照适用范围，原始定位见 [完整输出](visual-gate.txt)。最终导航和设置集成之后应复测。

| 项 | 位置与取舍 |
| --- | --- |
| copy-headline | 在画布中绘制可见的 The Red Strings Club 霓虹店招，同时保留读屏 h1。 |
| photo-upscale | 640 × 230 像素原画使用最近邻放大，在桌面保留像素边界。 |
| moment-none | 动作来自对话、拨弦和倒酒，营销页面的滚动效果会改变游戏交互。 |
| hero-screen | 输入与真实对白决定第一幕高度，较长文案可自然滚动。 |
| section-height × 2 | 法务署名按行高排列，游戏场景从 HUD 之下开始。 |
| one-section × 2 | 游戏容器收纳署名；同一幕把对白放在布景下方。 |
| container-edges × 8 | 法务页脚、HUD、跳转链接、世界容器、酒馆场景、字数计数、输入标签、对话框各自沿玩家操作或材料边缘对齐。 |
| off-grid | 手机故事示例按钮在自己的点击区域中缩进。 |
| container | 全局使用现有游戏世界容器与分幕结构。 |
