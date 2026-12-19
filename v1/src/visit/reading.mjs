import { topics } from './guide.mjs'
import { profileTopics } from './profile.mjs'

const answerIDs = new Set([...topics, ...profileTopics])
const repositories = new Set([
  'https://github.com/TheCruzControll/DungeonMasters',
  'https://github.com/TheCruzControll/boris-v2/tree/main',
  'https://github.com/TheCruzControll/performance-coach#performance-coach',
])

// Answers are plain text with an optional site or approved repository link.
// Never index project prose, captions, editorial notes or private drafts.
export function readAnswers(markdown) {
  const answers = {}
  for (const section of markdown.replaceAll('\r\n', '\n').split(/^## /m).slice(1)) {
    const [id, question, answer, source, ...extra] = section.trim().split(/\n\s*\n/)
    const link = source?.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (
      !answerIDs.has(id) ||
      answers[id] ||
      !question ||
      !answer ||
      extra.length ||
      answer.length > 360 ||
      (source && (!link || (!/^\/(?!\/)[a-z0-9/#-]*$/.test(link[2]) && !repositories.has(link[2]))))
    )
      throw Error('Check the chat answer for ' + id)
    answers[id] = { question, answer, label: link?.[1], href: link?.[2] }
  }
  for (const id of answerIDs) if (!answers[id]) throw Error('Missing chat answer for ' + id)
  return answers
}

export function answerFor(answers, topic, doc) {
  const key = Object.hasOwn(answers, topic) ? topic : 'unknown'
  const { answer, label, href } = answers[key]
  const text = doc.text?.['chat.' + key]?.trim() || answer
  return [text.replaceAll('{email}', () => doc.text?.email || 'hi@nikocruz.com'), label, href]
}

// A titled project the owner has explicitly added can answer a question by
// name. A generic word inside a case study cannot win a match.
export function publishedProject(input, doc) {
  const explicit = input
    .toLowerCase()
    .trim()
    .replace(/^(?:tell me about|what is|what’s|what's|show me|describe)\s+/, '')
    .replace(/[?.!]+$/, '')
  for (const rows of Object.values(doc.lists || {})) {
    for (const { title, description, link, hidden } of rows) {
      if (hidden || !title || !description) continue
      const name = title.trim().toLowerCase()
      if (name !== explicit) continue
      const first = description.trim().split(/(?<=[.!?])\s+/)[0]
      return [first.length > 180 ? first.slice(0, 177) + '…' : first, title, link || '/projects']
    }
  }
}
