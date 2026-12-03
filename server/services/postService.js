import { Post, User, Comment, CommentVote, Vote, Bookmark } from '../models/index.js'
import { httpError } from '../utils/httpError.js'
import { pageInfo } from '../utils/pagination.js'
import { ensureOnce, identifier, publicId, requireRecord, sameId } from '../utils/records.js'
import { serialize } from '../utils/serialize.js'
import { selectFields, textField } from '../utils/input.js'
import { findCommunity } from './communityService.js'
import { publicUser } from './userService.js'
import { hashtags, validMentions, mentions } from './contentService.js'
import { removeNotifications, syncContentNotifications } from './notificationService.js'
import { removeImage, saveImage } from './uploadService.js'

const available = { deletedAt: null }
const newest = { createdAt: -1, _id: -1 }
const byPost = (collection, pipeline) => ({ $lookup: {
  from: collection, localField: '_id', foreignField: 'postId', pipeline, as: collection,
} })

function stats(viewer) {
  return [
    byPost('votes', [{ $group: { _id: null, score: { $sum: '$value' }, userVote: { $sum: { $cond: [{ $eq: ['$userId', viewer ?? null] }, '$value', 0] } } } }]),
    byPost('comments', [{ $match: { deletedAt: null } }, { $count: 'count' }]),
    byPost('bookmarks', [{ $match: { userId: viewer ?? null } }, { $limit: 1 }]),
    { $set: {
      score: { $add: [{ $ifNull: ['$baseScore', 0] }, { $ifNull: [{ $first: '$votes.score' }, 0] }] },
      userVote: { $ifNull: [{ $first: '$votes.userVote' }, 0] },
      commentCount: { $ifNull: [{ $first: '$comments.count' }, 0] },
      bookmarked: { $gt: [{ $size: '$bookmarks' }, 0] },
    } },
    { $unset: ['votes', 'comments', 'bookmarks'] },
  ]
}

async function present(rows, viewer) {
  await Post.populate(rows, [
    { path: 'communityId', select: 'legacyId name title color ownerId' },
    { path: 'authorId', select: 'legacyId username displayName bio avatar location createdAt' },
  ])
  const names = await validMentions(rows, (row) => row.title + '\n' + row.body)
  return rows.map((row, index) => {
    const { title, body, image, hashtags: tags, score, commentCount, userVote, bookmarked, createdAt, updatedAt } = row
    const community = row.communityId
    const author = row.authorId
    return {
      id: publicId(row), authorId: publicId(author), author: publicUser(author), communityId: publicId(community),
      community: { id: publicId(community), name: community.name, title: community.title, color: community.color },
      title, body, score, commentCount, userVote, bookmarked, hashtags: tags, mentions: names[index], createdAt, updatedAt,
      image: image?.name ? '/api/posts/images/' + image.name : image?.url ?? null,
      imageWidth: image?.width, imageHeight: image?.height,
      canEdit: sameId(author._id, viewer), canDelete: sameId(author._id, viewer) || sameId(community.ownerId, viewer),
    }
  })
}

export function findPost(id) {
  return requireRecord(Post.findOne({ ...identifier(id), ...available }), 'POST_NOT_FOUND', 'Post not found.')
}

export async function getPost(id, viewer) {
  const post = await findPost(id)
  const rows = await Post.aggregate([{ $match: { _id: post._id, ...available } }, ...stats(viewer)])
  if (!rows.length) throw httpError(404, 'POST_NOT_FOUND', 'Post not found.')
  return (await present(rows, viewer))[0]
}

export async function listPosts(page, viewer, extraFilter = {}) {
  const match = { ...available, ...extraFilter }
  if (page.communityId) match.communityId = page.communityId
  if (page.authorId) match.authorId = page.authorId
  const window = [{ $skip: page.skip }, { $limit: page.limit }]
  const ranking = page.sort === 'trending'
    ? [{ $set: { rank: { $add: ['$score', { $multiply: ['$commentCount', 4] }] } } }, { $sort: { rank: -1, ...newest } }]
    : [{ $sort: { score: -1, ...newest } }]
  const pipeline = page.sort === 'latest'
    ? [{ $sort: newest }, ...window, ...stats(viewer)]
    : [...stats(viewer), ...ranking, ...window]
  const [rows, total] = await Promise.all([
    Post.aggregate([{ $match: match }, ...pipeline]), Post.countDocuments(match),
  ])
  return { posts: await present(rows, viewer), pagination: pageInfo(page, total) }
}

export async function listSaved(page, viewer) {
  const [rows, total] = await Promise.all([
    Bookmark.find({ userId: viewer }).sort(newest).skip(page.skip).limit(page.limit).select('postId').lean(),
    Bookmark.countDocuments({ userId: viewer }),
  ])
  const posts = await Post.aggregate([{ $match: { _id: { $in: rows.map((item) => item.postId) }, ...available } }, ...stats(viewer)])
  const cards = await present(posts, viewer)
  const byId = new Map(posts.map((item, index) => [String(item._id), cards[index]]))
  return { posts: rows.map((item) => byId.get(String(item.postId))).filter(Boolean), pagination: pageInfo(page, total) }
}

