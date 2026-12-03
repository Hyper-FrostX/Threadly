import { Router } from 'express'
import { list, read, readAll } from '../controllers/notificationController.js'
import { requireAuth } from '../middleware/authorization.js'
import { unreadNotifications } from '../services/notificationService.js'
import { sendData } from '../utils/response.js'

const router = Router()
router.use(requireAuth)
router.get('/', list)
router.get('/unread', async (req, res) => sendData(res, { unread: await unreadNotifications(req.auth.userId) }))
router.patch('/read-all', readAll)
router.patch('/:notificationId/read', read)
export default router
