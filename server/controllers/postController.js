import * as posts from '../services/postService.js'
import { findCommunity } from '../services/communityService.js'
import { findUser } from '../services/userService.js'
import { parsePostListQuery } from '../utils/pagination.js'
import { textField } from '../utils/input.js'
import { sendData } from '../utils/response.js'

export async function listPosts(req, res) {
  const page = parsePostListQuery(req.query)
  if (req.query.communityId !== undefined) page.communityId = (await findCommunity(textField(req.query.communityId, 'Space', 1, 128)))._id
  if (req.query.authorId !== undefined) page.authorId = (await findUser(textField(req.query.authorId, 'Author', 1, 128)))._id
  const result = await posts.listPosts(page, req.auth?.userId)
  return sendData(res, result.posts, 200, result.pagination)
}

export async function listSaved(req, res) {
  const result = await posts.listSaved(parsePostListQuery(req.query), req.auth.userId)
  return sendData(res, result.posts, 200, result.pagination)
}

export async function getPost(req, res) {
  return sendData(res, await posts.getPost(req.params.postId, req.auth?.userId))
}

export async function createPost(req, res) {
  return sendData(res, await posts.createPost(req.body, req.auth.userId, req.file), 201)
}

export async function updatePost(req, res) {
  return sendData(res, await posts.updatePost(req.params.postId, req.body, req.auth.userId, req.file))
}

export async function deletePost(req, res) {
  await posts.deletePost(req.params.postId, req.auth.userId)
  return res.status(204).end()
}

export async function votePost(req, res) {
  return sendData(res, await posts.setVote(req.params.postId, req.auth.userId, req.body?.value))
}

export async function bookmark(req, res) {
  return sendData(res, await posts.setBookmark(req.params.postId, req.auth.userId, req.body?.bookmarked))
}
