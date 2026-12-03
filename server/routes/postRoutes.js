import { Router } from 'express'
import * as comments from '../controllers/commentController.js'
import * as posts from '../controllers/postController.js'
import { optionalAuth, requireAuth } from '../middleware/authorization.js'
import { limitRequests } from '../middleware/rateLimit.js'
import { serveImage, uploadImage } from '../services/uploadService.js'

const router = Router()
const uploadLimit = limitRequests(45, 10 * 60_000, (req) => String(req.auth.userId))
router.get('/', optionalAuth, posts.listPosts)
router.post('/', requireAuth, uploadLimit, uploadImage, posts.createPost)
router.get('/saved', requireAuth, posts.listSaved)
router.get('/images/:name', serveImage)
router.get('/:postId/comments', optionalAuth, comments.listComments)
router.post('/:postId/comments', requireAuth, comments.createComment)
router.post('/:postId/vote', requireAuth, posts.votePost)
router.post('/:postId/bookmark', requireAuth, posts.bookmark)
router.put('/:postId/bookmark', requireAuth, posts.bookmark)
router.get('/:postId', optionalAuth, posts.getPost)
router.put('/:postId', requireAuth, uploadLimit, uploadImage, posts.updatePost)
router.delete('/:postId', requireAuth, posts.deletePost)
export default router
