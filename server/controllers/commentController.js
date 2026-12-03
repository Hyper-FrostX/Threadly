import * as comments from '../services/commentService.js'
import { parsePage } from '../utils/pagination.js'
import { sendData } from '../utils/response.js'

export async function listComments(req, res) {
  const { data, meta } = await comments.listComments(req.params.postId, parsePage(req.query), req.auth?.userId)
  return sendData(res, data, 200, meta)
}
export async function createComment(req, res) {
  return sendData(res, await comments.createComment(req.params.postId, req.body?.body, req.auth.userId), 201)
}
export async function createReply(req, res) {
  return sendData(res, await comments.reply(req.params.commentId, req.body?.body, req.auth.userId), 201)
}
export async function editComment(req, res) {
  return sendData(res, await comments.changeComment(req.params.commentId, req.auth.userId, false, req.body?.body))
}
export async function deleteComment(req, res) {
  await comments.changeComment(req.params.commentId, req.auth.userId, true)
  return res.status(204).end()
}

export async function voteComment(req, res) {
  return sendData(res, await comments.setCommentVote(req.params.commentId, req.auth.userId, req.body?.value))
}
