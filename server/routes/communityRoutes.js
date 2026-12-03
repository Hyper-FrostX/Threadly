import { Router } from 'express'
import * as spaces from '../controllers/communityController.js'
import { optionalAuth, requireAuth } from '../middleware/authorization.js'

const router = Router()
router.get('/', optionalAuth, spaces.listCommunities)
router.post('/', requireAuth, spaces.createCommunity)
router.get('/:communityId/members', spaces.listMembers)
router.get('/:communityId', optionalAuth, spaces.getCommunity)
router.put('/:communityId', requireAuth, spaces.editCommunity)
router.post('/:communityId/join', requireAuth, spaces.joinCommunity)
router.delete('/:communityId/join', requireAuth, spaces.leaveCommunity)
export default router
