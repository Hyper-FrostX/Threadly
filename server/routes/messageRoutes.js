import { Router } from 'express'
import { requireAuth } from '../middleware/authorization.js'
import * as chat from '../services/messageService.js'
import { parsePage } from '../utils/pagination.js'
import { sendData } from '../utils/response.js'

const router = Router()
router.use(requireAuth)
router.get('/', async (req, res) => {
  const { data, unread, hasMore } = await chat.conversationList(req.auth.userId, parsePage(req.query, 25), req.query.q)
  return sendData(res, data, 200, { unread, hasMore })
})
router.post('/', async (req, res) => sendData(res, await chat.openConversation(req.auth.userId, req.body?.userId), 201))
router.get('/unread', async (req, res) => sendData(res, { unread: await chat.unreadMessages(req.auth.userId) }))
router.get('/:id', async (req, res) => sendData(res, await chat.getConversation(req.params.id, req.auth.userId)))
router.get('/:id/messages', async (req, res) => {
  const { data, nextCursor } = await chat.history(req.params.id, req.auth.userId, parsePage(req.query, 30).limit, req.query.before)
  return sendData(res, data, 200, { nextCursor })
})
router.patch('/:id/read', async (req, res) => {
  await chat.markRead(req.params.id, req.auth.userId, req.body?.through)
  return res.status(204).end()
})
export default router
