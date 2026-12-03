import api, { unwrapResponse } from './api.js'

const path = (id) => '/users/' + encodeURIComponent(id)
export async function getUsers(q, signal) {
  return unwrapResponse(await api.get('/users', { params: { q }, signal }))
}
export async function getUser(id) {
  return unwrapResponse(await api.get(path(id)))
}
export async function getConnections(id, direction, page) {
  return (await api.get(path(id) + '/' + direction, { params: { page } })).data
}
export async function updateProfile(payload) {
  return unwrapResponse(await api.put('/users/profile', payload))
}
export async function setFollow(id, following) {
  const url = path(id) + '/follow'
  return unwrapResponse(await (following ? api.post(url) : api.delete(url)))
}
