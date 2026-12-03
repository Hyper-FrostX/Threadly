import { Notification, User } from '../models/index.js'
import { emitTo } from './realtime.js'
import { ensureOnce, identifier, publicId, requireRecord, sameId } from '../utils/records.js'
import { pageInfo } from '../utils/pagination.js'

export function notificationChanged(userId) {
  emitTo(userId, 'notifications:changed')
}

export async function notify({ userId, key, ...fields }) {
  if (sameId(userId, fields.actorId)) return
  const result = await ensureOnce(Notification, { userId, key }, fields)
  if (result.upsertedCount) notificationChanged(userId)
}

export async function removeNotifications(filter) {
  const users = await Notification.distinct('userId', filter)
  if (!users.length) return
  await Notification.deleteMany(filter)
  users.forEach(notificationChanged)
}

function present(row) {
  return {
    id: publicId(row), type: row.type, title: row.title, body: row.body,
    createdAt: row.createdAt, read: row.read, actor: row.actorId?.username,
    postId: row.postId ? publicId(row.postId) : null,
    commentId: row.commentId ? publicId(row.commentId) : null,
    conversationId: row.conversationId ? String(row.conversationId) : null,
    targetUrl: row.targetUrl,
  }
}

export async function listNotifications(userId, page) {
  const [rows, total, unread] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1, _id: -1 }).skip(page.skip).limit(page.limit)
      .populate('actorId', 'username').populate('postId', 'legacyId').populate('commentId', 'legacyId').lean(),
    Notification.countDocuments({ userId }), unreadNotifications(userId),
  ])
  return { data: rows.map(present), meta: { ...pageInfo(page, total), unread } }
}

export function unreadNotifications(userId) {
  return Notification.countDocuments({ userId, read: false })
}

export async function markRead(userId, id, read) {
  const row = await requireRecord(Notification.findOneAndUpdate({ userId, ...identifier(id) }, { read }, { returnDocument: 'after' }).lean(),
    'NOTIFICATION_NOT_FOUND', 'Notification not found.')
  notificationChanged(userId)
  return { id: publicId(row), read: row.read }
}

export async function markAll(userId) {
  await Notification.updateMany({ userId, read: false }, { read: true })
  notificationChanged(userId)
}

export async function syncContentNotifications({ author, postId, commentId, names, target, excerpt }) {
  const key = commentId ? 'comment:' + commentId : 'post:' + postId
  const mentioned = await User.find({ username: { $in: names }, _id: { $ne: author._id } }).select('_id').lean()
  await removeNotifications({ key, type: 'mention', userId: { $nin: mentioned.map((user) => user._id) } })
  const common = { actorId: author._id, postId, ...(commentId ? { commentId } : {}), key, body: excerpt.slice(0, 250) }
  const changed = { key, body: { $ne: common.body } }
  const recipients = await Notification.distinct('userId', changed)
  if (recipients.length) {
    await Notification.updateMany(changed, { body: common.body })
    recipients.forEach(notificationChanged)
  }
  if (target) await notify({ ...common, ...target, title: '@' + author.username + (target.type === 'reply' ? ' replied to your comment' : ' commented on your post') })
  await Promise.all(mentioned.map(({ _id }) => notify({ ...common, userId: _id, type: 'mention', title: '@' + author.username + ' mentioned you' })))
}
