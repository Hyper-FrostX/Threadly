import { authenticate, cookieToken } from '../services/sessionService.js'

function requestToken(req) {
  const authorization = req.get('Authorization')
  return authorization ? /^Bearer ([^\s]+)$/i.exec(authorization)?.[1] : cookieToken(req.headers.cookie)
}

export async function requireAuth(req, res, next) {
  req.auth = await authenticate(requestToken(req))
  res.set('Cache-Control', 'no-store')
  next()
}

export async function optionalAuth(req, res, next) {
  const token = requestToken(req)
  if (token) {
    res.set('Cache-Control', 'no-store')
    try {
      req.auth = await authenticate(token)
    } catch (error) {
      if (error.status !== 401) throw error
    }
  }
  next()
}
