import { Router } from 'express'
import * as auth from '../controllers/authController.js'
import { optionalAuth, requireAuth } from '../middleware/authorization.js'
import { limitRequests } from '../middleware/rateLimit.js'

const router = Router()
router.post('/register', limitRequests(12, 15 * 60_000), auth.register)
router.post('/login', limitRequests(30, 15 * 60_000), auth.login)
router.get('/me', requireAuth, auth.me)
router.post('/logout', optionalAuth, auth.logout)
export default router
