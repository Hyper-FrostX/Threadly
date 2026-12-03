import { Router } from 'express'
import * as comments from '../controllers/commentController.js'
import { requireAuth } from '../middleware/authorization.js'

const router = Router()
router.use(requireAuth)
router.post('/:commentId/replies', comments.createReply)
router.put('/:commentId', comments.editComment)
router.post('/:commentId/vote', comments.voteComment)
router.delete('/:commentId', comments.deleteComment)
export default router
