import { Follow, User } from '../models/index.js'
import { ensureOnce, identifier, publicId, requireRecord, sameId } from '../utils/records.js'
import { escapeRegex, selectFields } from '../utils/input.js'
import { httpError } from '../utils/httpError.js'
import { pageInfo } from '../utils/pagination.js'
import { notify } from './notificationService.js'

export function publicUser(user) {
  if (!user) return null
  const { username, displayName, bio, avatar, coverUrl, karma, location, createdAt } = user
  return { id: publicId(user), username, displayName, bio, avatar, avatarUrl: avatar, coverUrl, karma, location, createdAt, joinedAt: createdAt }
}

export function findUser(id) {
  return requireRecord(User.findOne(identifier(id, 'username')), 'USER_NOT_FOUND', 'User not found.')
}

export async function searchUsers(query, limit = 12, includeDisplayName = false) {
  const prefix = new RegExp('^' + escapeRegex(query.toLowerCase()))
  const matches = await User.find(query ? { username: prefix } : {}).sort({ username: 1 }).limit(limit).lean()
  if (!includeDisplayName || matches.length >= limit) return matches
  const displayNames = await User.find({ $text: { $search: query }, _id: { $nin: matches.map((match) => match._id) } })
    .limit(limit - matches.length).lean()
  return [...matches, ...displayNames]
}

export async function getUserProfile(id, viewer) {
  const user = await findUser(id)
  const [followerCount, followingCount, followed] = await Promise.all([
    Follow.countDocuments({ targetId: user._id }), Follow.countDocuments({ userId: user._id }),
    viewer ? Follow.exists({ userId: viewer, targetId: user._id }) : null,
  ])
  return { ...publicUser(user), followerCount, followingCount, followed: Boolean(followed) }
}

export async function updateProfile(id, input) {
  const fields = selectFields(input || {}, [['displayName', 'Display name', 1, 80], ['bio', 'Bio', 0, 280], ['location', 'Location', 0, 80]])
  const avatar = input?.avatar === undefined ? input?.avatarUrl : input.avatar
  if (avatar !== undefined) fields.avatar = optionalProfileImage(avatar, 'profile picture')
  if (input?.coverUrl !== undefined) fields.coverUrl = optionalProfileImage(input.coverUrl, 'cover image')
  if (!Object.keys(fields).length) throw httpError(400, 'VALIDATION_ERROR', 'Provide a profile field to update.')
  const user = await User.findByIdAndUpdate(id, fields, { returnDocument: 'after', runValidators: true })
  return publicUser(user)
}

function optionalProfileImage(value, label) {
  if (typeof value === 'string' && !value.trim()) return null
  const invalid = () => httpError(400, 'VALIDATION_ERROR', 'Enter a valid HTTPS ' + label + ' URL.')
  if (typeof value !== 'string') throw invalid()
  let url
  try { url = new URL(value.trim()) } catch { throw invalid() }
  if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) throw invalid()
  return url.href
}

export async function connections(id, page, direction) {
  const user = await findUser(id)
  const [key, other] = direction === 'followers' ? ['targetId', 'userId'] : ['userId', 'targetId']
  const filter = { [key]: user._id }
  const [rows, total] = await Promise.all([
    Follow.find(filter).sort({ createdAt: -1, _id: -1 }).skip(page.skip).limit(page.limit).populate(other).lean(),
    Follow.countDocuments(filter),
  ])
  return { data: rows.map((row) => publicUser(row[other])).filter(Boolean), meta: pageInfo(page, total) }
}

export async function setFollow(userId, target, following) {
  const user = await findUser(target)
  if (sameId(user._id, userId)) throw httpError(400, 'CANNOT_FOLLOW_SELF', 'You cannot follow your own profile.')
  const match = { userId, targetId: user._id }
  if (!following) await Follow.deleteOne(match)
  else {
    await ensureOnce(Follow, match)
    const actor = await User.findById(userId).lean()
    await notify({ userId: user._id, actorId: userId, type: 'follow', key: 'follow:' + userId, title: '@' + actor.username + ' followed you' })
  }
  return getUserProfile(target, userId)
}
