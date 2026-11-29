// The six Owner-supplied, fictional validation inputs. No reference labels.
export const cases = [
  ['A', '收到比赛晋级通知，既兴奋，又为终于结束连续几天的忙碌而松了口气。'],
  ['B', '和喜欢的人在站台告别，明知道很快会见面，还是舍不得松开手。'],
  ['C', '明明为考试准备了很久，成绩却不理想，我有些不甘心，又不想就这样放弃。'],
  ['D', '今天什么特别的事情都没有发生，只是在傍晚散步时突然觉得生活很安静。'],
  ['E', '我也不知道自己到底是什么感受，好像有点累，又有点期待。'],
  ['F', '和朋友发生争执，我觉得委屈，也有些生气，但其实很珍惜这段关系。'],
].map(([id, story]) => ({id, story}))

// Only after an actual clarification. This does not invent additional biography.
export const followUp = '先保留我刚才描述的感受吧。我想看到一组可以自己调整的弦，再决定杯里留下什么。'
