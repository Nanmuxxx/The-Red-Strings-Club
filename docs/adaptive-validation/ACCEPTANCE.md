# 故事弦 · 本地集成验收

此页为授权前的历史检查点。授权后的 9 次实际请求、六案原始输出及录屏见[真实千问验收](live/REVIEW.md)。

2026-11-29，`integration/adaptive-validation`，基线 `d28f53a03ed8352955757e5b91888175354f2d57`。工程集成 **VERIFIED**，六案真实模型质量 **BLOCKED**。V0.9 的命名和公开发布留待 Owner 验收。

[本机 Web](http://127.0.0.1:8886/) · [Classic](http://127.0.0.1:8886/?strings=classic) · [Git 与三层语义](INTEGRATION.md)

## 模型与计量

既有服务端配置指向北京 qwen-flash，验收预览默认零额度。此次仅核对配置存在，未通过推理验证凭据余额或有效性。实际调用 0 次、模型费用 ¥0、真实输出 0/6。六案的理解质量、区分度和模型生成的风味方向均待实测。真实验证脚本覆盖原始请求、供应商响应、修复尝试、追问、tokens 和预算耗尽。在每次出站前记账；合成回放使用单独目录。

| 案例 | 原始输入 | 真实动态弦与质量判断 |
|---|---|---|
| A | 收到比赛晋级通知，既兴奋，又为终于结束连续几天的忙碌而松了口气。 | BLOCKED |
| B | 和喜欢的人在站台告别，明知道很快会见面，还是舍不得松开手。 | BLOCKED |
| C | 明明为考试准备了很久，成绩却不理想，我有些不甘心，又不想就这样放弃。 | BLOCKED |
| D | 今天什么特别的事情都没有发生，只是在傍晚散步时突然觉得生活很安静。 | BLOCKED |
| E | 我也不知道自己到底是什么感受，好像有点累，又有点期待。 | BLOCKED |
| F | 和朋友发生争执，我觉得委屈，也有些生气，但其实很珍惜这段关系。 | BLOCKED |

申请仅覆盖上述六案及必要的一句澄清答复。建议最多 9 次实际请求，含上游格式重试和追问，每次输出上限 800 tokens。北京公开单价按每百万输入 ¥0.15、输出 ¥1.50 估算，通常约 ¥0.003–0.013；按 9 次各 10,000 输入与 800 输出保守估算为 ¥0.0243，最终按供应商计量。也支持仅 6 次、每案一次。真实请求以 Owner 明确授权为前提。[官方价格](https://help.aliyun.com/zh/model-studio/qwen-flash) · [验证命令和逐案评审方法](../adaptive/AI-VALIDATION.md)

## 一段告别，两杯不同的酒

本例的对话起点取自标明来源的模拟响应。测试客人拒绝全部建议，亲自加上「期待」与「温柔」，选择清爽与醇厚。两次使用相同库存、清爽偏好 +1、排除橙汁、禁用牛奶过敏原。第一种原料都从推荐用量单独倒出 5 mL，纸质酒单与收藏记录实倒量。

| 用户确认的表达 | 目标风味（酸、甜、苦、辛、清爽、醇厚） | 出杯与实倒 |
|---|---|---|
| 期待 9 / 温柔 1 | 0.318、0.181、0.094、0.045、1.000、0.197 | 青苹茶信。绿茶汤 100、苹果汁 65、柠檬汁 10 mL |
| 期待 1 / 温柔 9 | 0.142、0.429、0.206、0.085、0.499、0.813 | 野莓双重奏。红茶汤 85、苹果汁 45、草莓泥 45 mL |

六案各自完成正式引擎验算、真实浏览器实倒、纸单、私人收藏及按原方复做。备份和跨设备测试使用本机隔离身份。配方目标、实际估计风味、各弦归一化贡献、历史毫升与步骤均可从案例证据重算。每案复做上游请求为 0。[六案记录](evidence/rehearsal/) · [B 案完整计算](evidence/rehearsal/B.json) · [期待为主的纸单](evidence/rehearsal/B-expressed-9-1-receipt.png) · [温柔为主的纸单](evidence/rehearsal/B-expressed-1-9-receipt.png)

## 回归记录

| 测试 | 实际结果 |
|---|---|
| TypeScript、Web、Portable、离线资源与可复现构建 | VERIFIED；双构建哈希相同，扫描 22 份客户端产物 |
| Vitest 与独立调用计量测试 | 197/197 + 2/2 |
| 桌面与模拟触屏完整四幕 | 100/100；含六弦编辑、弱网和迟到响应、自由倒酒、逐瓶调整、旧酒单和 PNG |
| 六案已采集回复的完整回放 | 6/6，数据来源 fixture:dry-run，0 次模型调用 |
| 会员、私人收藏馆/酒柜、偏好、离线与双设备同步 | 7/7；含 DrinkSpec 3.0 开放标签的备份、同步、筛选和冻结复做 |
| 发行版 | 13/13；含 Chromium、Firefox、WebKit、模拟 iPhone/Android、320px、横屏、PWA 安装及断网重开 |
| Legacy 初赛对照 | 16,384/16,384，seed 129 |
| 冻结指纹 | 14/14，比赛 HTML 及封存目录与已接受检查点无差异 |

游客首次加载只探测公开的会话存在状态。无 Cookie 时 `GET /api/club/session?guest=1` 返回 200、`private, no-store`、无 Set-Cookie；普通会话和会员增量接口匿名读取仍返回 401。新版检查覆盖有效、失效和撤销会话。桌面与移动首屏各自检测到 0 个失败请求。空闲复测为 0 FAIL、3 WARN，分别来自品牌字体及桌面像素背景放大。[性能探针原始记录](evidence/perf.txt)

此次使用模拟触屏，尚未对实体手机或投影实测。通用官网首幕视觉门禁仍有 19 项开放，涉及游戏固有的舞台构图、像素放大和网格等，已逐项记录。[视觉门禁](evidence/tuning/visual-review.md)

[经典琴板](evidence/tuning/advanced-desktop-classic.png) · [故事琴板](evidence/tuning/advanced-desktop-adaptive-fixture.png) · [移动端编辑后](evidence/tuning/advanced-mobile-edited.png) · [320px 长弦名](evidence/tuning/advanced-mobile-320-long-en.png) · [截图、来源与校验](evidence/tuning/verification.json)

## 本地复核与发布状态

在本 worktree 运行（Node 24，npm 锁文件安装依赖）。双击构建后的 `dist/portable/index.html` 可离线调酒。

```sh
npm ci
npm run build
BARTENDER_V08_SESSION_ATTEMPTS=0 DASHSCOPE_API_KEY='' CLUB_LOCAL_DIR="$PWD/.local/acceptance-club" npm run preview:web -- --port 8886 --strictPort
```

以下命令为零费用复演。重复运行时给新的 run-id，并将同一目录交给回放。

```sh
node scripts/adaptive-validation/run.mjs --run-id=local-demo-01
ADAPTIVE_REPLAY_DIR="$PWD/output/adaptive-validation/fixture/local-demo-01" npx playwright test -c playwright.adaptive-replay.config.ts
```

当前版本停在本机。生产发布仍待真实六案语义评审、以真实回复完成相同链路验证、Owner 验收及发布授权。生产账户/云端跨设备与真实线上流量未验证；本轮验证使用本机同步服务。
