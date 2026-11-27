# DrinkSpec 2.0 与 1.0

## V0.4 正式接口

`AnyDrinkSpec` 是按 `schemaVersion` 区分的联合类型。`readDrinkSpec(unknown)` 是收藏边界的类型守卫；通过校验后直接显示原记录。正式实现见 [spec.ts](../../app/src/domain/mixology/spec.ts)，供外部实验室取用的只读投影见[接入契约](PHASE3_INTEGRATION.md)。

| 2.0 快照字段 | 约定 |
| --- | --- |
| `engineVersion / matrixVersion / ingredientDatabaseVersion / recipeLibraryVersion / recipeVersion` | 分别标记算法、情绪矩阵、原料库、模板库以及选中的基础配方版本。首发分别为 2.0.0、house-strings/1.0、2026.11.1、2026.11.1、1。 |
| `baseRecipeId / category / confirmedEmotion` | Advanced 稳定配方 ID 独立于六弦 ID。已确认的六档与主弦写入 `confirmedEmotion`。成年的会话记录只描述当次决定。 |
| `targetFlavor / estimatedFlavor / tastePreferences / ingredientConstraints` | 目标与实倒各有六维 [0,1] 向量。偏好范围 [−1,1]。未指定原料或工具集合表示开放，空数组明确表示没有。 |
| `recommendedRecipe / ingredients / totalVolumeMl` | 前者记录推荐槽位、具体原料 ID 与 mL。后者是实际结果，另含槽位 ID、显示名、amount 与 mL 单位。总量只对实倒求和。 |
| `steps / equipment / validation / allergenNotes / provenance` | 最终步骤对应实倒原料，单独记录工具、校验结论、实际品牌标签提示和可查的来源 ID。未通过校验的练习杯仅在本次游戏中显示。 |
| `explanation / alternatives / name / narrative` | explanation 解释推荐杯为何入选。alternatives 记录实倒相对推荐的原料或用量变化。题名服务只可产生名字、风味描述、题记及出杯对白，仍使用原来的实倒和步骤。 |
| `id / stage / storySummary` | final 表示已确认。id 由类别、配方身份、弦值、偏好、条件、两份量表等产生，供一致性判断。原始故事仅在另外许可时写入存档外层。相同酒方可有不同的收藏 UUID。 |

`recommend` 和 `assess` 产生会话内候选及实倒状态。用户出杯时 `buildAdvancedSpec` 对照本次预览，重验两份量表，再生成完整 2.0。收藏、酒单和 PNG 读取同一快照。保存时核对目录版本、实倒步骤、实倒估计与来源类别，出现不能读取的版本时保全原行，向用户提示。未来若变更制作文本、向量模型或原料定义，需要增加对应版本的只读解析器并保留本版实现。

## 兼容读法

原初赛裸行调用历史算法作内存适配，优先采用当时保存的实际毫升。完整 1.0 快照沿用原有校验器并直接回放，包括历史标签和步骤，打开时不会写回。2.0 在同一按 UUID 分键的收藏空间中按版本分派。未知版本和损坏行保留原始字节。浏览器回归同时检查旧名字、实量、步骤、导出画布文字及未知行在查看后的原始值。

## DrinkSpec 1.0 · 工程版历史协议

状态 **VERIFIED**。接口在 `app/src/domain/model.ts`，计算、读取校验与测试在 `app/src/engines/`。引擎不读取 DOM、时钟、网络或浏览器存储。

## 一杯酒的生命周期

1. `AIProvider.respond(StoryContext)` 返回 `BartenderResponse`。本版使用 `offline-rules-v1`，按中文关键词选择问题和 7/3 拨弦初值。输出标识为 `kind: local-rules` 和 `source: suggested`。用户可重新分配六根弦。
2. `chordInfo` 计算六根弦的展示百分比和主弦。六项为 0–10 整数，顺序固定为勇气、释然、亲近、喜悦、眷恋、好奇。并列时优先指定的主弦，显示百分比按最大余数法合计 100。全静音无法生成酒方。
3. `buildDrinkSpec(entry, 'recommended')` 以当前六弦为本次调酒目标，忽略用量覆盖。主弦决定基础酒方和基底，其余弦按占比乘以各自剂量求和。第一伴弦决定引入的原料。替换量不得超过较大配料的 64%（取整），相同原料在加量前合并。若两项一样多，沿用初赛规则取第二项为替换来源。
4. 调酒台在 `MixingSession` 中持有同序的推荐配料和实际毫升。用 `'actual'` 可生成过程快照，零毫升表示仍未倒入。`'final'` 要求每项至少 1 mL。两者均显式接收完整的实际量。选用建议量时，调用方显式复制建议数量。构造后改动输入数组不会改变快照。
5. 酒单页、PNG 和收藏消费最终快照。持久化边界使用 `validateDrinkSpec` 从未知输入校验协议版本、类别、稳定原料 ID、计量单位与范围、容量总和、工序与快照 ID 的一致性。收藏条目的标识与配方标识独立。

## 字段

| 字段 | 语义 |
| --- | --- |
| schemaVersion / stage | `1.0`，及 `recommended / actual / final` 三种工序 |
| id / baseRecipeId / name | 基于主弦、类别、工序、六弦档位、原料 ID 与实际数量的稳定配方 ID、配方键、酒单名 |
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

## 算法回归

运行 `node scripts/verify-engine-parity.mjs`。脚本先校验提交文件 SHA-256，再在隔离的 Node VM 中加载原始计算函数，使用固定种子 129 生成 8,192 组六弦、两个饮品版本以及随机合法倒入量。实测 16,384 例的主弦、占比、原料、步骤、换料叙事和最终倒入量全部一致。

## 版本边界

初赛旧条目无六弦时，可按原主弦单弦重建；无实际毫升的条目由迁移方显式取当时的建议量。`1.0` 的原料顺序与六弦算法属于持久化协议，改动时须递增版本并保留旧版读法。写入时验证每瓶的 150% 建议量上限。读回历史快照时按 1.0 的固定单位、稳定原料 ID、单项 200 mL 与总量 300 mL 上限验证，保留当时保存的标签和做法，避免新版菜单改变已收藏酒方。该 ID 用于一致性校验，不提供防篡改签名。未知版本、越界用量和无效数组由调用方隔离，避免把损坏数据静默转成新的推荐配方。

Phase 2 对白协议继续供两种引擎共同使用。
