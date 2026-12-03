import api, { unwrapResponse } from './api.js'

const path = (id) => '/conversations/' + encodeURIComponent(id)
export async function getConversations(page = 1, q) {
  return (await api.get('/conversations', { params: { page, q } })).data
}
export async function openConversation(userId) {
  return unwrapResponse(await api.post('/conversations', { userId }))
}
export async function getConversation(id) {
  return unwrapResponse(await api.get(path(id)))
}
export async function getMessages(id, before) {
  return (await api.get(path(id) + '/messages', { params: { before } })).data
}
export async function markConversationRead(id, through) {
  await api.patch(path(id) + '/read', { through })
}
