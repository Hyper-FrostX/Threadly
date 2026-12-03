import { Router } from 'express'
import * as users from '../controllers/userController.js'
import { optionalAuth, requireAuth } from '../middleware/authorization.js'

const router = Router()
router.get('/', users.listUsers)
router.put('/profile', requireAuth, users.updateProfile)
router.use('/:userId', optionalAuth)
router.get('/:userId/posts', users.getUserPosts)
router.get('/:userId/followers', users.followers)
router.get('/:userId/following', users.following)
router.get('/:userId', users.getUser)
router.post('/:userId/follow', requireAuth, users.followUser)
router.delete('/:userId/follow', requireAuth, users.unfollowUser)
export default router
