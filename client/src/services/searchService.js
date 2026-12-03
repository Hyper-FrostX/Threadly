import api, { unwrapResponse } from './api.js'
import { normalizeCommunity } from './communityService.js'
import { normalizePost } from './postService.js'

export async function searchAll(query, page, signal) {
  const result = unwrapResponse(await api.get('/search', { params: { q: query, page }, signal }))
  return { ...result, communities: result.communities.map(normalizeCommunity), posts: result.posts.map(normalizePost) }
}
