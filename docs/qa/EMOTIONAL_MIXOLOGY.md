# V0.4 Emotional Mixology Engine 验收记录

**工程检查点 VERIFIED，Owner 最终验收待定。** 本机服务为 [Phase 3 酒馆](http://127.0.0.1:5184/)。独立工作树为 `千问比赛-Phase3`，分支 `feat/emotional-mixology-engine`。功能、协议与六杯对照的提交为 `e9111eb20488aa643a83a8c7739962a0c16defe9`。之后的文档提交登记本报告、清单和指纹。[实际变更文件](MIXOLOGY_CHANGED_FILES.txt)

## 从故事到杯子

1. 玩家可接受千问候选、采用本地建议或直接拨弦。勇气、释然、亲近、喜悦、眷恋、好奇各有 0–10 档。全静音停在调弦页，同档时由玩家的主弦选择裁决。
2. 确认后的权重经归一化乘以版本化艺术矩阵，得到酸、甜、苦、辛香、清爽、醇厚六项目标。每项口味偏好可在内部目标上增减至多 0.26，超界截断。此映射表达创作意图，感官估计有待实作校准。[风味模型](../architecture/FLAVOR_MODEL.md)
3. 引擎按类别、库存、明确排除、过敏信息及工具筛方，在槽位许可内换料并试算等量调配。以六维距离、换料、偏离原比例和工具数排序，提供最多五张不同模板、另可取合法原方。每杯都重新核验总量、占比、单位、类别与步骤。无解时返回实际约束原因。每次搜索有固定上限，详见[配方引擎](../architecture/RECIPE_ENGINE.md)。
4. 玩家点瓶取量或长按慢倒。台面与风味刻度用实倒数据；已倒过的瓶子不能倒追替换。用户可主动修正，也可结束练习杯。合格的实倒结果才生成正式酒单。收藏和导出均使用本杯的已确认快照。[DrinkSpec 2.0 与 1.0](../architecture/DRINK_SPEC.md)

默认 ADVANCED、无酒精、库存与工具开放。Quick Pantry 对本次会话可选。含酒精选项须主动选择并经会话确认，四张成人基方均为 180 mL、25 mL 固定基酒。初赛原方通过调弦台上的模式选择继续可玩。

## 数据及技术所有权

| 范围 | 本期结果 |
| --- | --- |
| 原料 | 52 种备好可量取的液体与可流动果泥，覆盖茶、果汁、果泥、糖浆、汽水、咖啡、奶及植物饮、常规基酒。28 条协会、公共机构或生产者来源支持原料身份、形态及用法。风味系数、兼容槽位、用量范围是项目设计。 [原料库](../architecture/INGREDIENT_DATABASE.md) · [来源及许可](../architecture/DATA_PROVENANCE.md) |
| 模板 | 33 张原创单杯模板，29 张无酒精、4 张成人配方。33/33 基方经过 ENGINE VALIDATED，SOURCE VERIFIED 的范围限登记的配搭或技法。实物 TASTE TESTED 为 0 张。初赛六张另存。 [配方库](../architecture/RECIPE_LIBRARY.md) |
| 计算与协议 | Engine 负责正式目录、模型与 RecipeValidator；Supervisor 固定业务状态、协议、快照和集成关系。AI 只建议弦值、撰写题签。Art 消费同一次调酒状态，Platform 提供私柜和存档边界。 |
| 后续实验室 | 三份带版本的 DTO 已有独立适配器和 17 项测试。Phase 4A 消费只读风味帧；Phase 5A 读取双版本酒单、转换用户主动导入的酒柜；Phase 6A 核对单文件与同源代理。 [接入契约、平台约束和建议合并顺序](../architecture/PHASE3_INTEGRATION.md) |

## 三组控制变量对照

六次使用同一段虚构故事“散场后我留下来，陪朋友把礼堂最后一排椅子叠好”。桌面和模拟触屏都从断网的本地 HTML 进入，逐瓶点击、出杯与收藏。每个 JSON 包含输入、候选及排序分数、实倒校验和完整 DrinkSpec。每杯目录包括桌面、手机截图和浏览器真正下载的 PNG。

| 改动 | 条件一 | 条件二 |
| --- | --- | --- |
| 只换六弦 | 勇气 10 得《金姜火花》，菠萝汁 65、青柠汁 10、无酒精浓姜汽水 105 mL。[快照](mixology/emotion-1/case.json) · [桌面](mixology/emotion-1/desktop-mix.png) | 眷恋 10 得《燕麦夜班》，即饮冷萃 85、无糖燕麦饮 85、蜂蜜糖浆 10 mL。[快照](mixology/emotion-2/case.json) · [手机](mixology/emotion-2/mobile-mix.png) |
| 只换甜度偏好 | 同为亲近 10，少甜得《薰衣草帘幕》，伯爵茶汤 90、冷牛奶 80、薰衣草糖浆 10 mL。[快照](mixology/taste-1/case.json) · [酒单](mixology/taste-1/receipt.png) | 偏甜得《香蕉月牙》，无糖燕麦饮 130、香蕉泥 45、肉桂糖浆 5 mL。[快照](mixology/taste-2/case.json) · [手机](mixology/taste-2/mobile-mix.png) |
| 只换手边原料 | 同为释然 10，只有鲜橙汁和苏打水，《橘色潮汐》取 75 + 105 mL。[快照](mixology/pantry-1/case.json) · [酒单](mixology/pantry-1/receipt.png) | 只有苹果汁和苏打水，保留模板和容量，将橙汁槽替为 75 mL 苹果汁，显式记录替换与评分。[快照](mixology/pantry-2/case.json) · [桌面](mixology/pantry-2/desktop-mix.png) |

另一次慢倒将推荐的 75 mL 鲜橙汁倒至 82 mL，苏打水 105 mL，总量为 187 mL。桌面与模拟触屏原始采样中，吧台、纸单与解码 PNG 的液色均为 RGB(186,172,145)。独立用例从已保存的偏量杯重新打开并下载，逐项核对纸单与导出写入的毫升数。[实际像素、手势、手机和桌面截图](mixology/ui/README.md)

## 真实千问

北京地域 `qwen-flash` 实际收到一段原创虚构故事，建议亲近 8、喜悦 6，玩家确认后调出《番石榴晚风》。玩家另行允许使用故事摘要，千问为成杯题名《余音未散》。菠萝汁 80、凉饮用水 50、番石榴泥 40、青柠汁 10 mL，题名前后四项实量与制作步骤完全相同。一次真实场景、两次成功网络请求，另以合成响应测试失败回退、协议越界及禁止新增配方字段。实测截图保留采样时的画面，最终调色另有当前单文件的独立证据。供应商账单未核对。[请求、回复、出杯、收藏与导出](mixology/live/README.md)

## 可复验结果

| 检查 | 结果 |
| --- | --- |
| 类型与单元 | TypeScript strict；138/138 通过，含原 96 项及本轮 42 项。覆盖数据 Schema、33 张原方、180 组固定种子、双协议、过敏/工具硬约束、无解、实际混合、七项叙事契约与 17 项适配器测试。 |
| 浏览器 | Chromium，62/62。原 44 项（8 初赛、16 工程版、20 酒保），新增桌面与触屏各 9 项。历史基方断言显式选 Legacy，新版断言独立运行。联网实测 1/1 另计。 |
| 离线与历史 | 最终文件断网完成从故事到收藏和 PNG。初赛引擎固定种子 129 对照 16,384/16,384；初赛封存 SHA-256 14/14。Phase 2 原构建也在断网 Chromium 出杯并存为 1.0《掌声还没散》145 mL。旧字样、旧用量、原步骤可读可导出，未知行查看后字节保持一致。 |
| 单文件 | V0.3 2,557,114 B → V0.4 **2,605,573 B**，增加 48,459 B（1.90%）。相同 Node gzip 设置压缩后 1,730,377 → 1,748,216 B。最终 SHA-256 `29482d542c78a02f1e6af799bba163916d57ffb8dfbee61cbf33f2220087add3`。独立干净克隆经离线安装、重新构建并通过 138 项单测，所得 HTML 指纹相同。新增运行和开发依赖均为 0。内嵌音轨、字体、位图全匹配，已检查授权密钥不在离线 HTML。 |
| 性能 | 在 Apple M5、Node 24.22.0、200 次热运行中，旧推荐中位 0.006 ms / P95 0.023 ms，新推荐 0.436 / 0.594 ms。另在浏览器并行验收期间运行可复现脚本，120 次开放库存搜索的 P95 为 3.897 ms、最高 56.171 ms。实际机型、系统负载和绘制成本影响整页响应。[测法](../architecture/RECIPE_ENGINE.md) · [复现脚本](../../scripts/measure-mixology.mjs) |
| 视觉 | design-taste-frontend 通用门禁三轮后 **GATE: OPEN 16**，三项既有豁免。六种视口 30 次五场景尺寸复核，移动弹窗标题及操作可见。没有新增美术框架；原生 Canvas、CSS 与已有时间轴继续承担交互。 [当前门禁逐项输出](mixology/visual-gate.json) · [每项保留理由与三项豁免](ISACK_VISUAL_GATE.md) · [本轮交互证据](mixology/ui/README.md) |

视觉开放项涵盖首屏高度 2 项、section 高度 2 项、同屏多个游戏部件 2 项、不同内容对齐线 8 项、故事选项缩进 1 项、容器层级 1 项。豁免对应招牌/读屏标题、低分辨率原画的最近邻放大、四幕原生交互。静态检查还有资源探测、标题字号、跳转链接与分享信息四项 WARN。像素酒馆继续使用已有酒红与暗紫；通用营销首页的照片、重新选色、首屏动画和整屏分区与该游戏既有方向冲突。本轮未引入 GSAP。

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run test:e2e
node scripts/verify-engine-parity.mjs
node scripts/measure-mixology.mjs
```

日常验收无需联网模型。授权真实验收的单独命令见[实测记录](mixology/live/README.md)。六杯对照可在构建后设置 `CAPTURE_MIXOLOGY=1` 并执行 `npx playwright test advanced-comparisons.spec.ts` 重录。[运行证据与图片 SHA-256](mixology/SHA256SUMS)

## Git、交付边界与下一阶段

以 `feat/isack-ai@38a209dd071f4022b3d5b83c246553ae826b8c58` 为起点，仅集成 Phase 3 的领域、数据、美术接线、AI 验收与平台适配器工作树。原 develop 的 V2 海报源文件、PNG、ZIP 和 PDF 已留在原工作区；旧平台工作树的 dist、node_modules、test-results 及 V0.3 各工作树按原状保留。四期美术、五期收藏、六期发布及品牌实验的原型代码均未纳入本分支。

远程只读查询时仅有 `origin/main@c9e3f72e8517c88cab466e11c8bd49858fbf900c`。本地 main 与比赛标签在 `69de84e1c715cf504c602b0f6115a126b20cfd04`，领先远端一个提交。develop 在 `e6722033b6ec944bdc192df68d87aa265377a32b`。公开发布、远端写入及品牌发行确权为 **BLOCKED**，等待 Owner 授权。获准同步后先重新 fetch 并核验祖先关系，再以新分支常规推送并送审；如远端已分叉，重新拟定合并方案。

实饮、品牌级过敏原/交叉接触、真机 Safari/Android、系统软键盘和音响听感均待实测。原型接入以 Owner 下一轮独立验收为起点。Phase 4 首个建议验收切片是让 Isack 递杯动作和杯中液面响应同一只读实倒帧；接着检查动作中断、减少动态与实体设备。[后续路线](../roadmap/ROADMAP.md) · [债务与边界](../roadmap/BACKLOG.md) · [合并顺序与平台注意事项](../architecture/PHASE3_INTEGRATION.md)
