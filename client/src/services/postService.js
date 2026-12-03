import api, { API_ORIGIN, unwrapResponse } from './api.js'

export function normalizePost(post) {
  const { author, community } = post
  return {
    ...post, communityId: community.id, community: community.name, communityTitle: community.title,
    communityInfo: community, authorId: author.id, author: author.username, authorProfile: author,
    image: post.image ? new URL(post.image, API_ORIGIN).href : null,
  }
}

const path = (id) => '/posts/' + encodeURIComponent(id)

async function listing(url, params) {
  const response = await api.get(url, { params })
  return { posts: unwrapResponse(response).map(normalizePost), pagination: response.data.meta }
}

export const getPosts = (params) => listing('/posts', params)
export const getSaved = (params) => listing('/posts/saved', params)
export const getPost = async (id) => normalizePost(unwrapResponse(await api.get(path(id))))

function formData({ file, removeImage, ...fields }) {
  if (!file) return { ...fields, ...(removeImage ? { removeImage } : {}) }
  const form = new FormData()
  Object.entries(fields).forEach(([field, value]) => form.append(field, value))
  form.append('image', file)
  return form
}

export async function createPost(payload) {
  return normalizePost(unwrapResponse(await api.post('/posts', formData(payload))))
}
export async function updatePost(id, payload) {
  return normalizePost(unwrapResponse(await api.put(path(id), formData(payload))))
}
export async function deletePost(id) {
  await api.delete(path(id))
}
export async function votePost(id, value) {
  return normalizePost(unwrapResponse(await api.post(path(id) + '/vote', { value })))
}
export async function setBookmark(id, bookmarked) {
  return normalizePost(unwrapResponse(await api.put(path(id) + '/bookmark', { bookmarked })))
}

export async function getPostComments(id, page) {
  const response = await api.get(path(id) + '/comments', { params: { page } })
  return { rows: unwrapResponse(response), pagination: response.data.meta }
}
export async function saveComment(id, body, parentId, commentId) {
  if (commentId) return unwrapResponse(await api.put('/comments/' + encodeURIComponent(commentId), { body }))
  if (parentId) return unwrapResponse(await api.post('/comments/' + encodeURIComponent(parentId) + '/replies', { body }))
  return unwrapResponse(await api.post(path(id) + '/comments', { body }))
}
export async function deleteComment(id) {
  await api.delete('/comments/' + encodeURIComponent(id))
}

export async function voteComment(id, value) {
  return unwrapResponse(await api.post('/comments/' + encodeURIComponent(id) + '/vote', { value }))
}
