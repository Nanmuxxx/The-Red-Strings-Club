# V0.7 Integrated Alpha · 本地验收

**VERIFIED** · 2026-11-28，上海时间。分支 integration/v0.7-alpha，基线 1939395。可运行产物对应 f0951ab；后续测试与证据提交见本分支日志。主视觉选择仍由 Product Owner 验收。

[打开本机 Web Edition](http://127.0.0.1:8797/) · [打开 Portable 单文件](../../dist/portable/index.html) · [真实千问闭环录像](evidence/live/walkthrough.webm)

## 从吧台到收藏馆

默认 Heritage Noir。右上角「房间」可进入六弦、调酒台、收藏馆、私人酒柜与设置。三个新布景和 Classic 共用实际对话与酒方。输入、等待、应答、确认、进台、倒酒、停止、出杯和纸单都接在正式事件上。七种姿态使用同一人物图谱，八类拟音共用可中止的声音控制，保留原创曲《吧台余灯》。布景与酒具只读实际状态。美术材料与指纹见[素材登记](../qa/v07-art/assets.json)。

| 实际应用画面 | 桌面 | 模拟触屏 |
|---|---|---|
| Heritage Noir | [默认酒馆](evidence/art/advanced-desktop-heritage.png) | [手机竖屏](evidence/art/advanced-mobile-heritage.png) |
| Rainy Cyberpunk | [雨夜](evidence/art/advanced-desktop-rainy.png) | [手机竖屏](evidence/art/advanced-mobile-rainy.png) |
| Intimate Midnight | [近景](evidence/art/advanced-desktop-midnight.png) | [手机竖屏](evidence/art/advanced-mobile-midnight.png) |
| Vintage Archive | [纸本档案](evidence/archive/vintage-desktop.png) | [纸本档案](evidence/archive/vintage-mobile.png) |
| Memory Cabinet | [记忆陈列柜](evidence/archive/cabinet-desktop.png) | [记忆陈列柜](evidence/archive/cabinet-mobile.png) |
| 私人酒柜 | [酒柜与偏好](evidence/advanced-desktop/pantry.png) | [酒柜与偏好](evidence/advanced-mobile/pantry.png) |

两个收藏界面读取同一 ArchiveRepository，支持按月、主弦、原料与风味筛选、故事或标签搜索、喜爱、手记、分享选项及带预览的 JSON 导入。历史复做提供可逐项勾选的备料与实际制作清单，保留当时的名字、用量、步骤、日期及数据版本。酒柜使用正式目录的 52 个原料 ID，无样例入库。存量、常用、尽量避开、明确排除、工具、过敏原、六维口味及无酒精偏好均可在本机编辑。出杯与 PNG 读取同一 DrinkSpec。

## 真实千问验收

本轮新写的虚构故事讲述修好一把黄伞，收到邻居系在伞柄上的折纸鲸鱼。用户主动发给北京 qwen-flash，确认主弦「喜悦」8、好奇 6、亲近 2。启用私人酒柜后，Advanced Engine 选出《橘色潮汐》。实倒鲜橙汁 **80 mL**、无糖苏打水 **100 mL**。用户另行选择使用故事摘要题名，千问给出《星露微光》。题名前后的原料和步骤逐项一致，保存、PNG 下载、档案室双视图和照原方复做全部完成。

对话与题名各一次，实际 2 / 授权上限 3 次，供应商响应累计 1,494 输入 token、193 输出 token。本次未发生修复重试，未核对账单。演示使用 457a44e，之后产品代码仅调整酒单两处触控高度。验收只记录夹具的虚构内容。服务端运行日志只打印汇总用量。

[对话与确认值](evidence/live/conversation.json) · [题名请求及回复](evidence/live/naming.json) · [实倒快照](evidence/live/cup.json) · [纸酒单](evidence/live/named-cup.png) · [实际下载的 PNG](evidence/live/receipt.png) · [用量](evidence/live/usage.json)

## 库存与口味怎样改变真实酒方

- 在隔离浏览器只登记橙汁、苏打水、杯子和量杯。酒方给出 75 / 105 mL。进入调酒台后移除橙汁，页面要求重新确认，生成按钮禁用，并提示库存不足。关闭本次库存筛选、保留排除橙汁与牛奶过敏条件后，实际成杯为绿茶汤 100、苹果汁 70、柠檬汁 10 mL。[库存与硬约束记录](evidence/advanced-desktop/pantry-proof.json)
- 固定「释然 70% · 勇气 30%」、同一组库存和工具，只改两条已保存的口味轴。少甜、偏清爽给出薄荷浸液／柠檬汁／原味糖浆 155 / 15 / 10 mL；偏甜、少清爽得到蔓越莓果汁饮／青柠汁／无酒精姜汁汽水 70 / 10 / 100 mL。桌面与模拟触屏均复现。[桌面数据](evidence/advanced-desktop/taste-proof.json) · [模拟触屏数据](evidence/advanced-mobile/taste-proof.json)

## 集成测试与隐私

| 验收项目 | 结果 |
|---|---|
| A/B/O　原引擎、双协议、初赛件 | 严格类型通过；152 项单测通过。固定种子生成的 16,384 组 Legacy 差分一致。封存件 SHA-256 14/14 匹配。根目录参赛 HTML 和封存目录与基线之间无 Git 差分。 |
| C/D/G/H　AI 姿态、实倒、酒柜与安全 | 正式回归 78/78，覆盖基线、工程版、对话和 Advanced 桌面／模拟触屏。验证冻结帧、按压松手、量变与色变、实量导出、库存变更触发重选、偏好变方、排除阻止历史复做。含酒精需主动选择及会话内成年确认。 |
| E/F/I　收藏、复做与隐私 | 1.0/2.0 完整快照、未知版本、双页独立保存、过时编辑、故事撤回、备份与导入、两种视图、用户选择分享内容均覆盖。PNG 的原文与题记独立选择。酒柜或收藏不传入模型；题名仅发送当杯成分、实量、确认六弦等白名单字段与经选择的摘要。 |
| J/K/L/M　离线与 PWA | 双击单文件断网完成全流程。另有 13/13 发行版测试，含 Chromium、Firefox、WebKit、320px、iPhone/Android 尺寸触屏模拟及横屏。在隔离的 Chromium 配置实际安装、独立窗口启动、离线重载并卸载。双页等待更新，坏版本保留旧壳。可选场景首次选中才进入缓存，断网遇到未缓存场景保留已经加载的环境。 |
| N　服务端边界 | 同源检查、限流、并发上限、去重、取消、超时、有界读写、模型响应校验及可用额度均有契约测试。对话、题名和格式修复共用服务端出站限额。客户端 22 个产物通过凭据标记扫描，重复构建的哈希全部一致。 |
| 真实模型 | 单独 1/1 联网闭环通过。其余常规测试使用本地规则或契约响应。 |

迁移只在隔离环境运行。打开真实收藏默认只读。用户预览并同意后，先备份再升级原键；重复执行不增加条目。损坏行和未知版本隔离。测试包含备份写入失败、升级中断、重试及恢复，恢复尊重迁移后的编辑和删除。v0.1 裸行当年只存输入与实量，缺失的原始名字、步骤和日期无法还原；完整快照沿原文展示。对含有未能核实的原料安全条件的初赛复做采用保守拦截。[存储与恢复细节](../architecture/ARCHIVE_V07.md)

## 两个版本的实际开销

| 版本 | 磁盘大小 | 桌面冷开／回访 | 390px 触屏模拟冷开／回访 |
|---|---:|---:|---:|
| Portable | 2,747,657 B，1 个 HTML | 140 / 85 ms | 122 / 84 ms |
| Web | 1,986,527 B，21 个文件 | 42 / 26 ms | 44 / 38 ms |

耗时为从导航到首次成功展开开场对白。Chromium 156.0.8078.4，本机回环 HTTP、无网络及 CPU 节流，每格取三次中位数。冷开传输的 gzip 响应体共 1,836,325 B 和 221,568 B，Web 减少 87.93%。热开分别为 0 B 和 55 B。Web 音乐、扩展中文字库和非默认布景按需加载。Portable 的 HTTP 测量用于同口径比较，实际双击从磁盘读取。Portable SHA-256 为 `51b09871a6dc69c58f834384689c9c457117d9998c6591a996d1a3d7d011b5a2`。

[分文件大小与哈希](evidence/platform/sizes.json) · [24 次测量与请求明细](evidence/platform/performance.json) · [浏览器矩阵](evidence/platform/matrix.json) · [可选布景的离线行为](evidence/platform/optional-art.json)

## 提交与回退边界

| 批次 | 本地提交 | 回退单位 |
|---|---|---|
| 0 基线 | 7b69c54 | 固定来源、依赖图、风险与所有权 |
| 1 美术 | f6ae419 | 布景、真实事件、冻结帧、音频 |
| 2 收藏 | c10b8f8 | 正式仓储、双视图与历史复做 |
| 3 酒柜 | 4af3f36 | 正式 ID、库存、偏好与硬约束 |
| 4 迁移 | 1f41fef | 预览、确认、日志与恢复 |
| 5 平台 | 6551420、4751e5f | 双构建、PWA、缓存、代理成本边界 |
| 6 产品入口 | f4975d7、5352dbe、350cdcb、457a44e、f0951ab | 房间导航、PNG 隐私、历史安全检查、音效及触控大小 |
| 7 集成验证 | bbdefa1、b05c2f0、2227654、ef47dff、1e18e3d、650f12b、8b60146，以及分支末尾验收提交 | 实际集成测试、实测数据、截图及验收报告 |

工程回退按依赖逆序 revert。真实收藏的数据恢复由用户从「备份与导入」主动操作。Platform 原补丁 SHA-256 为 `3534429868f623b1f63b196c4367a495215eb070d467f468758cd1fa4d2e1936`，其 56 个实验文件供适配时对照。独立集成应用不带实验室目录。分支仅在本地，保留 main、develop、比赛封存和远程引用。

## 四幕视觉验收

四个宽度 320、390、768、1440 共采集 45 次场景状态，未观测到横向溢出或未捕获异常。实测触摸取消与丢失指针捕获后停止倒酒、短视口输入、音频播放和暂停。酒单的两处展开目标由 28 px 增至至少 44 px，修复后复验。

design-taste-frontend 实际输出 `GATE: FAIL 21 (round 2 of 3)`。21 项主要对应像素底片放大、人物与场景分层、世界容器边缘、单屏结构与营销滚动动效。四个布局宽度的唯一结构发现均为缺少通用 .wrap。性能探针 0 项失败、3 项提醒。保留原有图片、像素字体、离散帧与音乐，最终主视觉交由 Owner 选择。[逐项门禁与 23 张实页截图](../qa/v07-visual/README.md)

## Owner 验收与后续路线

| 阶段 | 工作与边界 |
|---|---|
| V0.8 · NOT STARTED | Owner 在三种布景中审定正式主视觉；iOS 与 Android 真机验证输入法、系统安装、音频及长按。修订品牌与原始素材授权记录。 |
| V0.9 · NOT STARTED | 首批无酒精配方实际制作、记录原料与甜酸苦香、复做并校准版本。补充源于历史材料的原料对应关系，扩大可安全复做的旧配方范围。 |
| V1.0 · NOT STARTED | 经 Owner 授权后进行部署排演、HTTPS 域名和多实例成本控制、监测、回滚及发行复审。账号与跨设备同步另行立项。 |

当前实饮记录 **0 杯**。在部分浏览器中，file URL 的本地存储和 Web Locks 会受到限制，跨浏览器或换路径需要人工导出／导入。回环代理的预算按单进程计，重启后的额度必须重新按授权设置。正式发布、真机与主观试听均待 Owner 后续验收。[感官测试计划及空记录表](SENSORY.md) · [构建、运行与复验](../integration/PLATFORM.md)
