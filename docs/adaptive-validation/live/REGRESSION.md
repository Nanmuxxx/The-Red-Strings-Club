# 最终回归与验证范围

Node 24.22.0，macOS，本地隔离测试数据。

| 执行项 | 结果 |
|---|---|
| 单元测试 | Tests  198 passed (198) |
| 计量与重复授权保护 | ℹ pass 2 |
| 桌面与模拟触屏的四幕 E2E | 100 passed (47.9s) |
| 等待 5 秒、取消与本地入口（最终文案） | 2 passed (1.2s) |
| 会员、酒柜、同步、隐私、离线 | 7 passed (13.0s) |
| Web、Portable、PWA、Chromium、Firefox、WebKit、模拟手机 | 13 passed (23.7s) |
| 两份真实建议在限制库存、口味及硬排除下调酒复做 | 2 passed (2.8s) |
| 类型、可复现双构建、客户端扫描 | Verified identical hashes across two builds and scanned 22 client artifacts. |
| 初赛引擎对照 | 16384 archived vs. foundation recipes matched (seed 129). |
| 冻结提交的 SHA-256 指纹 | 14/14 匹配 |
| 影片可播放性 | Chromium 实际解码 A 1280×800（7.40s）、D 1280×800（11.20s）、E 390×844（10.92s） |

D/E 在同版本界面通过输入故事、明确同意、显示真实候选、调弦和实倒。额外的库存复核显式排除橙汁和牛奶过敏原，启用清爽偏好，在真实 UI 保存、刷新和复做。原方与实倒结果分别保留。[D 受限酒柜](replay/stocked/D.json) · [E 受限酒柜](replay/stocked/E.json)

双设备验证使用本地同步服务。模拟触屏以外的实体设备、线上会员数据、生产流量、精修 Prompt 的新生成表现均未验证。未来 Web/PWA 升级还需验证旧版缓存客户端与新在线适配器的组合。
