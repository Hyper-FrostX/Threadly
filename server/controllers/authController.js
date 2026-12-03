import bcrypt from 'bcryptjs'
import { User, Session } from '../models/index.js'
import { disconnectSession } from '../services/realtime.js'
import { createSession, COOKIE_NAME, cookieOptions } from '../services/sessionService.js'
import { publicUser } from '../services/userService.js'
import { httpError } from '../utils/httpError.js'
import { textField, named } from '../utils/input.js'
import { sendData } from '../utils/response.js'

const fallbackHash = bcrypt.hashSync('socialecho-unused-password', 12)

async function signedIn(res, user, status) {
  const { token, expiresAt } = await createSession(user._id)
  res.set('Cache-Control', 'no-store')
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, expires: expiresAt })
  return sendData(res, publicUser(user), status)
}

function credentials(input, registering) {
  const value = registering ? input?.email : input?.identity ?? input?.email ?? input?.username
  const identity = textField(value, registering ? 'Email' : 'Email or username', 3, 254).toLowerCase()
  if (registering && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity)) throw httpError(400, 'VALIDATION_ERROR', 'Enter a valid email address.')
  const password = input?.password
  if (typeof password !== 'string' || password.length < (registering ? 8 : 1) || Buffer.byteLength(password) > 72) {
    throw httpError(400, 'VALIDATION_ERROR', registering ? 'Use a password with at least 8 characters and at most 72 bytes.' : 'Enter your password.')
  }
  return { identity, password }
}

export async function register(req, res) {
  const { identity: email, password } = credentials(req.body, true)
  const username = named(req.body.username, 'Username')
  const displayName = req.body.displayName === undefined ? username : textField(req.body.displayName, 'Display name', 1, 80)
  if (await User.exists({ $or: [{ email }, { username }] })) throw httpError(409, 'DUPLICATE', 'That email or username is already in use.')
  const user = await User.create({ email, username, displayName, passwordHash: await bcrypt.hash(password, 12) })
  return signedIn(res, user, 201)
}

export async function login(req, res) {
  const { identity, password } = credentials(req.body, false)
  const user = await User.findOne(identity.includes('@') ? { email: identity } : { username: identity }).select('+passwordHash')
  const correct = await bcrypt.compare(password, user?.passwordHash || fallbackHash)
  if (!user?.passwordHash || user.loginDisabled || !correct) throw httpError(401, 'INVALID_CREDENTIALS', 'Email, username, or password is incorrect.')
  return signedIn(res, user, 200)
}

export async function me(req, res) {
  const user = await User.findById(req.auth.userId).select('+email')
  if (!user || user.loginDisabled) throw httpError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
  return sendData(res, { ...publicUser(user), email: user.email })
}

export async function logout(req, res) {
  if (req.auth) {
    await Session.deleteOne({ _id: req.auth.sessionId })
    disconnectSession(req.auth.sessionId)
  }
  return res.clearCookie(COOKIE_NAME, cookieOptions).status(204).end()
}
