# V0.3 Intelligent Bartender · 本地验收记录

**真实千问闭环 VERIFIED。** 2026-11-27 使用 Owner 授权的北京百炼配置，在本地 Chromium 通过同源代理调用 `qwen-flash`。四组虚构自由输入均获得合法建议，经玩家确认后，按屏幕上的原料逐瓶倒入、出杯、收藏并成功下载 PNG。三组中文和一组英文共留存六条经过双端校验的真实回复。角色口吻及正式发布仍由 Owner 验收。

[进入本地酒馆](http://127.0.0.1:5183/) · [人格手册及 A–I 场景](../design/ISACK_CHARACTER_BIBLE.md) · [模型接口](../architecture/AI_PROVIDER.md) · [回复协议](../architecture/BARTENDER_RESPONSE.md) · [全部变更路径](ISACK_CHANGED_FILES.txt)

## 试玩与复现

在本 worktree 运行 `npm ci` 和 `npm run dev -- --port 5183 --strictPort`。默认模型为 `qwen-flash`。根目录的 `.env.example` 有北京地域配置项。配置或更换本项目的服务端密钥后需重启。直接打开构建产物 `dist/index.html` 可在完全断网的浏览器制作酒单。

1. 在吧台写故事。在线配置可用时，Isack 会在发送前说明接收方和问答范围。选择「留在本地」可以带着原文继续。「直接拨弦」支持空故事，从六根静音的弦开始。
2. 接收完整且校验通过的回复后逐字播放，点对白可立即显示全文。Isack 可以追问、提出一组候选，或在危机场景停止推荐。选择「用这组弦开始」后仍可改动。选择「我自己来拨」会交还一组空弦。点击进入调酒台才确认调弦，默认无酒精。
3. 断线时可重试同一轮、采用本地规则或直接拨弦。酒单、收藏与下载读取同一份最终 DrinkSpec。主动导出的 PNG 可包含原故事，默认收藏不附原文。

[带来源标记的交互录像](isack/fixture-walkthrough.webm) 从同意、追问和试音进入调酒，再演示下一桌断线后自行拨弦出杯。录像中的响应由测试程序提供。本次字效使用完整回复后逐字显示，音轨和画布沿用原版。录像录制时开启减少动态。

| 场景与来源 | 桌面 1440 × 900 | 模拟触屏 390 × 844 |
| --- | --- | --- |
| 发送同意，配置状态由测试提供 | [桌面](isack/bartender-desktop-consent.png) | [手机](isack/bartender-mobile-consent.png) |
| 六弦建议，合成回复 | [桌面](isack/bartender-desktop-suggestion-fixture.png) | [手机](isack/bartender-mobile-suggestion-fixture.png) |
| 请求中断，合成故障 | [桌面](isack/bartender-desktop-fallback-fixture.png) | [手机](isack/bartender-mobile-fallback-fixture.png) |
| 文件启动，Chromium 断网 | 桌面由原有整程回归覆盖 | [实际本地规则入口](isack/offline-file-mobile.png) |

## 自由故事与真实采样

已验证的合成案例使用初赛预设以外的故事：“我把修好的收音机还给外婆。她没说话，把天线朝我这边挪了挪。”玩家选择记住她挪天线的动作。在候选 `[0,0,8,0,2,0]`、主弦 `warm` 的用例中，接受后亲近占 80%，眷恋占 20%，出杯和收藏中的最终档位一致。另一用例主动把好奇升至 10，最终主弦变为 `fresh`。第三条路径拒绝候选，从零调弦。实际权重来自测试 Fixture；这些结果仅证明玩家操作和数据流。

### 真实千问样本与最终酒单

下表的档位来自这次实际返回值。数组顺序为勇气、释然、亲近、喜悦、眷恋、好奇，范围 0–10。四例均为无酒精配方，毫升数来自玩家逐瓶操作后收藏的最终 DrinkSpec。每份样本内含按顺序发送的发言、原始回复的已校验字段与出杯快照。

| 虚构故事与选择 | 回应或建议理由节选 | 候选档位 | 实际出杯与证据 |
| --- | --- | --- | --- |
| 比赛散场后仍攥着号码布；追问后选择记住慢慢呼吸的那段路 | “你想把卸下重担后那口长气留下来。” | `[0,8,0,2,0,0]` | 《雨停在门口》165 mL。[两轮回复](isack/live/encore/sample.json) · [桌面建议](isack/live/encore/suggestion.png) · [下载的酒单](isack/live/encore/export.png) |
| 绿皮车开走后，来客把她留下的一只橘子放回空椅 | “你把一只橘子放回空椅子上。” | `[0,0,3,0,7,0]` | 《留一盏灯》150 mL。[回复](isack/live/platform/sample.json) · [模拟触屏建议](isack/live/platform/suggestion.png) · [下载的酒单](isack/live/platform/export.png) |
| 读完录取邮件，先在地图上放大新校区旁的旧书店 | “你放大了旧书店的位置。” | `[0,0,0,2,0,8]` | 《沿河吹风》145 mL。[回复](isack/live/admission/sample.json) · [桌面建议](isack/live/admission/suggestion.png) · [下载的酒单](isack/live/admission/export.png) |
| 普通的一天，吃吐司时发现椅子上的影子挪了位置；想保留下发现新事物的一刻 | “You noticed the shadow move while you were still there.” | `[0,0,0,2,0,8]` | 《沿河吹风》145 mL。[两轮英文回复](isack/live/ordinary/sample.json) · [英文建议](isack/live/ordinary/suggestion.png) · [下载的酒单](isack/live/ordinary/export.png) |

首次实测，千问曾返回一段不合法的普通文本，并在建议里错误附上选项，代理拒绝了这些输出并返回 502。随后调整服务端请求：用带角色标签的数据传递历史，给出完整协议示例，并明确建议状态的空选项。重测中文三例全部通过（7.2 秒），英文一例另行通过（3.4 秒）。这些时间包含浏览器操作，不是单次模型时延。原始样本也暴露了追问字段与对白中的重复问句；最终界面在追问时保留观察和一个专门问题，在建议时保留陈述。英文建议截图记录当时的实测，最终呈现另有真实样本回放断言。部分对白会复述来客的细节，模型的文学表现、解释是否贴切仍需 Owner 品评。

已获授权且本地服务已启动时，可运行 `npm run test:ai:live` 单独复验。该套件不拦截网络，检查来源响应头、有效协议、收藏档位和实量，并保存真正下载的 PNG。每个案例最多四次提交，每次最多一次格式修复。新的授权实测产物写入 `output/playwright/live/<场景>/`。日常回归不会触发付费调用。

## 本地测试

| 核验 | 结果 |
| --- | --- |
| 类型与版本 | VERIFIED · Node 24.22.0、npm 11.19.1，严格 TypeScript 覆盖客户端、代理、配置与测试。 |
| 单元与契约 | VERIFIED · 96/96。原 25 项、协议与本地安全 51 项、服务端与合成上游 20 项。涵盖上下文角色、拒绝额外字段、0–10 的整数档位、主弦并列、非法输出修复、超时、取消、重复请求、并发、脱敏错误与用量统计。 |
| 确定性引擎与归档 | VERIFIED · 固定种子 129 的 16,384/16,384 组初赛配方一致。domain、engines、原有字体、位图及音乐无差分。初赛 14/14 个封存指纹通过。 |
| 浏览器 | VERIFIED · Chromium 44/44，22.9 秒。原初赛 8 项、原工程版 16 项、V0.3 桌面和模拟触屏各 10 项。覆盖同意前零 POST、拒绝发送、中英跨轮、拒绝建议、主动改弦、断网与坏输出回退、清除后迟到响应、危机停止推荐、收藏隐私、实量一致与下载。 |
| 布局及输入 | VERIFIED · 桌面 1440 × 900、模拟触屏 390 × 844。另检查 1024、820、768 和 320 宽；320 × 430 的缩短视口下复核长对白、输入焦点、跳过和横向溢出。正常及减少动态均有用例。 |
| 单文件 | VERIFIED · 唯一产物 2,557,114 字节，较 V0.2 的 2,540,272 字节增加 16,842 字节，Vite gzip 约 1.732 MB。SHA-256 为 `e9d32b2080110c3516ae79685c983b72b7f494cd7ae23f5ac3a7f89800ba19e7`。音频、字体、像素原件均以内容摘要匹配。独立干净克隆构建的 HTML 指纹也相同。 |
| 模型服务 | VERIFIED · 北京千问 Chat Completions、真实鉴权、两次实际追问和四个收藏与导出闭环。已验证授权密钥不出现在构建产物中。账单金额未核对，未进行负载测试。 |

## 视觉门禁、债务与后续

design-taste-frontend 与 frontend-art-direction 按既有四幕基线检查；Playwright 在实际浏览器操作，本轮继续使用原有 Canvas 与 CSS 动效。候选界面与 V0.2 开场在桌面 1278 × 458、手机 390 × 222 的酒馆区域逐通道比较，差异为 0。[门禁逐项记录](ISACK_VISUAL_GATE.md) · [原有视觉基线](../design/DESIGN_SYSTEM.md)

通用门禁开放 16 项，沿用 3 个项目豁免。桌面/触屏均已复核交互；实体 Safari、Android、系统软键盘和音响听感待实机验证。原素材和品牌正式发行确权仍待 Owner。新增的 16.8 KB、跨实例额度、计量核对、双语安全规则覆盖、Qwen 模型版本漂移和未来 Vite 原生配置加载器的导入兼容提示进入维护清单。Workers 部署、生产流量、计费账单和 Owner 对叙事口吻的最终验收仍待安排。

## Git 与交付件

集成分支 `feat/isack-ai`，功能及测试检查点 `710151af3b4450ff04cada01781e9eb999140e57`，其后提交归档本报告与证据。原 `develop` 保持 `e6722033b6ec944bdc192df68d87aa265377a32b`。本地 `main` 与 `v0.1-competition` 标签所指提交均为 `69de84e1c715cf504c602b0f6115a126b20cfd04`，比实际远程 `main` 的 `c9e3f72e8517c88cab466e11c8bd49858fbf900c` 领先一个提交。V2 作品介绍源文件、PNG、ZIP 及 PDF 保留在原工作区。本次操作均在本地，正式发布由 Owner 决定。

新增 QA 媒体为本机 Chromium 对项目现有艺术的操作记录。带 Fixture 标记的对白由测试编写；live 子目录中的 Isack 对白由千问实际生成，输入故事均为本次原创虚构样例。仅用于本阶段本地验收，既有作品正式发行的授权边界仍按素材登记处理。[QA 媒体 SHA-256](isack/SHA256SUMS) · [Phase 3 的依赖、实施顺序、验收与回退](../roadmap/ROADMAP.md)
