import mongoose from 'mongoose'
import { Conversation, Message, User } from '../models/index.js'
import { httpError } from '../utils/httpError.js'
import { ensureOnce, requireRecord, sameId } from '../utils/records.js'
import { escapeRegex, textField } from '../utils/input.js'
import { serialize } from '../utils/serialize.js'
import { findUser, publicUser } from './userService.js'
import { notify } from './notificationService.js'
import { emitTo, isOnline } from './realtime.js'

const latest = { createdAt: -1, _id: -1 }
const missing = () => httpError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.')
const objectId = (id) => typeof id === 'string' && mongoose.isObjectIdOrHexString(id)

function messageView(row) {
  if (!row) return null
  return {
    id: String(row._id), conversationId: String(row.conversationId), senderId: String(row.senderId),
    clientId: row.clientId, body: row.body, createdAt: row.createdAt, readAt: row.readAt,
  }
}

export function findConversation(id, userId) {
  if (!objectId(id)) throw missing()
  return requireRecord(Conversation.findOne({ _id: id, participants: userId }).lean(), 'CONVERSATION_NOT_FOUND', 'Conversation not found.')
}

async function card(row, userId) {
  const populated = await Conversation.populate(row, { path: 'participants', select: 'username displayName avatar legacyId createdAt' })
  const other = populated.participants.find((user) => !sameId(user._id, userId))
  const [last, unread] = await Promise.all([
    Message.findOne({ conversationId: row._id }).sort(latest).lean(),
    Message.countDocuments({ conversationId: row._id, recipientId: userId, readAt: null }),
  ])
  return conversationView(row, userId, other, last, unread)
}

function conversationView(row, userId, other, last, unread) {
  return {
    id: String(row._id), selfId: String(userId), other: publicUser(other), online: isOnline(other._id),
    lastMessage: messageView(last), unread, activityAt: row.activityAt,
  }
}

export async function openConversation(userId, target) {
  const other = await findUser(textField(target, 'User', 1, 128))
  if (sameId(other._id, userId)) throw httpError(400, 'INVALID_RECIPIENT', 'Choose another user.')
  const participants = [userId, other._id]
  const pair = participants.map(String).sort().join(':')
  const result = await ensureOnce(Conversation, { pair }, { participants, activityAt: new Date() })
  const row = await Conversation.findOne({ pair }).lean()
  if (result.upsertedCount) emitTo(other._id, 'conversations:changed')
  return card(row, userId)
}

export async function conversationList(userId, { limit, skip }, query = '') {
  const term = textField(query, 'Conversation search', 0, 80).replace(/^@/, '')
  const filter = { participants: userId }
  if (term) {
    const prefix = new RegExp('^' + escapeRegex(term), 'i')
    const people = await User.find({ _id: { $ne: userId }, $or: [{ username: prefix }, { displayName: prefix }] }).select('_id').lean()
    filter.$and = [{ participants: { $in: people.map((person) => person._id) } }]
  }
  const [rows, unread] = await Promise.all([
    Conversation.aggregate([
      { $match: filter }, { $sort: { activityAt: -1, _id: -1 } }, { $skip: skip }, { $limit: limit + 1 },
      { $lookup: { from: 'messages', localField: '_id', foreignField: 'conversationId', as: 'recent',
        pipeline: [{ $sort: latest }, { $limit: 1 }] } },
      { $lookup: { from: 'messages', localField: '_id', foreignField: 'conversationId', as: 'counts',
        pipeline: [{ $match: { recipientId: userId, readAt: null } }, { $count: 'count' }] } },
    ]),
    unreadMessages(userId),
  ])
  const page = rows.slice(0, limit)
  await Conversation.populate(page, { path: 'participants', select: 'username displayName avatar legacyId createdAt' })
  const data = page.map((row) => conversationView(row, userId,
    row.participants.find((person) => !sameId(person._id, userId)), row.recent[0], row.counts[0]?.count || 0))
  return { data, unread, hasMore: rows.length > limit }
}

export function unreadMessages(userId) {
  return Message.countDocuments({ recipientId: userId, readAt: null })
}

