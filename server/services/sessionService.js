import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { Session } from '../models/index.js'
import { httpError } from '../utils/httpError.js'

export const COOKIE_NAME = 'socialecho_session'
const ISSUER = 'socialecho'
export const authRequired = () => httpError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
export const cookieOptions = {
  httpOnly: true, sameSite: 'lax', secure: env.nodeEnv === 'production', path: '/',
}

export function cookieToken(header = '') {
  return header.split(/;\s*/).find((part) => part.startsWith(COOKIE_NAME + '='))?.slice(COOKIE_NAME.length + 1)
}

export async function createSession(userId) {
  const session = new Session({ userId })
  const token = jwt.sign({}, env.jwtSecret, {
    algorithm: 'HS256', issuer: ISSUER, subject: String(userId), jwtid: String(session._id), expiresIn: env.jwtExpiresIn,
  })
  const expiresAt = new Date(jwt.decode(token).exp * 1000)
  session.expiresAt = expiresAt
  await session.save()
  return { token, expiresAt }
}

export async function authenticate(token) {
  if (!token) throw authRequired()
  let claims
  try {
    claims = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'], issuer: ISSUER })
  } catch {
    throw authRequired()
  }
  if (!/^[a-f0-9]{24}$/.test(claims.sub) || !/^[a-f0-9]{24}$/.test(claims.jti)) throw authRequired()
  const session = await Session.findOne({ _id: claims.jti, userId: claims.sub, expiresAt: { $gt: new Date() } }).lean()
  if (!session) throw authRequired()
  return { userId: session.userId, sessionId: session._id, expiresAt: session.expiresAt }
}
