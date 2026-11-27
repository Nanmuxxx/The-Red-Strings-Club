# BartenderResponse 1.0

服务与浏览器共用 `app/src/services/ai/protocol.ts` 的运行时解析器。在线建议传输类型名为 `BartenderReply`。Phase 1 的 `AIProvider.respond(StoryContext)` 和旧 `BartenderResponse` 继续服务于同步本地建议。协议版本、候选来源和运行模式分别表达不同信息，单凭一个符合协议的对象无法证明有真实模型参与。

## 请求

| 字段 | 约束 |
|---|---|
| schemaVersion | 字符串 1.0 |
| requestId | 8 至 80 个 ASCII 字母、数字、下划线或连字符。每个独立请求有自己的标识。 |
| consent | 必须为布尔 true。来源为客户端明确的本次对话上传选择。 |
| language | zh 或 en |
| turns | 1、3、5 或 7 项；以 user 开始并结束，与 isack 交替。每项只有 role 和 text。user 最长 180，isack 最长 720，可容纳已呈现对白与追问。 |

所有长度以 UTF-16 代码单元计。字符串在校验长度后去除首尾空白。除正常换行、回车及制表符外拒绝 ASCII 控制字符。所有对象拒绝未知键；解析失败只产生固定错误消息。只向模型传递理解当前回合必要的数据，网络重试保留同一轮的真实历史。

## 响应

| 字段 | 语义与限制 |
|---|---|
| schemaVersion | 字符串 1.0 |
| dialogue | 一段可显示的角色对白，1 至 420 |
| conversationState | clarify、suggest 或 safety |
| storySummary | 最长 240 的意图摘要，可空，仅用于会话 |
| observedEmotions | 最多 6 个日常描述词，每项 1 至 48，指客人所述的当下体验 |
| suggestedEmotionProfile | 仅 suggest 可有，结构见下 |
| suggestionReason | suggest 时必填，最长 220，关联客人想表达的意图；其他状态为空字符串 |
| clarificationQuestion | clarify 时必填，最长 160；其他状态为 null |
| readyForTuning | 当且仅当 suggest 为 true。表示候选可供预览。 |
| optionalChoices | clarify 可给 0 至 3 个可选回答，各 1 至 60；其余状态为空数组 |

clarify 的对白与追问分别传输，客户端阅读时可衔接二者。一个故事最多三次追问，第四次用户输入结束后，代理应只接收 suggest 或 safety。safety 的摘要和观察为空，不携带候选、选项或拨弦动作。明确危机的本地文本识别只覆盖部分表达；模型也可独立选择 safety。本地识别并非临床筛查。

### 有效候选示例（合成契约样本）

```json
{
  "schemaVersion": "1.0",
  "dialogue": "那就先给那条还没走过的街留个位置。",
  "conversationState": "suggest",
  "storySummary": "想记住收到通知后对新生活的期待。",
  "observedEmotions": ["开心", "期待"],
  "suggestedEmotionProfile": {
    "source": "suggested",
    "lead": "fresh",
    "levels": [0, 0, 0, 4, 0, 8]
  },
  "suggestionReason": "你把新学校的街景放在了好消息前面。",
  "clarificationQuestion": null,
  "readyForTuning": true,
  "optionalChoices": []
}
```

levels 的顺序固定为 spark（勇气）、rain（释然）、warm（亲近）、bright（喜悦）、quiet（眷恋）、fresh（好奇）。每项为 0 至 10 的整数，至少一项为正；lead 必须指向最大项，并列时选择其中之一。解析器直接复用引擎的 validLevels 和 chordInfo 检查这个约束。引擎按强度分配占比、用最大余数补足 100%，并在相同时优先用户指定的主弦。模型只输出原始旋钮读数。

## 从对白到酒单

客户端只显示通过解析的纯文本和候选预览。每次请求取消、离开或清空对话都使旧结果失效。只有用户接受或调整候选才可初始化调弦面板，之后由用户确认参数进入引擎。DrinkSpec 1.0 继续从实际拨弦、饮品类别、倒入量与出杯阶段生成；模型协议不包含配方、程序命令或收藏操作。故事摘要、原始对白和模型报文均无需持久化。
