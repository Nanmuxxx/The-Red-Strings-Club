# V0.8 Connected Experience · 本地验收

**VERIFIED** · 2026-11-28 · 本地分支 `feat/connected-experience`，工作树 `千问比赛-Connected`。起点为 `integration/v0.7-alpha` 的 `1e5dead27a032c8daafebaee20605a08b20f157f`，最终产品代码为 `14f68d2`。后续提交收录验收文件。完整变更路径与提交在[交付清单](CHANGES.md)。

[打开本机 Web](http://127.0.0.1:8798/) · [打开离线单文件](../../dist/portable/index.html) · [双设备演示录像](evidence/scenarios/two-devices.mp4)

## 怎么体验

1. 进入吧台直接输入或选择一个故事，确认六弦、倒酒、出杯并收藏。游客全流程可离线使用。
2. Web 打开「房间 → 会员卡 → 使用会员身份」，两台独立浏览器选同一张合成测试卡。先查看本机与云端预览，再选择确认合并或继续旅客体验。默认不上传。会员卡内可以随时手动同步、暂停或恢复合并前的副本。
3. 在「隐私中心」管理本机记录、记忆授权、账号和设备。普通口味、个人习惯、所选酒单的三个结构化字段，以及一张收藏的前 180 个字符分别授权。读取自当前身份的数据，发送本次对话还要单独同意。故事与模型对白不进入云同步。
4. 当前预览只监听本机环回，使用 `CLUB_LOCAL_DIR="$HOME/Library/Application Support/RedStringsClub/v08-local-test"` 和零模型额度。重启命令在 [README](../../README.md)。本机开发/测试、隔离 D1 和生产模板的区别见[平台指南与 ADR](PLATFORM.md)。

## 可复核的场景

录像将两台独立 Chromium 的实际操作并排并以四分之一速度播放。保留两份原速录屏：[设备 A](evidence/scenarios/device-a.webm)、[设备 B](evidence/scenarios/device-b.webm)。测试中使用不同 Cookie jar、不同 Local Storage、同一真实运行的本地 API 与隔离数据库。断网由 Playwright 模拟。

| 场景 | 实际结果与证据 |
|---|---|
| A · 游客完成收藏 | 从吧台输入到出杯、选择保存故事、收藏；Portable 在断网浏览器中完成原四幕。 |
| B · 自主升级 | 登录和预览时本机原件存在，云端仍为空。拒绝后再打开、确认，方才上传。旧键、恢复和去重见[合并报告](archive-sync.md)与[预览截图](evidence/scenarios/merge-preview.png)。 |
| C · 两设备读同一酒方 | 两个设备会话对应同一会员。验证游客导入的酒单及会员在 A 新建的酒单在 B 可见，逐项核对实倒 mL 和保存的配方编号。[双设备数据](evidence/scenarios/two-devices.json) |
| D · 酒柜驱动推荐 | 固定 B 的故事与调弦，A 登记橙汁、苏打水、工具和口味。B 同步启用库存后，由苹果汁 75、姜糖浆 10、苏打水 95 mL 变为橙汁 75、苏打水 105 mL。[设备 B 酒方](evidence/scenarios/device-b-pantry-recipe.png) |
| E · 离线冲突 | 两端离线分别写不同题记。重连时同时呈现两段文字，用户选择 B 的题记后，A 读回同一段文字。[冲突画面](evidence/scenarios/offline-recovery-conflict.png) |
| F · 删除传播 | A 删除，B 收到版本 4 的墓碑，酒单从收藏馆消失。遇到本机独有的故事或 AI 命名时保留待确认冲突。 |
| G · 故事隐私 | 原件显式保存故事，设备间的上传请求和远端快照均未出现合成故事标记。只同步用户主动写的题记、标签等资料。 |
| H · 记忆撤回 | 本地供应商夹具记录授权时的习惯，下次发送已无该字段。另验证只授权所选酒单时不发故事，单独授权故事才发，删除后再次发送不带该原文。[请求检查](evidence/scenarios/memory-transport.json) |
| I · 身份隔离 | 服务端跨会员资源访问检查；同设备退出琥珀再登录靛蓝，看不到原会员的酒单。已打开的另一标签页也清除原会员界面。 |
| J · 服务故障 | 将会员服务固定为 503，界面提示可重试，当次仍成功调酒、保存和打开收藏。模拟断网时已验证标签页可以重载，新标签页默认为游客。 |
| K · 双版本 | Web、Portable 构建及重复构建指纹通过，22 个用户端产物通过凭据标记扫描。发行版矩阵覆盖 Chromium、Firefox、WebKit、窄屏/横屏模拟及 PWA 安装、离线重载、升级回退。 |
| L · 历史复做 | 原 1.0/2.0 快照按保存时的实际毫升、步骤与版本复做；测试也验证推荐量与实际量不同的酒单。仅存输入的初赛行留在原机并在预览中计数。 |
| M · 注销闭环 | 有收藏的本地合成账号注销后，旧会话 401，本机该账号键清除。再次登记同一别名得到新编号，云端为空，其他会员仍可登录。数据库测试另外检查级联清理。 |

## 回归、安全与视觉

| 运行项 | 实测 |
|---|---:|
| TypeScript 严格检查 | 通过 |
| Vitest | 178/178 |
| 原主流程浏览器矩阵 | 78/78 |
| Web / Portable 发行版矩阵 | 13/13 |
| V0.8 连接与隐私浏览器场景 | 6/6 |
| Legacy 差分 / 初赛封存 SHA-256 | 16,384/16,384；14/14 |
| 会员界面检查 | 6 种视口，36 个状态 |

[最终测试运行明细](evidence/verification/results.json)收录每个浏览器用例和通过数。会员 API 的 11 项后端契约测试包含独立的身份发行方签名测试与日志、文本边界检查。Wrangler 在本机 D1 应用正式迁移，另以本地 workerd 完成合成账号读写。完整范围见[安全验收](SECURITY.md)、[数据库 Schema 与首迁移](../../platform/connected/migrations/0001_club.sql)、[本机 D1 结果](evidence/platform-local.json)。

[旅客卡](evidence/art/desktop-guest.png) · [会员卡](evidence/art/desktop-member.png) · [隐私中心](evidence/art/desktop-privacy.png) · [手机记忆授权](evidence/art/phone-memory.png) · [六档尺寸检查](evidence/art/REVIEW.md)。保留三套场景、原人物、字体与音轨。新卡面的六弦为 CSS 图形。新增截图和录像的来源、指纹及授权边界见[媒体登记](evidence/media.json)。

通用全页视觉门禁仍开放 21 项，具体目标见[原始输出](evidence/verification/visual-gate.txt)。其中画布店招 1、像素放大 1、前景叠图 2、无营销滚动动效 1、首幕高度 2、分区高度 2、单区构图 2、HUD 等边缘 8、示例按钮缩进 1、缺少通用容器 1，与 [V0.7 逐项判读](../qa/v07-visual/README.md)一致。新会员界面另核对焦点、确认框默认取消、44 px 操作目标和窄屏溢出。一次并行集成期间的旧版舞台冻结帧断言失败，重新固定代码后整套矩阵通过，最终计数为完整运行结果。

## 产物和开销

见[体积与性能对照](PERFORMANCE.md)、[分文件指纹](evidence/verification/sizes.json)和[原始测量](evidence/verification/performance.json)。

## 边界与下一阶段

真实生产身份、远程 D1、公网发布、真实用户迁移均未执行。本轮真实模型调用为 **0**。完整 AI 调用路径在本轮以本地响应夹具验证，V0.7 的真实模型记录属于历史证据。离线设备获知服务端撤销依赖重新联网或本地会话到期；新设备需要联网验证身份。旧输入记录、设备私有原文和模型题签留在本机，完整本地导出由用户自行保管。损坏或无法识别的本地资料会要求检查备份后再同步。

33 张模板通过程序校验，真实制作 **0 杯**。真机系统输入、扬声器、长时间运行、独立品牌与素材授权、运营成本、备份保留及隐私文案均列入 [V0.9 RC 计划](RC-PLAN.md)。正式发布待 Owner 验收。
