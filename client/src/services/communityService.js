import api, { unwrapResponse } from './api.js'

export function normalizeCommunity(community) {
  return { ...community, members: community.memberCount }
}

const path = (id) => '/communities/' + encodeURIComponent(id)
export async function getCommunities(params) {
  const response = await api.get('/communities', { params })
  return unwrapResponse(response).map(normalizeCommunity)
}
export async function getCommunity(id) {
  return normalizeCommunity(unwrapResponse(await api.get(path(id))))
}
export async function getMembers(id, page) {
  return (await api.get(path(id) + '/members', { params: { page, limit: 8 } })).data
}
export async function createCommunity(payload) {
  return normalizeCommunity(unwrapResponse(await api.post('/communities', payload)))
}
export async function editCommunity(id, payload) {
  return normalizeCommunity(unwrapResponse(await api.put(path(id), payload)))
}
export async function setMembership(id, joined) {
  const url = path(id) + '/join'
  return normalizeCommunity(unwrapResponse(await (joined ? api.post(url) : api.delete(url))))
}
