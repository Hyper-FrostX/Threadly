import { Community, Membership, User } from '../models/index.js'
import { ensureOnce, identifier, publicId, requireRecord, sameId } from '../utils/records.js'
import { escapeRegex, named, selectFields, textField } from '../utils/input.js'
import { httpError } from '../utils/httpError.js'
import { publicUser } from './userService.js'

export function findCommunity(id) {
  return requireRecord(Community.findOne(identifier(id, 'name')), 'COMMUNITY_NOT_FOUND', 'Space not found.')
}

export async function presentCommunities(communities, viewer) {
  const ids = communities.map((community) => community._id)
  const [counts, joined, owners] = await Promise.all([
    Membership.aggregate([{ $match: { communityId: { $in: ids } } }, { $group: { _id: '$communityId', count: { $sum: 1 } } }]),
    viewer ? Membership.find({ communityId: { $in: ids }, userId: viewer }).lean() : [],
    User.find({ _id: { $in: communities.map((community) => community.ownerId).filter(Boolean) } }).lean(),
  ])
  const joinedIds = new Set(joined.map((item) => String(item.communityId)))
  const countById = new Map(counts.map((item) => [String(item._id), item.count]))
  const ownerById = new Map(owners.map((item) => [String(item._id), publicUser(item)]))
  return communities.map((community) => {
    const { name, title, description, about, color, createdAt, ownerId } = community
    const isOwner = sameId(ownerId, viewer)
    return {
      id: publicId(community), name, title, description, about, color, createdAt, isOwner,
      owner: ownerById.get(String(ownerId)), joined: isOwner || joinedIds.has(String(community._id)),
      memberCount: (countById.get(String(community._id)) ?? 0) + Number(Boolean(ownerId)),
    }
  })
}

export async function listCommunities(viewer, query = '', limit = 40, skip = 0, joinedOnly = false) {
  const filter = query ? { $or: [{ name: new RegExp('^' + escapeRegex(query.toLowerCase())) }, { $text: { $search: query } }] } : {}
  // MongoDB requires every branch of a text-search OR to have an index.
  if (joinedOnly && viewer) {
    const memberships = await Membership.find({ userId: viewer }).select('communityId').lean()
    filter.$and = [{ $or: [{ ownerId: viewer }, { _id: { $in: memberships.map((item) => item.communityId) } }] }]
  }
  const rows = await Community.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean()
  return presentCommunities(rows, viewer)
}

export async function getCommunity(id, viewer) {
  const community = await findCommunity(id)
  const [result] = await presentCommunities([community], viewer)
  return result
}

export async function listMembers(id, { skip, limit }) {
  const community = await findCommunity(id)
  const hasOwner = Number(Boolean(community.ownerId))
  const ownerOnPage = !skip && hasOwner
  const members = await Membership.find({ communityId: community._id }).sort({ createdAt: 1, _id: 1 })
    .skip(Math.max(0, skip - hasOwner)).limit(Math.max(1, limit - ownerOnPage)).populate('userId').lean()
  const rows = members.map((row) => publicUser(row.userId)).filter(Boolean)
  if (ownerOnPage) rows.unshift(publicUser(await User.findById(community.ownerId)))
  return { rows: rows.slice(0, limit), total: hasOwner + await Membership.countDocuments({ communityId: community._id }) }
}

const editable = [['title', 'Title', 3, 80], ['description', 'Description', 10, 280], ['about', 'About', 0, 1000]]

export async function createCommunity(input, userId) {
  const name = named(input?.name, 'Space name')
  const title = textField(input.title, 'Title', 3, 80)
  const description = textField(input.description, 'Description', 10, 280)
  const details = selectFields(input, editable)
  if (input.color !== undefined) details.color = textField(input.color, 'Color', 7, 7)
  const community = await Community.create({ name, title, description, ...details, ownerId: userId })
  return getCommunity(String(community._id), userId)
}

export async function editCommunity(id, input, userId) {
  const community = await findCommunity(id)
  if (!sameId(community.ownerId, userId)) throw httpError(403, 'FORBIDDEN', 'Only the Space owner can edit it.')
  const fields = selectFields(input || {}, editable)
  if (!Object.keys(fields).length) throw httpError(400, 'VALIDATION_ERROR', 'Provide a Space field to update.')
  await Community.updateOne({ _id: community._id }, fields, { runValidators: true })
  return getCommunity(id, userId)
}

export async function setMembership(id, userId, joined) {
  const community = await findCommunity(id)
  const match = { communityId: community._id, userId }
  if (sameId(community.ownerId, userId)) {
    if (!joined) throw httpError(409, 'OWNER_MEMBERSHIP', 'The Space owner is always a member.')
  } else if (joined) await ensureOnce(Membership, match)
  else await Membership.deleteOne(match)
  return getCommunity(id, userId)
}
