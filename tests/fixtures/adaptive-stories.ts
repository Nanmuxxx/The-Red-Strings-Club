// Authored fiction and authored responses for contract / UI tests only.
// Production providers do not import this module or choose from these labels.
import type { AdaptiveReply } from '../../app/src/services/ai/protocol'
import type { FlavorDirection } from '../../app/src/domain/adaptive'

type Note = [string, string, number, string, FlavorDirection[]]
function fixture(id: string, story: string, dialogue: string, notes: Note[]) {
  const reply: AdaptiveReply = {
    schemaVersion: '2.0', conversationState: 'suggest', dialogue,
    storySummary: dialogue, observedEmotions: notes.map(note => note[0]),
    suggestedEmotionProfile: { schemaVersion: 'adaptive-1', strings: notes.map(([labelZh, labelEn, suggestedIntensity, rationale, flavorIntent], i) =>
      ({id: 'note-' + (i + 1), labelZh, labelEn, suggestedIntensity, rationale, flavorIntent, source: 'AI', confirmedIntensity: null})) },
    suggestionReason: dialogue, clarificationQuestion: null, readyForTuning: true, optionalChoices: [],
  }
  return {id, story, reply}
}

export const adaptiveStories = [
  fixture('A', '晋级短信亮起来。大家跳起来时，我先坐回了台阶上，膝盖还在抖。', '台阶留住了你先坐下的那一拍。', [
    ['后知后觉的高兴', 'Slow-dawning joy', 8, '大家跳起来时，你先坐了一会儿。', ['sweet', 'fresh']],
    ['松劲', 'Unwinding', 7, '那条晋级短信给等候画了句号。', ['round']],
    ['余悸', 'Aftershock', 4, '你说膝盖还在抖。', ['spiced']],
  ]),
  fixture('B', '她上车前把钥匙塞回我掌心，说下次见。门已经关了，我还想递回去。', '钥匙在你这边，下一次见面还悬着。', [
    ['舍不得放手', 'Reluctance to let go', 9, '车门关了，你还想着递回钥匙。', ['round', 'bitter']],
    ['熟悉的亲昵', 'Familiar tenderness', 7, '她把钥匙直接交回你掌心。', ['sweet', 'round']],
    ['盼再见', 'Anticipation of reunion', 5, '你记住了她那句下次见。', ['fresh']],
  ]),
  fixture('C', '试卷差一分没过，我把橡皮上的错题编号描了一遍。', '差的一分还在橡皮边上。', [
    ['差一点的不甘', 'Near-miss frustration', 9, '你记得差的正是一分。', ['tart', 'bitter']],
    ['挫败', 'Defeat', 7, '卷面上的结果落了下来。', ['bitter']],
    ['想重来', 'Urge to retry', 5, '描一遍编号像是在找下次的起点。', ['spiced', 'fresh']],
  ]),
  fixture('D', '争执后我删掉和朋友的三条语音，又打了一句“到家了吗”。', '你留下的最后一句，还在关心对方。', [
    ['憋火', 'Bottled anger', 8, '你删掉了争执后的三条语音。', ['spiced', 'tart']],
    ['别扭的关心', 'Awkward concern', 6, '你又问了一句到家了吗。', ['round', 'tart']],
    ['迟疑', 'Hesitation', 4, '删掉又打字，留下了一段犹豫。', ['balanced']],
  ]),
  fixture('E', '深夜我一个人慢慢绕河走，数着路灯，错过回家的桥也没折返。', '今晚多走一座桥也可以。', [
    ['漫无目的', 'Aimlessness', 6, '错过了桥，你没有折返。', ['balanced']],
    ['独处的舒展', 'Ease in solitude', 5, '河边只有你自己的步子。', ['fresh', 'round']],
    ['专注', 'Absorption', 3, '你一路数着路灯。', ['fresh']],
  ]),
  fixture('F', '旧书店打电话说找到了我找了三年的那本诗集，我连问两次是不是同一本。', '等了三年，你还想再核对一次书名。', [
    ['难以置信', 'Disbelief', 8, '你接连问了两次。', ['tart', 'fresh']],
    ['雀跃', 'Delight', 7, '意外的来电带来了等了三年的书。', ['sweet', 'spiced']],
    ['珍惜', 'Cherishing', 5, '你把那本诗集记了很久。', ['round']],
  ]),
  fixture('G', '我说不出感觉。进门后只是一直听杯子碰在一起，想给这种说不清留个位置。', '这根弦可以先没有确切的答案。', [
    ['说不清的停顿', 'An unnamed pause', 4, '你说想给说不清的感觉留一个位置。', ['balanced']],
  ]),
]
