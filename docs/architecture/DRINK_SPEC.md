# DrinkSpec 1.0 · 工程版酒方协议

状态 **VERIFIED**。接口在 `app/src/domain/model.ts`，计算、读取校验与测试在 `app/src/engines/`。引擎不读取 DOM、时钟、网络或浏览器存储。

## 一杯酒的生命周期

1. `AIProvider.respond(StoryContext)` 返回 `BartenderResponse`。本版使用 `offline-rules-v1`，按中文关键词选择问题和 7/3 拨弦初值。输出标识为 `kind: local-rules` 和 `source: suggested`。用户可重新分配六根弦。
2. `chordInfo` 计算六根弦的展示百分比和主弦。六项为 0–10 整数，顺序固定为勇气、释然、亲近、喜悦、眷恋、好奇。并列时优先指定的主弦，显示百分比按最大余数法合计 100。全静音无法生成酒方。
3. `buildDrinkSpec(entry, 'recommended')` 以当前六弦为本次调酒目标，忽略用量覆盖。主弦决定基础酒方和基底，其余弦按占比乘以各自剂量求和。第一伴弦决定引入的原料。替换量不得超过较大配料的 64%（取整），相同原料在加量前合并。若两项一样多，沿用初赛规则取第二项为替换来源。
4. 调酒台在 `MixingSession` 中持有同序的推荐配料和实际毫升。用 `'actual'` 可生成过程快照，零毫升表示仍未倒入。`'final'` 要求每项至少 1 mL。两者均显式接收完整的实际量。选用建议量时，调用方显式复制建议数量。构造后改动输入数组不会改变快照。
5. 酒单页、PNG 和收藏消费最终快照。持久化边界使用 `validateDrinkSpec` 从未知输入校验协议版本、类别、当前版本原料 ID 与顺序、用量、容量总和和状态一致性。收藏条目的标识与配方标识独立。

## 字段

| 字段 | 语义 |
| --- | --- |
| schemaVersion / stage | `1.0`，及 `recommended / actual / final` 三种工序 |
| id / baseRecipeId / name | 基于主弦、类别、工序、六弦档位与数量的稳定配方 ID、配方键、酒单名 |
| storySummary | 根据已确认主弦给出的抽象主题，不包含用户故事原文 |
| confirmedEmotion | `lead`、六个原始档位 `levels` 与 `source: confirmed`。百分比可确定性重算 |
| targetFlavor | 基础风味词、第一伴弦引入的原料及该弦占比。数值表示情绪映射权重 |
| category | `zero-proof` 或 `cocktail` |
| ingredients | 顺序固定的 `ingredientId / name / amount / unit`，本版唯一计量单位为 mL |
| totalVolumeMl | 实际列出的液体容量。冰块固定半杯，在步骤中说明 |
| steps / alternatives | 按当前用量生成的做法、初赛酒方的替换建议 |
| allergenNotes | 提示核对实际品牌配料表。十八项基础原料尚无品牌级过敏原认证 |
| validation | `valid` 表示量化约束已满足，`incomplete` 表示尚有原料未倒。两者都有 issues 数组 |

## 手工复核

比赛散场，勇气 7、释然 3，无酒精。推荐为冷乌龙茶 45、青柠汁 10、姜汁汽水 70、梨汁 20 mL，合计 145 mL。实际分别倒入 10、2、30、4 mL，最终酒方为 46 mL，步骤中的汽水跟随改为 30 mL。切换鸡尾酒后，基底为 30 mL 白朗姆酒。

## 版本边界

初赛旧条目无六弦时，可按原主弦单弦重建；无实际毫升的条目由迁移方显式取当时的建议量。`1.0` 的原料顺序与六弦算法属于持久化协议，改动时须递增版本并保留旧版读法。未知版本、越界用量和无效数组由调用方隔离，避免把损坏数据静默转成新的推荐配方。

Phase 2 的模型服务只返回叙事和候选情绪。Phase 3 再增加可追溯原料成分、风味强度、结构化替换和现实配方复核，并迁移旧酒单。
