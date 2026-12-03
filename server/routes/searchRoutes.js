import { Router } from 'express'
import { searchAll } from '../controllers/searchController.js'
import { optionalAuth } from '../middleware/authorization.js'

const router = Router()
router.get('/', optionalAuth, searchAll)
export default router