function content(input, file) {
  const fields = selectFields(input, [['title', 'Title', 5, 200], ['body', 'Post', 0, 10000]])
  if (input.removeImage !== undefined && ![true, false, 'true', 'false'].includes(input.removeImage)) {
    throw httpError(400, 'VALIDATION_ERROR', 'Invalid image removal option.')
  }
  if (input.image === null || input.removeImage === true || input.removeImage === 'true') fields.image = null
  if (typeof input.image === 'string') {
    let url
    try { url = new URL(textField(input.image, 'Image URL', 1, 2048)) } catch { throw httpError(400, 'INVALID_UPLOAD', 'Enter a valid HTTPS image URL.') }
    if (url.protocol !== 'https:' || url.username || url.password) throw httpError(400, 'INVALID_UPLOAD', 'Enter a valid HTTPS image URL.')
    fields.image = { url: url.href }
  } else if (input.image !== undefined && input.image !== null) {
    throw httpError(400, 'INVALID_UPLOAD', 'Upload an image or supply a valid image URL.')
  }
  if (file && fields.image) throw httpError(400, 'INVALID_UPLOAD', 'Choose a file or an image URL.')
  return fields
}

async function saveWithImage(post, fields, file) {
  const previous = post.image?.name
  const uploaded = file ? await saveImage(file) : null
  if (uploaded) fields.image = uploaded
  try {
    post.set(fields)
    post.hashtags = hashtags(post.title + '\n' + post.body)
    await post.save()
  } catch (error) {
    // A write can succeed before the connection drops. Verify ownership before removing its file.
    if (uploaded && !await Post.exists({ 'image.name': uploaded.name })) await removeImage(uploaded.name)
    throw error
  }
  if (previous && previous !== post.image?.name) await removeImage(previous)
}

async function notifyPost(post, viewer) {
  const author = await User.findById(viewer).lean()
  await syncContentNotifications({ author, postId: post._id, names: mentions(post.title + '\n' + post.body), excerpt: post.title })
}

export async function createPost(input, viewer, file) {
  const community = await findCommunity(textField(input?.communityId, 'Space', 1, 128))
  const fields = content(input, file)
  if (!fields.title) throw httpError(400, 'VALIDATION_ERROR', 'Enter a post title.')
  const post = new Post({ authorId: viewer, communityId: community._id })
  await saveWithImage(post, fields, file)
  await notifyPost(post, viewer)
  return getPost(String(post._id), viewer)
}

export async function withPost(id, operation) {
  const { _id } = await findPost(id)
  return serialize('post:' + _id, async () => operation(await findPost(String(_id))))
}

export async function updatePost(id, input, viewer, file) {
  return withPost(id, async (post) => {
    if (!sameId(post.authorId, viewer)) throw httpError(403, 'FORBIDDEN', 'Only the author can edit this post.')
    const fields = content(input || {}, file)
    if (input?.communityId !== undefined) fields.communityId = (await findCommunity(textField(input.communityId, 'Space', 1, 128)))._id
    if (!file && !Object.keys(fields).length) throw httpError(400, 'VALIDATION_ERROR', 'Provide a post field to update.')
    await saveWithImage(post, fields, file)
    await notifyPost(post, viewer)
    return getPost(String(post._id), viewer)
  })
}

async function purgePost(post) {
  const filter = { postId: post._id }
  await Promise.all([Comment.deleteMany(filter), CommentVote.deleteMany(filter), Vote.deleteMany(filter), Bookmark.deleteMany(filter), removeNotifications(filter)])
  await removeImage(post.image?.name)
  await Post.deleteOne({ _id: post._id, deletedAt: { $ne: null } })
}

export async function deletePost(id, viewer) {
  return withPost(id, async (post) => {
    const space = await findCommunity(String(post.communityId))
    if (!sameId(post.authorId, viewer) && !sameId(space.ownerId, viewer)) {
      throw httpError(403, 'FORBIDDEN', 'Only the author or Space owner can remove this post.')
    }
    post.deletedAt = new Date()
    await post.save()
    await purgePost(post)
  })
}

export async function resumePostCleanup() {
  for await (const post of Post.find({ deletedAt: { $ne: null } }).cursor()) await purgePost(post)
}

export async function setVote(id, userId, value) {
  if (![-1, 0, 1].includes(value)) throw httpError(400, 'VALIDATION_ERROR', 'Vote must be -1, 0 or 1.')
  return withPost(id, async (post) => {
    const match = { postId: post._id, userId }
    if (value === 0) await Vote.deleteOne(match)
    else await Vote.updateOne(match, { $set: { value } }, { upsert: true, runValidators: true })
    return getPost(String(post._id), userId)
  })
}

export async function setBookmark(id, userId, desired) {
  if (desired !== undefined && typeof desired !== 'boolean') throw httpError(400, 'VALIDATION_ERROR', 'Bookmarked must be a boolean.')
  return withPost(id, async (post) => {
    const match = { postId: post._id, userId }
    const bookmarked = desired ?? !await Bookmark.exists(match)
    if (bookmarked) await ensureOnce(Bookmark, match)
    else await Bookmark.deleteOne(match)
    return getPost(String(post._id), userId)
  })
}
