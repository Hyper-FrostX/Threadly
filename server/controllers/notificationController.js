import { listNotifications, markAll, markRead } from '../services/notificationService.js'
import { parsePage } from '../utils/pagination.js'
import { sendData } from '../utils/response.js'
import { httpError } from '../utils/httpError.js'

export async function list(req, res) {
  const { data, meta } = await listNotifications(req.auth.userId, parsePage(req.query))
  return sendData(res, data, 200, meta)
}

export async function read(req, res) {
  const value = req.body?.read ?? true
  if (typeof value !== 'boolean') throw httpError(400, 'VALIDATION_ERROR', 'Read must be a boolean.')
  return sendData(res, await markRead(req.auth.userId, req.params.notificationId, value))
}

export async function readAll(req, res) {
  await markAll(req.auth.userId)
  return res.status(204).end()
}
