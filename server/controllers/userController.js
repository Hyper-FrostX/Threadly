import * as users from '../services/userService.js'
import { listPosts } from '../services/postService.js'
import { parsePage, parsePostListQuery } from '../utils/pagination.js'
import { textField } from '../utils/input.js'
import { sendData } from '../utils/response.js'

export async function listUsers(req, res) {
  const query = textField(req.query.q ?? '', 'Search', 0, 80).replace(/^@/, '')
  return sendData(res, (await users.searchUsers(query)).map(users.publicUser))
}

export async function getUser(req, res) {
  return sendData(res, await users.getUserProfile(req.params.userId, req.auth?.userId))
}

export async function updateProfile(req, res) {
  return sendData(res, await users.updateProfile(req.auth.userId, req.body))
}

export async function getUserPosts(req, res) {
  const user = await users.findUser(req.params.userId)
  const result = await listPosts({ ...parsePostListQuery(req.query), authorId: user._id }, req.auth?.userId)
  return sendData(res, result.posts, 200, result.pagination)
}

export async function followUser(req, res) {
  return sendData(res, await users.setFollow(req.auth.userId, req.params.userId, true))
}

export async function unfollowUser(req, res) {
  return sendData(res, await users.setFollow(req.auth.userId, req.params.userId, false))
}

export async function followers(req, res) {
  const { data, meta } = await users.connections(req.params.userId, parsePage(req.query), 'followers')
  return sendData(res, data, 200, meta)
}

export async function following(req, res) {
  const { data, meta } = await users.connections(req.params.userId, parsePage(req.query), 'following')
  return sendData(res, data, 200, meta)
}
