# V0.4 架构

Vite 以 app 为根。app/index.html 保留定稿 DOM 层叠顺序和许可正文。严格 TypeScript 管理交互边界，原生 Canvas 绘制像素。构建内联资源，dist/index.html 可直接从文件系统启动。保留 DOM 和 Canvas 减少字体重排与触点坐标变化。当前一个窗口、五个可见场景，服务端采用同源 Fetch API 处理函数，Vite 在本机提供开发和预览适配。

| 目录 | 所有权与契约 |
| --- | --- |
| app/src/app、main.ts | 类型化 DOM、品牌显示名、场景切换及模块装配。页面标题和 PNG 品牌字符串由 brand.ts 维护，招牌的美术排字、固定模板和附带声明列入未来品牌审查。存储键独立于显示名。 |
| features/audio、art、assets、styles | 长驻音轨、Web Audio 合成音效、位图与画布、设计 tokens。切幕仅隐藏场景，继续使用同一 audio 元素。 |
| features/emotion-strings、mixology | 六弦草稿独立于初始建议；确认时将候选或初赛酒方传给调酒台，由推荐行创建 MixingSession。同一 session 的实量驱动液面、颜色、读数与出杯。 |
| domain/mixology、engines/advanced、integration | 三层风味与配方模型、双协议快照及外部实验室投影。业务状态、约束和实际毫升由 Phase 3 维护。见[引擎](RECIPE_ENGINE.md)与[适配接口](PHASE3_INTEGRATION.md)。 |
| domain、engines（Legacy） | 中立协议、18 种初赛原料、6 个基方，以及无 DOM 依赖的映射、数量、步骤和版本校验。 |
| services/ai | 本地规则供调弦入口和 offlineProvider 使用；protocol.ts 在浏览器和服务端校验上传许可、轮次、候选弦值与响应状态。 |
| features/bartender、server | 在吧台保存本桌短会话。服务端校验请求、调用 Qwen、校验回复。前端通过玩家接受按钮将候选交给 tuner，最后按现有流程确认并开始调酒。 |
| features/recipe、archive、services/storage | 纸酒单与图片读取同一份最终快照。持久记录按独立收藏 ID 存储，能区分同种配方的不同夜晚。初赛酒单只读转换，用户明确删除时只删除选中项。 |

## 状态及中断

club 包含入店和对白，tune 包含调弦和实时预览，mix 包含建议用量与实际倒入，result 展示最终酒单，shelf 是可从任意幕进入的收藏夹。回到调弦保留故事和六个档位。相同的故事、主弦、类别和档位可恢复同一杯，改变配方后重新取空杯。出杯返回调酒台保留实量。“使用建议酒方”会明确将本杯设为建议量。

松手、指针取消、失焦转入后台或离开调酒台时停止倒入。进入酒单夹记录返回位置，离开时恢复原幕。再次进店制作新酒单清空草稿。普通切幕保留音乐，刷新回到酒馆并暂停音乐。文件离线运行已验证。通过 HTTP 冷启动仍需服务可达，服务工作线程属于 Phase 5。

损坏收藏逐项隔离，旧记录与正常记录仍可打开；存储写入失败时保留会话副本、展示提示并可导出。PNG 只下载到设备。跨标签页用 storage 事件刷新收藏展示。每张新酒单同步写入独立 key，避免立即刷新丢失以及不同标签增添酒单时相互覆盖。

## 平台扩展

[模型代理](AI_PROVIDER.md) 负责上游请求、限流和计量。[对白协议](BARTENDER_RESPONSE.md) 与酒单持久协议各自版本化。Phase 3 扩展原料、风味与替换协议；旧版快照仍按其版本读取。Phase 5 通过存储适配器扩展索引、同步、导出删除和离线安装。Workers/Hono、D1/R2、Capacitor 均为候选，未配置付费账户或部署。