export async function getConversation(id, userId) {
  return card(await findConversation(id, userId), userId)
}

function atOrBefore(row) {
  return { $or: [{ createdAt: { $lt: row.createdAt } }, { createdAt: row.createdAt, _id: { $lte: row._id } }] }
}

export async function history(id, userId, limit, before) {
  const row = await findConversation(id, userId)
  const filter = { conversationId: row._id }
  if (before) {
    if (!objectId(before)) throw httpError(400, 'INVALID_CURSOR', 'Invalid message cursor.')
    const cursor = await requireRecord(Message.findOne({ ...filter, _id: before }), 'MESSAGE_NOT_FOUND', 'Message not found.')
    Object.assign(filter, { $or: [{ createdAt: { $lt: cursor.createdAt } }, { createdAt: cursor.createdAt, _id: { $lt: cursor._id } }] })
  }
  const batch = await Message.find(filter).sort(latest).limit(limit + 1).lean()
  const rows = batch.slice(0, limit)
  return { data: rows.map(messageView).reverse(), nextCursor: batch.length > limit ? String(rows.at(-1)._id) : null }
}

export async function sendMessage(userId, token) {
  const id = token?.conversationId
  const body = textField(token?.body, 'Message', 1, 2000)
  const clientId = textField(token?.clientId, 'Message identifier', 8, 64)
  if (!/^[\w-]+$/.test(clientId)) throw httpError(400, 'VALIDATION_ERROR', 'Invalid message identifier.')
  const row = await findConversation(id, userId)
  return serialize('chat:' + id, async () => {
    const recipientId = row.participants.find((participant) => !sameId(participant, userId))
    const match = { conversationId: row._id, senderId: userId, clientId }
    const result = await ensureOnce(Message, match, { recipientId, body })
    const message = await Message.findOne(match).lean()
    if (body !== message.body) throw httpError(409, 'DUPLICATE_MESSAGE_ID', 'That message identifier has already been used.')
    await Conversation.updateOne({ _id: row._id }, { $max: { activityAt: message.createdAt } })
    const sender = await findUser(String(userId))
    const saved = messageView(message)
    if (result.upsertedCount) row.participants.forEach((participant) => emitTo(participant, 'message:new', saved))
    await notify({ userId: recipientId, actorId: userId, conversationId: row._id,
      key: 'message:' + message._id, type: 'message', title: '@' + sender.username + ' sent you a message' })
    return saved
  })
}

export async function markRead(id, userId, through) {
  const row = await findConversation(id, userId)
  if (!objectId(through)) throw httpError(400, 'INVALID_CURSOR', 'Choose a message to mark as read.')
  const cursor = await requireRecord(Message.findOne({ _id: through, conversationId: row._id }).lean(),
    'MESSAGE_NOT_FOUND', 'Message not found.')
  const readAt = new Date()
  const result = await Message.updateMany({ conversationId: row._id, recipientId: userId, readAt: null, ...atOrBefore(cursor) }, { readAt })
  if (result.modifiedCount) {
    const event = { conversationId: id, userId: String(userId), through, createdAt: cursor.createdAt, readAt }
    row.participants.forEach((participant) => emitTo(participant, 'message:read', event))
  }
}

export async function publishPresence(userId, expected) {
  const rows = await Conversation.find({ participants: userId }).select('participants').lean()
  if (isOnline(userId) !== expected) return
  const others = new Set(rows.flatMap((row) => row.participants.map(String)))
  others.delete(String(userId))
  const user = await findUser(String(userId))
  if (isOnline(userId) !== expected) return
  others.forEach((id) => emitTo(id, 'presence:changed', { username: user.username, online: expected }))
}

export async function publishTyping(userId, socketId, input) {
  if (typeof input?.typing !== 'boolean') throw httpError(400, 'VALIDATION_ERROR', 'Invalid typing status.')
  const row = await findConversation(input.conversationId, userId)
  const other = row.participants.find((id) => !sameId(id, userId))
  emitTo(other, 'message:typing', { conversationId: String(row._id), device: socketId, typing: input.typing })
}
