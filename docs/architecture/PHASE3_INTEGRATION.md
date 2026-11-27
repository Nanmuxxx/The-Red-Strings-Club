# V0.4 实验室接入契约

V0.4 是配方、原料、风味和实际倒入量的权威实现。本页的三个 TypeScript 适配器位于 `app/src/integration/`，只接收调用方传入的数据；调用本身只进行本地计算。版本前缀 `rsc.lab.` 表示实验接口。它们未接入正式游戏入口。本期的四幕、收藏与 PNG 均由现有 V0.4 流程负责。

## 美术台 · rsc.lab.art-frame/1

`projectArtFrame(candidate, assessment, actualLines)` 供场景、杯具和音效层消费。调用方从同一次调酒台更新取得已选 Candidate、该帧实际原料行及针对这些行产生的 Assessment。每个原始槽位下分别提供推荐/实际原料 ID 与毫升数，另有估计风味、目标风味、当前总毫升数和通过约束标志。返回的对象、数组、行与两个向量都已复制并冻结。未倒入时传入每个槽的一行零量。提前松手后用新行和重新计算的 Assessment 生成下一帧。

行重排时以 `slotId` 对齐。总量冲突、缺行、重行或非法用量直接报错。仅有总量和槽位不能证明两组等容量液体具有同样风味，因此调用方须保持同一调酒台更新的三个输入成组传递。美术层可以从帧自行生成临时材质、色差或声音；配方和实际液量的修改仍需回到调酒台，经验证后再生成新帧。

## 私人酒单夹 · rsc.lab.archive-view/1

`readArchiveView(savedRow, { includeStory })` 读取现有 `SavedDrink` 行，先调用共享的 `readDrinkSpec`，只接受校验通过的 final 快照。可读取已支持数据版本的 DrinkSpec 1.0 和 2.0。返回存档 ID、时间、杯名、类别、实际原料用量、总容量、步骤与原记录过敏提示。零点一时期裸行由已有 `createArchive().list()` 解码后，再传入 `item.record`。

调用方根据 `ok` 处理结果。`unsupported-version` 和 `invalid-record` 都应保留源记录并提示用户；接口没有存储写入行为。默认视图省略另存的私人故事、AI 叙事、口味与原料限制。只有用户在本次私人阅读中主动选择查看已附入的故事时才传 `includeStory: true`。原记录未附故事时结果也没有该字段。杯名属于酒单内容，可能带有创作时的个人联想。成人酒单返回原类别；打开成人内容时沿用产品既有成年门槛。

## 私人酒柜 · rsc.lab.private-pantry/1

`readPrivatePantry(dto, adultConfirmedThisSession)` 接收从私人酒柜读出的 JSON，返回独立的 `IngredientConstraints` 和 `TastePreferences`，用于填充下一杯的临时选项。协议使用当前目录里的稳定原料 ID、工具 ID 和已登记过敏原。可用原料或工具缺省表示不给该项设限；空数组表示明确没有。显式排除项与过敏原数组必须给出。口味值落在六个已知轴各自的 −1 到 1 区间。

```json
{
  "protocol": "rsc.lab.private-pantry/1",
  "available": ["orange", "soda"],
  "excluded": [],
  "allergens": [],
  "tools": ["glass", "measure"],
  "tastePreferences": { "sweetness": -0.4, "freshness": 0.6 }
}
```

未知版本、字段、口味轴、ID、过敏限制及超范围的数值均返回失败。使用方需停留在输入确认界面，向用户展示问题并允许主动更正。存储的成年标志属于未知字段，将拒绝整条记录。会话成年确认只能由当前交互的 age gate 传入第二个参数，默认 false；是否选含酒精模式仍由用户单独决定。

## 平台边界与合并顺序

| 顺序 | Owner 验收后可执行的步骤 | 回归证据 |
| --- | --- | --- |
| 1 | 从 Owner 确认的 V0.4 SHA 建立独立集成分支。固定 types、catalog、engine 和 DrinkSpec 版本，核对各实验室当前 SHA 与未提交工作。 | Legacy 16,384 组对照、V0.4 数据 与双协议测试、单文件构建指纹 |
| 2 | 先集成沉浸美术对只读帧的一处订阅。杯具、场景与声音按子模块分批审查，测同一量表的前后帧、减少动态及中断。 | 桌面和模拟触屏截图，长按早松后的液量/风味，设备边界 |
| 3 | 接入私人收藏的只读酒单视图，再接入私有酒柜的手动导入预览。收藏、故事附入、移除和长期偏好写入分别保留明确授权点。 | 双版本收藏、未知版本保全、原文授权、硬约束与会话年龄测试 |
| 4 | 最后核对 Release Foundation 的构建和分发假设。单文件 HTML 必须支持 file/offline；联网代理与密钥继续留在服务端。最终以 Owner 授权的本地发布候选作回归。 | strict 类型、全部单测与浏览器测试、离线文件、网络失败、构建体积与归档保护 |

三个协议 ID 是 DTO 版本标识。后续实验需要在浏览器临时缓存原型时，应选择各自的独立键前缀，例如 `rsc.lab.art.` 与 `rsc.lab.private.`。正式收藏键 `red-strings-archive-v2:` 以及旧键 `red-strings-recipes-v1` 由既有存储模块单独管理。引入跨域同步、服务工作线程、账号、遥测、外部上传或公开发布均属于各自后续阶段。

本契约的自动化覆盖见 `app/src/integration/adapters.test.ts`。原型分支与本契约之间的实际接入、真机适配和端到端验收为 NOT STARTED。

## 构建与发布接入细节

- Vite 的客户端根为 `app/`，产物为 `dist/index.html`。仓库根目录 `index.html` 和 `competition/v0.1/` 是参赛件。平台打包应显式引用 dist，以 `scripts/verify-offline-build.mjs` 核对唯一 HTML 和内嵌位图、字体、音频。
- 采用 Node 22.12+ 和已锁定的 devDependencies。运行 `npm ci` 后依次构建和执行浏览器测试，文件模式测试读取刚生成的 dist；服务模式测试使用独立回环端口 5194。此次交付的联网本地服务使用 5184。
- 服务端提供 `/api/bartender/status`、`/api/bartender` 和 `/api/bartender/narrative`。保持同源、受限的请求体、去重、错误格式和来源响应头。服务端密钥只载入既有北京项目配置。静态 file 入口有完整的本地生成与命名路径。迁移 Vite 加载器前应复验扩展名与构建配置提示。
- Phase 6A 若引入产物缓存或新的站点地址，需验证旧收藏按原 origin / 文件路径隔离、旧版本与未来版本的读写策略。复测旧文件离线、双协议酒单、PNG 实量、无重复付费请求、HTML 体积及 SHA。
- 若 Owner 采用独立品牌提案，先完成字体、原画、音乐与名称的发行确权，再在单独集成提交中应用。品牌文字和视觉资源不得引发 DrinkSpec ID、原料 ID 或收藏键改名。最终由 Owner 决定是否将候选分支送入正式发布流程。
