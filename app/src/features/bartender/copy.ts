import { voices } from '../../domain/catalog'
import type { EmotionString } from '../../domain/model'

export type Language = 'zh' | 'en'
const englishStrings: Record<EmotionString, string> = {
  spark: 'Courage', rain: 'Relief', warm: 'Closeness',
  bright: 'Joy', quiet: 'Attachment', fresh: 'Curiosity',
}
export function stringName(key: EmotionString, language: Language) {
  return language === 'en' ? englishStrings[key] : voices[key].label
}

export const copy = {
  zh: {
    hello: '坐吧。今天，哪一刻还留在你心里？',
    stringsMode: '选择琴弦模式', adaptive: '故事弦', classic: '经典六弦',
    observed: '故事里可能有', adaptivePreview: 'Isack 提议的弦 · 起始强度',
    chooseExpression: '选出这杯想表达的弦　›', quickLocal: '本地快速起音',
    manualLocal: '本地 · 手动定弦', localStrings: '留在本地，自己定弦',
    story: '今晚的故事', answer: '你的回答', placeholder: '写下今天的一段经历……',
    replyPlaceholder: '你想给这一杯留住什么？', submit: '递给酒保　›', respond: '回答 Isack　›',
    manual: '直接拨弦', decline: '我自己来拨', clear: '清除对话', retry: '重新连线',
    useLocal: '采用本地起音', cancel: '取消等待', accept: '用这组弦开始　›',
    mode: {local: '本地酒保', online: '在线 AI 酒保', fallback: '断线 · 本地接待'},
    available: '可连线', pendingMode: '等待千问回应', waiting: 'Isack 正在读你的故事。', stillWaiting: '还在等回音。你可以继续等，也可以先自己拨弦。',
    consentLine: '要把这段话递到吧台另一头吗？',
    disclosure: '同意后，酒馆会把这段故事和接下来的问答发送给阿里云千问，供 Isack 回应并为这杯酒题名。需要补题时只发送建议弦与预览酒方。杯名和题签可随酒单收藏，原文由你决定是否附上。清除对话或重新开始后，需要再次同意。',
    consent: '同意发送', declineCloud: '留在本地', preview: '六弦试音 · Isack 的提议',
    inputError: '写一句话，或直接拨弦。', failure: '暂时连不上酒保。你的话还在，可以重新连线。',
    busy: '吧台的请求较多。请稍等片刻，再试一次。',
    timeout: '等千问回复超时了。你的话还在，可以再试一次。',
    invalidReply: '千问的回复没能整理成可用的弦。可以用刚才的话再试一次。',
    unavailable: '千问服务暂时不可用。可以稍后重试，或先自己拨弦。',
    waitingRetry: '等待重试',
    stopped: '把话先搁在这里。等你想说的时候，我还在。', reveal: '点击显示完整对白',
    examples: ['比赛散场', '站台道别', '收到好消息'], examplesLabel: '或者从这里说起',
    candidateTitle: '听听这六根弦。哪一根要再响一点？', manualTitle: '第一声，由你来拨。', localTitle: '如果这个瞬间有味道，你想留下什么？',
  },
  en: {
    hello: 'Take a seat. What part of today followed you in?',
    stringsMode: 'Choose string mode', adaptive: 'Story strings', classic: 'Classic six',
    observed: 'Isack may have heard ', adaptivePreview: 'Suggested strings · starting strengths',
    chooseExpression: 'Choose what this glass expresses　›', quickLocal: 'Quick local tuning',
    manualLocal: 'Local · tune by hand', localStrings: 'Name my strings offline',
    story: 'Tonight’s story', answer: 'Your answer', placeholder: 'Tell me about a moment from today…',
    replyPlaceholder: 'What would you like to keep?', submit: 'Tell Isack　›', respond: 'Answer Isack　›',
    manual: 'Tune by hand', decline: 'Choose my own strings', clear: 'Clear conversation', retry: 'Try again',
    useLocal: 'Use local tuning', cancel: 'Stop waiting', accept: 'Try these strings　›',
    mode: {local: 'Local rules', online: 'Online AI', fallback: 'Offline fallback'},
    available: 'AI available', pendingMode: 'Waiting for Qwen', waiting: 'Isack is reading your story.', stillWaiting: 'Still waiting for a reply. You can wait here or tune the strings yourself.',
    consentLine: 'Shall I pass your words to the other end of the bar?',
    disclosure: 'With your permission, your story and the questions and answers in this conversation will go through the bar’s server to Alibaba Cloud Qwen to suggest strings and a drink name. If a title is missing, only the suggested tuning and draft recipe are sent for naming. A saved drink can keep its title and dedication. You choose whether to save the original story. Clearing this conversation or starting again resets permission.',
    consent: 'Agree and send', declineCloud: 'Stay local', preview: 'Six strings · Isack’s suggestion',
    inputError: 'Write a line, or tune by hand.', failure: 'The bar is out of reach. Your words are here for another try.',
    busy: 'The bar is busy. Give it a moment, then try again.',
    timeout: 'Qwen took too long to answer. You can try again with the same words.',
    invalidReply: 'Qwen’s reply could not be read. You can try again with the same words.',
    unavailable: 'Qwen is temporarily unavailable. Try later or tune by hand.',
    waitingRetry: 'Ready to retry',
    stopped: 'We can leave it here for a while. Take your time.', reveal: 'Show the whole line',
    examples: ['After the match', 'At the platform', 'An acceptance letter'], examplesLabel: 'Or start here',
    candidateTitle: 'Try these six strings. Which one needs a little more room?', manualTitle: 'The first note is yours.', localTitle: 'Which part would you like this glass to hold?',
  },
} as const
