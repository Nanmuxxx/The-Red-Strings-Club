import { byId, node } from '../../app/dom'

/** Writing prompts for the guest. Nothing here is inferred from, or sent with, the story. */
const angles = [
  {label:'结果与期待', question:'事情和你盼的不一样时，留下了什么？', words:['痛惜','如释重负','意外之喜']},
  {label:'回头看自己', question:'回头看那时的自己，你想对自己说什么？', words:['自责','自豪','心疼自己']},
  {label:'我和别人', question:'在意那个人时，有没有两种滋味一起来？', words:['羡慕','嫉妒','替人高兴','委屈']},
  {label:'之后的我', question:'等最初那阵过去，还有什么没散？', words:['不甘','坚持','释然','期待']},
]

export function createStringExploration(useWord: (word: string) => void) {
  const paper = byId('explorePrompts')
  const directions = byId('exploreAngles')
  const question = byId('exploreQuestion')
  const choices = byId('exploreWords')
  for (const angle of angles) {
    const tab = node('button', angle.label, 'word')
    tab.type = 'button'
    tab.onclick = () => {
      for (const button of directions.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button === tab))
      }
      question.textContent = angle.question
      choices.replaceChildren(...angle.words.map(word => {
        const option = node('button', word, 'word')
        option.type = 'button'
        option.onclick = () => useWord(word)
        return option
      }))
    }
    directions.append(tab)
  }
  return (open: boolean) => {
    paper.open = open
    for (const button of directions.querySelectorAll('button')) button.setAttribute('aria-pressed','false')
    question.textContent = ''
    choices.replaceChildren()
    if (open) directions.querySelector('button')?.focus()
  }
}
