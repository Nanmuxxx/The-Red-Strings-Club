// Imported only in dry mode. The deliberate failure/clarification exercise accounting.
// The response is intentionally generic and unusable as live semantic evidence.
export function dryUpstream() {
  let first = true
  return async (_url, init) => {
    const payload = JSON.parse(init.body)
    const content = payload.messages[1].content
    const input = JSON.parse(content.slice(content.indexOf('\n') + 1))
    const clarify = input.conversation[0].text.includes('我也不知道') && input.conversation.length === 1
    const reply = {
      schemaVersion: '2.0', dialogue: '这里是验收用模拟回复。',
      storySummary: '', observedEmotions: [], optionalChoices: [],
      conversationState: clarify ? 'clarify' : 'suggest', readyForTuning: !clarify,
      clarificationQuestion: clarify ? '想先留下哪一刻？' : null,
      suggestionReason: clarify ? '' : '模拟建议，仅用于测试传输。',
      suggestedEmotionProfile: clarify ? null : [{labelZh:'测试弦',labelEn:'Fixture string',
        suggestedIntensity:5,rationale:'手写测试数据。',flavorIntent:['balanced']}],
    }
    const response = Response.json({id:'fixture-only',model:'fixture-only',
      choices:[{finish_reason:'stop',message:{content:JSON.stringify(first ? {invalid:true} : reply)}}],
      usage:{prompt_tokens:12, completion_tokens:20}})
    first = false
    return response
  }
}
