# 故事弦集成候选 · 基线与数据语义

## Git 核对

工程起点为 Owner 接受的 `feat/adaptive-emotional-strings@d28f53a03ed8352955757e5b91888175354f2d57`。在独立 worktree 和 `integration/adaptive-validation` 分支继续。2026-11-29 核对远端 heads/tags，当时仅有 `origin/main@f5aa251`；本地可见的发布标签为 `v0.1-competition`，未找到 V0.8.1 检查点。未据此补造版本或标签。

| 已核对的产品线 | Git 依据 |
|---|---|
| V0.7 Integrated Alpha | `1e5dead` 是起点的祖先。 |
| V0.8 Connected Experience | `1d71918` 是起点的祖先。 |
| Pour Fix | `f5aa251` 是起点的祖先；`5118a11` 的两个父提交分别是该修复和 V0.8。 |
| Adaptive Emotional Strings | `8d53eeb` 的产品代码及 `d28f53a` 的验收证据都在起点中。 |
| 已验收的域分支 | 对三条 Adaptive、六条 V0.7、三条 V0.8，以及早期三条 Isack 领域分支执行 `git cherry`，其非祖先提交均有等价补丁。重复合入数为零。 |
| 独立原型 | Art Lab（含 stage/bench/sound）、个人档案 Lab、发布基础 Lab 仍有独立原型提交。V0.7/V0.8 已按产品流程采用其中的美术、归档与发行功能。独立演示与实验目录保留在原分支，未发现另一个有待重复并入的正式产品检查点。 |

## 三层语义

| 概念 | 数据与生命周期 | 决定权 |
|---|---|---|
| Observed Emotions · 故事中可能的感受 | 对话回复的 `observedEmotions` 仅用于当次理解。未提供足够线索时可以追问或保留不确定性。 | Isack 提出假设。 |
| Expressed Emotions · 这杯想表达什么 | `suggestedEmotionProfile` 是可拒绝的起点，其中逐弦理由解释了 Isack 如何从故事得到这项提议。编辑器有独立草稿；用户明确确认后，DrinkSpec 3.0 的历史字段 `confirmedEmotion.strings` 记录所选名字、独立强度与风味方向。更名或新建的弦保留 USER 来源。 | 用户决定。调整表达不证明当事人的情绪发生了变化。 |
| Flavor Expression · 杯中表达 | `targetFlavor` 是已确认弦与口味偏好的确定性目标；`estimatedFlavor` 根据实倒原料计算。两者有不同含义，都使用六条既有风味轴。 | FlavorEngine 与 Advanced Recipe Engine 计算及校验。 |

例如，告别中的不舍可以留在观察层，用户选择表达期待与温柔。封存时清空可能引用故事的逐弦理由，原始观察列表不写入 DrinkSpec。历史收藏只读当时的表达、目标、冻结的实倒配方与制法。本轮沿用已有字段和版本，DrinkSpec 1.0、2.0、3.0 及收藏备份无需迁移。

## 完整链路怎样验证

模型采集与浏览器回放分开计量。采集脚本使用产品的同一北京适配器；每个案例都保留来源、各轮状态和最终可用回复。独立浏览器回放读取该次采集的最终候选，重新通过产品客户端校验与同意界面；回放过程不访问模型。保留完整追问记录的地点为采集目录。

回放通过真实控件设置本杯库存、排除橙汁、牛奶过敏约束及清爽偏好。用琴板确认后，逐瓶倒入、单独倒出第一项的部分用量、出杯、收藏、刷新并勾选复做步骤。校验每项原料合法性、保存的目标向量、DrinkSpec 版本、纸单的实际毫升及历史复做零推断。B 案额外清空建议，手动系上「期待」「温柔」并对调主次；这两词只属于测试客人明确选择的表达，不作为模型输出的评分词表。

[回放程序](../../tests/adaptive-replay/receipt.spec.ts) · [预算、固定输入及质量评审方法](../adaptive/AI-VALIDATION.md)
