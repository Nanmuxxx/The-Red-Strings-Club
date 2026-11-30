# 酒保、收藏和身份边界

| 操作 | 数据去向及约束 | 回归入口 |
|---|---|---|
| 把故事递给 Isack | 先征求本桌同意。关闭、重开、取消时使旧请求失效。勾选的历史节选或习惯才进入后续请求。应用日志只支持汇总用量，线上 Worker 配置关闭 observability。服务商自身的数据保留及账户策略需要运营方在控制台确认。 | `tests/e2e/bartender.spec.ts`、`tests/connected/experience.spec.ts`、`server/vite.ts` |
| 确定风味 | 模型只建议情绪、强度、风味方向及题名。确认后由本地引擎计算候选、验证库存、排除项与过敏原。用户主动选择鸡尾酒，并在会话内确认成年。推荐基酒用量不会因负面情绪增加。 | `app/src/engines/advanced/cocktails.test.ts`、`tests/e2e/advanced-ui.spec.ts` |
| 收藏和下载 | 保存原文、把故事放进 PNG、使用历史内容作 AI 记忆各有独立控件。云同步会剔除故事正文、AI 对话、逐弦理由；确认弦名、手记及标签仍可能包含个人信息。删除故事时会更新本机收藏及相应恢复副本。已经手动导出的文件由持有人保管。 | `app/src/services/storage/archive.ts`、`app/src/connected/projection.ts`、`tests/e2e/advanced-v07.spec.ts` |
| 公网旅客 | 当前在线 Worker 的会员能力请求返回 404。候选版的同一只读探针明确返回 guest-only，旅客卡介绍本机备份。会员读写端点继续关闭。实际会员部署仍需配置身份提供方与数据库。 | `server/production-bartender.test.ts`、`tests/connected/experience.spec.ts` |
| 本地双设备 | 登录后预览、确认才合并并开启同步。按帐号及设备范围读写，基础版本、幂等操作编号和墓碑保护删除及冲突。已登录页面收到 401/403 会清除当前身份及标签页恢复信息，即使网关没有返回 JSON。临时断网仍沿用既有已验证、未到期标签页策略。 | `server/connected/api.test.ts`、`app/src/connected/sync.test.ts`、`tests/connected/member-offline.spec.ts` |
| 实倒与复做 | 普通出杯后采用杯中实量；单独选择「取推荐酒方」采用建议量。DrinkSpec 中分别保存了推荐配方和实倒记录。收藏、PNG、历史复做读取冻结结果。 | `tests/e2e/advanced-comparisons.spec.ts`、`tests/e2e/advanced-adaptive.spec.ts` |

本地会员测试使用隔离的临时 SQLite 及合成身份。生产环境只读检查不涉及私人记录。公开服务的身份提供方、会员数据库恢复及跨境网络体验不在本轮实测范围。药用、疗效或心理诊断不属于酒方目标；原料标注也无法确认现实厨房的交叉接触情况。
