import mongoose from 'mongoose'

const { Schema } = mongoose
const objectId = Schema.Types.ObjectId
const ref = (model, required = true) => ({ type: objectId, ref: model, required })
const string = (maxlength, options = {}) => ({ type: String, trim: true, maxlength, ...options })
const legacy = () => string(128, { unique: true, sparse: true })
const schema = (fields) => new Schema(fields, { timestamps: true, strict: 'throw' })

const user = schema({
  legacyId: legacy(),
  username: string(32, { required: true, minlength: 3, lowercase: true, match: /^[a-z0-9_]+$/, unique: true }),
  email: string(254, { required: true, lowercase: true, unique: true, select: false }),
  passwordHash: { type: String, required() { return !this.loginDisabled }, select: false },
  loginDisabled: { type: Boolean, default: false },
  displayName: string(80, { required: true }),
  bio: string(280, { default: '' }),
  location: string(80, { default: '' }),
  avatar: string(2048, { default: null }),
  coverUrl: string(2048, { default: null }),
  karma: { type: Number, default: 0 },
})
user.index({ displayName: 'text' })

const community = schema({
  legacyId: legacy(),
  name: string(32, { required: true, match: /^[a-z0-9_]{3,32}$/, lowercase: true, unique: true }),
  title: string(80, { required: true, minlength: 3 }),
  description: string(280, { required: true }),
  about: string(1000, { default: '' }),
  color: string(7, { default: '#ad624e', match: /^#[\da-f]{6}$/i }),
  ownerId: { ...ref('User', false), default: null },
})
community.index({ title: 'text', description: 'text' })

const post = schema({
  legacyId: legacy(),
  authorId: ref('User'),
  communityId: ref('Community'),
  title: string(200, { required: true, minlength: 5 }),
  body: string(10000, { default: '' }),
  image: { name: String, width: Number, height: Number, bytes: Number, url: String },
  hashtags: [String],
  baseScore: { type: Number, default: 0 },
  deletedAt: { type: Date, default: null },
})
post.index({ deletedAt: 1, createdAt: -1, _id: -1 })
post.index({ communityId: 1, deletedAt: 1, createdAt: -1, _id: -1 })
post.index({ authorId: 1, deletedAt: 1, createdAt: -1, _id: -1 })
post.index({ hashtags: 1, deletedAt: 1, createdAt: -1 })
post.index({ title: 'text', body: 'text' })
post.index({ 'image.name': 1 }, { sparse: true })

const comment = schema({
  legacyId: legacy(),
  postId: ref('Post'),
  authorId: ref('User'),
  parentCommentId: { ...ref('Comment', false), default: null },
  body: string(5000, { default: '' }),
  baseScore: { type: Number, default: 0 },
  deletedAt: { type: Date, default: null },
})
comment.index({ postId: 1, createdAt: 1, _id: 1 })
comment.index({ postId: 1, deletedAt: 1 })

const membership = schema({ communityId: ref('Community'), userId: ref('User') })
membership.index({ communityId: 1, userId: 1 }, { unique: true })
membership.index({ userId: 1, communityId: 1 })

const vote = schema({ postId: ref('Post'), userId: ref('User'), value: { type: Number, required: true, enum: [-1, 1] } })
vote.index({ postId: 1, userId: 1 }, { unique: true })

const commentVote = schema({ postId: ref('Post'), commentId: ref('Comment'), userId: ref('User'), value: { type: Number, required: true, enum: [-1, 1] } })
commentVote.index({ commentId: 1, userId: 1 }, { unique: true })
commentVote.index({ postId: 1 })

const bookmark = schema({ postId: ref('Post'), userId: ref('User') })
bookmark.index({ postId: 1, userId: 1 }, { unique: true })
bookmark.index({ userId: 1, createdAt: -1 })

const follow = schema({ userId: ref('User'), targetId: ref('User') })
follow.index({ userId: 1, targetId: 1 }, { unique: true })
follow.index({ targetId: 1 })

const session = schema({ userId: ref('User'), expiresAt: { type: Date, required: true, expires: 0 } })
session.index({ userId: 1 })

const conversation = schema({
  pair: string(49, { required: true, unique: true }),
  participants: {
    type: [ref('User')],
    validate: (value) => value.length === 2 && String(value[0]) !== String(value[1]),
  },
  activityAt: { type: Date, required: true, default: Date.now },
})
conversation.index({ participants: 1, activityAt: -1, _id: -1 })

const message = schema({
  conversationId: ref('Conversation'),
  senderId: ref('User'),
  recipientId: ref('User'),
  clientId: string(64, { required: true }),
  body: string(2000, { required: true }),
  readAt: { type: Date, default: null },
})
message.index({ conversationId: 1, createdAt: -1, _id: -1 })
message.index({ conversationId: 1, senderId: 1, clientId: 1 }, { unique: true })
message.index({ recipientId: 1, readAt: 1, conversationId: 1 })

const notification = schema({
  legacyId: legacy(),
  userId: ref('User'),
  actorId: ref('User', false),
  postId: ref('Post', false),
  commentId: ref('Comment', false),
  conversationId: ref('Conversation', false),
  key: string(180, { required: true }),
  type: string(32, { required: true, enum: ['follow', 'comment', 'reply', 'mention', 'message', 'trending'] }),
  title: string(200),
  body: string(250),
  targetUrl: string(300),
  read: { type: Boolean, default: false },
})
notification.index({ userId: 1, key: 1 }, { unique: true })
notification.index({ userId: 1, createdAt: -1, _id: -1 })
notification.index({ userId: 1, read: 1 })
notification.index({ postId: 1, commentId: 1 })
notification.index({ key: 1 })

export const User = mongoose.model('User', user)
export const Community = mongoose.model('Community', community)
export const Post = mongoose.model('Post', post)
export const Comment = mongoose.model('Comment', comment)
export const Membership = mongoose.model('Membership', membership)
export const Vote = mongoose.model('Vote', vote)
export const CommentVote = mongoose.model('CommentVote', commentVote)
export const Bookmark = mongoose.model('Bookmark', bookmark)
export const Follow = mongoose.model('Follow', follow)
export const Session = mongoose.model('Session', session)
export const Conversation = mongoose.model('Conversation', conversation)
export const Message = mongoose.model('Message', message)
export const Notification = mongoose.model('Notification', notification)
