import { Post } from '../models/index.js'
import { listCommunities } from './communityService.js'
import { listPosts } from './postService.js'
import { publicUser, searchUsers } from './userService.js'
import { escapeRegex } from '../utils/input.js'

export async function search(query, page, viewer) {
  if (!query) return { users: [], communities: [], posts: [], hashtags: [], pagination: null }
  const isTag = query.startsWith('#')
  const isUser = query.startsWith('@')
  const term = query.replace(/^[@#]/, '').normalize('NFC').toLowerCase()
  if (!term) return { users: [], communities: [], posts: [], hashtags: [], pagination: null }
  const exactTags = /^[\p{L}\p{N}_]{1,48}$/u.test(term)
  const filter = isTag ? { hashtags: term } : { $text: { $search: term } }
  const [users, communities, result, tags] = await Promise.all([
    !isTag && page.page === 1 ? searchUsers(term, 12, !isUser) : [],
    !isTag && !isUser && page.page === 1 ? listCommunities(viewer, term, 12) : [],
    !isUser ? listPosts({ ...page, sort: 'latest' }, viewer, filter) : null,
    !isUser && exactTags && page.page === 1 ? Post.aggregate([
      { $match: { deletedAt: null, hashtags: new RegExp('^' + escapeRegex(term)) } },
      { $unwind: '$hashtags' },
      { $match: { hashtags: new RegExp('^' + escapeRegex(term)) } },
      { $group: { _id: '$hashtags', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 12 },
    ]) : [],
  ])
  return { users: users.map(publicUser), communities, posts: result?.posts ?? [], hashtags: tags.map(({ _id, count }) => ({ name: _id, count })), pagination: result?.pagination ?? null }
}
