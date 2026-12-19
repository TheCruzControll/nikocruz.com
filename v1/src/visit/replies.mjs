import markdown from '../../site/chat.md?raw'
import { readAnswers, answerFor } from './reading.mjs'

export const answers = readAnswers(markdown)
export const reply = (topic, doc) => answerFor(answers, topic, doc)
