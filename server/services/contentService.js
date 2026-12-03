import { User } from '../models/index.js'

const tagPattern = /(?<![\p{L}\p{N}_#])#([\p{L}\p{N}_]{1,48})(?![\p{L}\p{N}_])/gu
const mentionPattern = /(?<![\w@])@([a-z0-9_]{3,32})(?!\w)/gi

export function hashtags(text) {
  return [...new Set([...text.matchAll(tagPattern)].map((match) => match[1].normalize('NFC').toLowerCase()))]
}

export function mentions(text) {
  return [...new Set([...text.matchAll(mentionPattern)].map((match) => match[1].toLowerCase()))]
}

export async function validMentions(rows, getText) {
  const grouped = rows.map((row) => mentions(getText(row)))
  const names = [...new Set(grouped.flat())]
  const users = names.length ? await User.find({ username: { $in: names } }).select('username').lean() : []
  const valid = new Set(users.map((user) => user.username))
  return grouped.map((group) => group.filter((name) => valid.has(name)))
}
