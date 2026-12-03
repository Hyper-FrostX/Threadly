import { Comment, CommentVote, User } from '../models/index.js'
import { httpError } from '../utils/httpError.js'
import { pageInfo } from '../utils/pagination.js'
import { identifier, publicId, requireRecord, sameId } from '../utils/records.js'
import { textField } from '../utils/input.js'
import { mentions, validMentions } from './contentService.js'
import { removeNotifications, syncContentNotifications } from './notificationService.js'
import { findPost, withPost } from './postService.js'
import { publicUser } from './userService.js'

const findComment = (id) => requireRecord(Comment.findOne(identifier(id)), 'COMMENT_NOT_FOUND', 'Comment not found.')

async function present(rows, post, viewer) {
  await Comment.populate(rows, [{ path: 'authorId' }, { path: 'parentCommentId', select: 'legacyId' }])
  const [names, totals] = await Promise.all([
    validMentions(rows, (row) => row.body),
    CommentVote.aggregate([
      { $match: { commentId: { $in: rows.map((row) => row._id) } } },
      { $group: { _id: '$commentId', score: { $sum: '$value' },
        userVote: { $sum: { $cond: [{ $eq: ['$userId', viewer ?? null] }, '$value', 0] } } } },
    ]),
  ])
  const votes = new Map(totals.map((row) => [String(row._id), row]))
  return rows.map((row, index) => ({
    id: publicId(row), postId: publicId(post), author: row.deletedAt ? null : publicUser(row.authorId),
    parentCommentId: row.parentCommentId ? publicId(row.parentCommentId) : null,
    body: row.body, createdAt: row.createdAt, updatedAt: row.updatedAt, deleted: Boolean(row.deletedAt),
    mentions: names[index], canEdit: !row.deletedAt && sameId(row.authorId?._id, viewer),
    score: (row.baseScore ?? 0) + (votes.get(String(row._id))?.score ?? 0), userVote: votes.get(String(row._id))?.userVote ?? 0,
  }))
}

function clearCommentActivity(commentId) {
  return Promise.all([CommentVote.deleteMany({ commentId }), removeNotifications({ commentId })])
}

export async function listComments(id, page, viewer) {
  const post = await findPost(id)
  const filter = { postId: post._id }
  const [rows, total] = await Promise.all([
    Comment.find(filter).sort({ createdAt: 1, _id: 1 }).skip(page.skip).limit(page.limit).lean(),
    Comment.countDocuments(filter),
  ])
  return { data: await present(rows, post, viewer), meta: pageInfo(page, total) }
}

async function notifyComment(comment, target) {
  const author = await User.findById(comment.authorId).lean()
  await syncContentNotifications({
    author, postId: comment.postId, commentId: comment._id, names: mentions(comment.body), excerpt: comment.body, target,
  })
}

export async function createComment(id, text, userId, parentId) {
  const body = textField(text, 'Comment', 2, 5000)
  return withPost(id, async (post) => {
    const parent = parentId ? await findComment(parentId) : null
    if (parent && (!sameId(parent.postId, post._id) || parent.deletedAt)) {
      throw httpError(404, 'COMMENT_NOT_FOUND', 'This comment is no longer available for replies.')
    }
    const comment = await Comment.create({ postId: post._id, authorId: userId, parentCommentId: parent?._id ?? null, body })
    await notifyComment(comment, { userId: parent?.authorId ?? post.authorId, type: parent ? 'reply' : 'comment' })
    return (await present([comment.toObject()], post, userId))[0]
  })
}

export async function reply(id, text, userId) {
  const parent = await findComment(id)
  return createComment(String(parent.postId), text, userId, id)
}

export async function changeComment(id, viewer, remove, text) {
  const { postId } = await findComment(id)
  return withPost(String(postId), async (post) => {
    const comment = await findComment(id)
    if (!sameId(comment.authorId, viewer)) throw httpError(403, 'FORBIDDEN', 'Only the author can change this comment.')
    if (comment.deletedAt) {
      if (remove) return clearCommentActivity(comment._id)
      throw httpError(404, 'COMMENT_NOT_FOUND', 'Comment not found.')
    }
    comment.body = remove ? '' : textField(text, 'Comment', 2, 5000)
    if (remove) comment.deletedAt = new Date()
    await comment.save()
    if (remove) await clearCommentActivity(comment._id)
    else await notifyComment(comment)
    return (await present([comment.toObject()], post, viewer))[0]
  })
}

export async function setCommentVote(id, viewer, value) {
  if (![-1, 0, 1].includes(value)) throw httpError(400, 'VALIDATION_ERROR', 'Vote must be -1, 0 or 1.')
  const { postId } = await findComment(id)
  return withPost(String(postId), async (post) => {
    const comment = await findComment(id)
    if (comment.deletedAt) throw httpError(404, 'COMMENT_NOT_FOUND', 'Comment not found.')
    const filter = { commentId: comment._id, userId: viewer, postId: post._id }
    if (value === 0) await CommentVote.deleteOne(filter)
    else await CommentVote.updateOne(filter, { value }, { upsert: true, runValidators: true })
    return (await present([comment.toObject()], post, viewer))[0]
  })
}
