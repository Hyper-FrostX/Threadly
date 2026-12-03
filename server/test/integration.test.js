import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { after, before, test } from 'node:test'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import sharp from 'sharp'
import { io } from 'socket.io-client'
import { migrateSqlite } from '../scripts/migrate-sqlite.js'

const runId = randomUUID().replaceAll('-', '')
const mongoUri = new URL(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017')
mongoUri.pathname = '/socialecho_test_' + runId
const jwtSecret = randomUUID() + randomUUID()
let child, base, uploadDir, dbClient
let alice, bob, outsider, space, post, comment, reply, conversation, imagePath
const sockets = new Set()
const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ff5a36' } }).png().toBuffer()

async function start() {
  child = spawn(process.execPath, ['index.js'], {
    cwd: new URL('../', import.meta.url), windowsHide: true,
    env: { ...process.env, NODE_ENV: 'test', PORT: '0', HOST: '127.0.0.1', CLIENT_URL: 'http://localhost:5173',
      MONGO_URI: mongoUri.href, JWT_SECRET: jwtSecret, JWT_EXPIRES_IN: '7d', UPLOAD_DIR: uploadDir },
  })
  let logs = ''
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('API did not start.\n' + logs)), 12000)
    child.stdout.on('data', (chunk) => {
      logs += chunk
      const address = /listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(logs)?.[1]
      if (address) { base = address; clearTimeout(timeout); resolve() }
    })
    child.stderr.on('data', (chunk) => { logs += chunk })
    child.once('exit', (code) => { clearTimeout(timeout); reject(new Error('API exited (' + code + ').\n' + logs)) })
  })
}

async function stop() {
  sockets.forEach((socket) => socket.disconnect())
  sockets.clear()
  if (child && child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit')
    child.kill()
    await exited
  }
}

before(async () => {
  uploadDir = await mkdtemp(join(tmpdir(), 'socialecho-test-'))
  dbClient = new mongoose.mongo.MongoClient(mongoUri.href)
  await dbClient.connect()
  await start()
})
after(async () => {
  await stop()
  if (dbClient) {
    await dbClient.db().dropDatabase()
    await dbClient.close()
  }
  if (uploadDir) await rm(uploadDir, { recursive: true, force: true })
})

async function request(path, { method = 'GET', user, body, form, headers = {}, expected = 200 } = {}) {
  const response = await fetch(base + '/api' + path, {
    method, headers: { ...(user ? { Cookie: user.cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  })
  const raw = await response.text()
  const parsed = raw ? JSON.parse(raw) : {}
  assert.equal(response.status, expected, method + ' ' + path + ' ' + raw)
  const setCookie = response.headers.get('set-cookie')
  return { ...parsed, cookie: setCookie?.split(';')[0], cookieAttributes: setCookie?.split(';').slice(1) }
}

const password = 'A strong test password!'
async function register(username) {
  const email = username + '@example.test'
  const result = await request('/auth/register', { method: 'POST', body: { username, email, password }, expected: 201 })
  return { ...result.data, email, cookie: result.cookie }
}

function upload(type, data = png) {
  const form = new FormData()
  form.set('communityId', space.id)
  form.set('title', 'An uploaded picture')
  form.set('body', 'An image for the feed')
  form.set('image', new Blob([data], { type }), 'picture.png')
  return form
}

function event(socket, name, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    function listen(value) {
      if (!predicate(value)) return
      clearTimeout(timer)
      socket.off(name, listen)
      resolve(value)
    }
    const timer = setTimeout(() => {
      socket.off(name, listen)
      reject(new Error('Timed out waiting for ' + name))
    }, timeoutMs)
    socket.on(name, listen)
  })
}

async function connect(user) {
  const socket = io(base, { autoConnect: false, reconnection: false, extraHeaders: user ? { Cookie: user.cookie } : {} })
  sockets.add(socket)
  const accepted = event(socket, user ? 'connect' : 'connect_error')
  socket.connect()
  const result = await accepted
  if (!user) assert.match(result.message, /Sign in/)
  return socket
}

test('MongoDB health, registration, login, unique accounts, invalid and expired tokens', async () => {
  assert.equal((await request('/health')).database, 'connected')
  await request('/auth/me', { expected: 401 })
  alice = await register('alice')
  bob = await register('bob')
  outsider = await register('outsider')
  assert.equal(alice.passwordHash, undefined)
  const stored = await dbClient.db().collection('users').findOne({ username: 'alice' })
  assert.match(stored.passwordHash, /^\$2[aby]\$/)
  assert.equal(await bcrypt.compare(password, stored.passwordHash), true)
  await request('/auth/register', {
    method: 'POST', body: { email: 'other@example.test', username: 'ALICE', password }, expected: 409,
  })
  await request('/auth/login', { method: 'POST', body: { email: alice.email, password: 'wrong' }, expected: 401 })
  const login = await request('/auth/login', { method: 'POST', body: { email: alice.email, password } })
  assert.ok(login.cookieAttributes.some((attribute) => attribute.trim() === 'HttpOnly'))
  assert.ok(login.cookieAttributes.some((attribute) => attribute.trim() === 'SameSite=Lax'))
  const user = { cookie: login.cookie }
  assert.equal((await request('/auth/me', { user })).data.username, 'alice')
  assert.equal((await request('/auth/me', { user })).data.email, alice.email)
  await request('/auth/me', { headers: { Authorization: 'Bearer invalid' }, expected: 401 })
  const claims = jwt.decode(login.cookie.split('=')[1])
  const expired = jwt.sign({}, jwtSecret, { issuer: claims.iss, subject: claims.sub, jwtid: claims.jti, expiresIn: -1 })
  await request('/auth/me', { headers: { Authorization: 'Bearer ' + expired }, expected: 401 })
  await request('/auth/logout', { method: 'POST', user, expected: 204 })
  await request('/auth/me', { user, expected: 401 })
})

test('profile privacy, own-profile updates and idempotent follow and unfollow', async () => {
  const initial = (await request('/users/alice')).data
  assert.equal(initial.email, undefined)
  assert.equal(initial.passwordHash, undefined)
  await request('/users/profile', { method: 'PUT', body: { displayName: 'Unauthorized' }, expected: 401 })
  await request('/users/alice', { method: 'PUT', user: bob, body: { displayName: 'Unauthorized' }, expected: 404 })
  const { data } = await request('/users/profile', { method: 'PUT', user: alice, body: { displayName: 'Alice Rivera', bio: 'Student', userId: bob.id } })
  assert.equal(data.displayName, 'Alice Rivera')
  assert.equal((await request('/users/bob')).data.displayName, 'bob')
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const follow = await request('/users/alice/follow', { method: 'POST', user: bob })
    assert.equal(follow.data.followerCount, 1)
  }
  assert.equal((await request('/users/alice/followers')).data[0].username, 'bob')
  assert.equal((await request('/users/bob/following')).data[0].username, 'alice')
  const unfollow = await request('/users/alice/follow', { method: 'DELETE', user: bob })
  assert.equal(unfollow.data.followerCount, 0)
  assert.equal(unfollow.data.followed, false)
})

test('Spaces ownership, membership, member directory and owner-only editing', async () => {
  space = (await request('/communities', { method: 'POST', user: alice, body: { name: 'technology', title: 'Technology', description: 'Discuss curious technology projects.' }, expected: 201 })).data
  assert.equal(space.memberCount, 1)
  assert.equal(space.isOwner, true)
  await request('/communities/technology', { method: 'PUT', user: bob, body: { description: 'Unauthorized community edit' }, expected: 403 })
  const edited = await request('/communities/technology', { method: 'PUT', user: alice, body: { description: 'Technology and science projects.' } })
  assert.equal(edited.data.description, 'Technology and science projects.')
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const joined = await request('/communities/technology/join', { method: 'POST', user: bob })
    assert.equal(joined.data.memberCount, 2)
  }
  const members = await request('/communities/technology/members?limit=1')
  assert.equal(members.data[0].username, 'alice')
  assert.equal(members.meta.total, 2)
  assert.equal((await request('/communities/technology/members?limit=1&page=2')).data[0].username, 'bob')
  assert.equal((await request('/communities/technology/join', { method: 'DELETE', user: bob })).data.memberCount, 1)
  await request('/communities/technology/join', { method: 'DELETE', user: alice, expected: 409 })
})

test('create posts, hashtag and mention search, edit, ownership and public details', async () => {
  post = (await request('/posts', { method: 'POST', user: alice, body: {
    communityId: space.id, title: 'A technology project', body: 'A #Science note to @bob @BOB @alice @unknown and #science',
  }, expected: 201 })).data
  assert.deepEqual(post.hashtags, ['science'])
  assert.deepEqual([...post.mentions].sort(), ['alice', 'bob'])
  assert.equal((await request('/posts/' + post.id)).data.title, post.title)
  const found = await request('/search?q=%23SCIENCE')
  assert.deepEqual(found.data.hashtags, [{ name: 'science', count: 1 }])
  assert.equal(found.data.posts[0].id, post.id)
  const search = await request('/search?q=technology')
  assert.equal(search.data.communities[0].id, space.id)
  assert.equal(search.data.posts[0].id, post.id)
  assert.equal((await request('/search?q=%40BO')).data.users[0].username, 'bob')
  await request('/search?q[unexpected]=value', { expected: 200 })
  await request('/search?q=' + 'x'.repeat(101), { expected: 400 })
  await request('/posts/' + post.id, { method: 'PUT', user: bob, body: { title: 'Unauthorized edit' }, expected: 403 })
  await request('/posts/' + post.id, { method: 'DELETE', user: bob, expected: 403 })
  const mention = await request('/notifications', { user: bob })
  assert.equal(mention.data.filter((item) => item.type === 'mention').length, 1)
  const change = await request('/posts/' + post.id, { method: 'PUT', user: alice, body: { body: 'Updated to #Education' } })
  assert.deepEqual(change.data.hashtags, ['education'])
  assert.equal((await request('/search?q=%23science')).data.posts.length, 0)
  assert.equal((await request('/notifications', { user: bob })).data.filter((item) => item.type === 'mention').length, 0)
})

test('real image decode, size limits, persistent image storage and moderation cleanup', async () => {
  await request('/posts', { method: 'POST', form: upload('image/png'), expected: 401 })
  await request('/posts', { method: 'POST', user: bob, form: upload('image/png', Buffer.from('invalid image')), expected: 400 })
  await request('/posts', { method: 'POST', user: bob, form: upload('image/png', Buffer.alloc(5 * 1024 * 1024 + 1)), expected: 413 })
  const image = (await request('/posts', { method: 'POST', user: bob, form: upload('image/png'), expected: 201 })).data
  const downloaded = await fetch(base + image.image)
  assert.equal(downloaded.headers.get('content-type'), 'image/webp')
  assert.equal((await sharp(Buffer.from(await downloaded.arrayBuffer())).metadata()).format, 'webp')
  assert.equal((await request('/posts/' + image.id)).data.image, image.image)
  imagePath = image.image
  await request('/posts/' + image.id, { method: 'DELETE', user: outsider, expected: 403 })
  await request('/posts/' + image.id, { method: 'DELETE', user: alice, expected: 204 })
  assert.equal((await fetch(base + imagePath)).status, 404)
  await request('/posts/' + image.id, { expected: 404 })
})

test('comments and replies, retained threads, count, votes, bookmarks and community feed', async () => {
  comment = (await request('/posts/' + post.id + '/comments', { method: 'POST', user: bob, body: { body: 'An example for @alice' }, expected: 201 })).data
  reply = (await request('/comments/' + comment.id + '/replies', { method: 'POST', user: alice, body: { body: 'Thanks for the example' }, expected: 201 })).data
  assert.equal(reply.parentCommentId, comment.id)
  assert.equal((await request('/posts/' + post.id)).data.commentCount, 2)
  await request('/comments/' + comment.id, { method: 'DELETE', user: outsider, expected: 403 })
  const edited = (await request('/comments/' + comment.id, { method: 'PUT', user: bob, body: { body: 'A revised example' } })).data
  assert.equal(edited.body, 'A revised example')
  await request('/comments/' + comment.id + '/vote', { method: 'POST', body: { value: 1 }, expected: 401 })
  for (const value of [1, 1, -1, 0]) {
    const voted = (await request('/comments/' + comment.id + '/vote', { method: 'POST', user: alice, body: { value } })).data
    assert.equal(voted.userVote, value)
    assert.equal(voted.score, value)
  }
  await request('/comments/' + comment.id, { method: 'DELETE', user: bob, expected: 204 })
  const { data, meta } = await request('/posts/' + post.id + '/comments?limit=1')
  assert.equal(meta.total, 2)
  assert.equal(data[0].deleted, true)
  assert.equal((await request('/posts/' + post.id + '/comments?page=2&limit=1')).data[0].parentCommentId, comment.id)
  for (const value of [1, 1, -1, 0]) {
    const vote = (await request('/posts/' + post.id + '/vote', { method: 'POST', user: bob, body: { value } })).data
    assert.equal(vote.userVote, value)
    assert.equal(vote.score, value)
  }
  for (const bookmarked of [true, true, false]) {
    const result = await request('/posts/' + post.id + '/bookmark', { method: 'PUT', user: bob, body: { bookmarked } })
    assert.equal(result.data.bookmarked, bookmarked)
    assert.equal((await request('/posts/saved', { user: bob })).data.length, bookmarked ? 1 : 0)
  }
  assert.equal((await request('/posts?communityId=technology&sort=trending')).data[0].commentCount, 1)
})

test('private Socket.IO messaging, typing, deduplication, unread, receipts and device presence', async () => {
  await connect()
  const aliceSocket = await connect(alice)
  const bobSocket = await connect(bob)
  const unauthorized = await connect(outsider)
  conversation = (await request('/conversations', { method: 'POST', user: alice, body: { userId: bob.id }, expected: 201 })).data
  assert.equal((await request('/conversations', { method: 'POST', user: bob, body: { userId: alice.id }, expected: 201 })).data.id, conversation.id)
  const path = '/conversations/' + conversation.id
  await request(path + '/messages', { user: outsider, expected: 404 })
  await request(path + '/read', { method: 'PATCH', user: outsider, body: { through: alice.id }, expected: 404 })
  assert.equal((await request('/conversations?q=ali', { user: bob })).data.length, 1)
  assert.equal((await request('/conversations?q=nothing', { user: bob })).data.length, 0)
  const input = { conversationId: conversation.id, clientId: randomUUID(), body: 'Hello from Alice', senderId: outsider.id }
  assert.equal((await unauthorized.timeout(2000).emitWithAck('message:send', input)).code, 'CONVERSATION_NOT_FOUND')
  assert.equal((await unauthorized.timeout(2000).emitWithAck('message:typing', { conversationId: conversation.id, typing: true })).code, 'CONVERSATION_NOT_FOUND')
  const typing = event(bobSocket, 'message:typing')
  await aliceSocket.timeout(2000).emitWithAck('message:typing', { conversationId: conversation.id, typing: true })
  assert.equal((await typing).typing, true)
  const delivery = event(bobSocket, 'message:new')
  const notification = event(bobSocket, 'notifications:changed')
  const sent = await aliceSocket.timeout(3000).emitWithAck('message:send', input)
  assert.equal(sent.ok, true, JSON.stringify(sent))
  assert.equal(sent.data.senderId, alice.id)
  assert.equal((await delivery).id, sent.data.id)
  await notification
  assert.equal((await aliceSocket.timeout(2000).emitWithAck('message:send', input)).data.id, sent.data.id)
  assert.equal((await request(path + '/messages', { user: bob })).data.length, 1)
  assert.equal((await request('/conversations', { user: bob })).meta.unread, 1)
  const receipt = event(aliceSocket, 'message:read')
  await request(path + '/read', { method: 'PATCH', user: bob, body: { through: sent.data.id }, expected: 204 })
  assert.equal((await receipt).through, sent.data.id)
  assert.equal((await request('/conversations', { user: bob })).meta.unread, 0)

  const otherTab = await connect(bob)
  bobSocket.disconnect()
  assert.equal((await request(path, { user: alice })).data.online, true)
  const offline = event(aliceSocket, 'presence:changed', (event) => event.username === 'bob' && !event.online)
  otherTab.disconnect()
  await offline
  const online = event(aliceSocket, 'presence:changed', (event) => event.username === 'bob' && event.online)
  const reconnected = await connect(bob)
  await online
  assert.equal((await request(path + '/messages', { user: bob })).data[0].body, input.body)
  const revoked = event(reconnected, 'disconnect')
  await request('/auth/logout', { method: 'POST', user: bob, expected: 204 })
  assert.equal(await revoked, 'io server disconnect')
  await request(path + '/messages', { user: bob, expected: 401 })
  bob.cookie = (await request('/auth/login', { method: 'POST', body: { email: bob.email, password } })).cookie
})

test('notification history, duplicate prevention, read flags and navigation identifiers', async () => {
  const result = await request('/notifications', { user: bob })
  const related = result.data.filter((item) => item.type === 'message')
  assert.equal(related.length, 1)
  assert.equal(related[0].conversationId, conversation.id)
  assert.ok(related[0].createdAt)
  assert.ok(result.meta.unread > 0)
  await request('/notifications/' + related[0].id + '/read', { method: 'PATCH', user: outsider, expected: 404 })
  const updated = await request('/notifications/' + related[0].id + '/read', { method: 'PATCH', user: bob })
  assert.equal(updated.data.read, true)
  await request('/notifications/read-all', { method: 'PATCH', user: bob, expected: 204 })
  assert.equal((await request('/notifications', { user: bob })).meta.unread, 0)
})

test('data and messages survive an API restart', async () => {
  await stop()
  await start()
  const past = await request('/conversations/' + conversation.id + '/messages', { user: bob })
  assert.equal(past.data[0].body, 'Hello from Alice')
  assert.ok(past.data[0].readAt)
  assert.equal((await request('/posts/' + post.id)).data.body, 'Updated to #Education')
  await request('/posts/' + post.id, { method: 'DELETE', user: alice, expected: 204 })
  assert.equal(await dbClient.db().collection('comments').countDocuments(), 0)
  assert.equal(await dbClient.db().collection('votes').countDocuments(), 0)
  assert.equal(await dbClient.db().collection('bookmarks').countDocuments(), 0)
})

test('SQLite snapshot, every mapped collection, stable IDs, verified relationships and legacy login', async () => {
  const fixture = join(uploadDir, 'legacy.sqlite3')
  const backups = join(uploadDir, 'backups')
  const sqlite = new DatabaseSync(fixture)
  try {
    const hash = await bcrypt.hash(password, 10)
    sqlite.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, email TEXT, password_hash TEXT, created_at TEXT);
      CREATE TABLE communities (id INTEGER PRIMARY KEY, owner_id INTEGER, name TEXT, title TEXT, description TEXT);
      CREATE TABLE posts (id INTEGER PRIMARY KEY, author_id INTEGER, community_id INTEGER, title TEXT, body TEXT, created_at TEXT);
      CREATE TABLE comments (id INTEGER PRIMARY KEY, author_id INTEGER, post_id INTEGER, parent_comment_id INTEGER, body TEXT);
      CREATE TABLE community_members (community_id INTEGER, user_id INTEGER);
      CREATE TABLE follows (follower_id INTEGER, followed_id INTEGER);
      CREATE TABLE post_votes (post_id INTEGER, user_id INTEGER, value INTEGER);
      CREATE TABLE bookmarks (post_id INTEGER, user_id INTEGER);
      CREATE TABLE sessions (id INTEGER PRIMARY KEY, user_id INTEGER, expires_at TEXT);
      CREATE TABLE conversations (id INTEGER PRIMARY KEY, user1_id INTEGER, user2_id INTEGER);
      CREATE TABLE messages (id INTEGER PRIMARY KEY, conversation_id INTEGER, sender_id INTEGER, body TEXT, read INTEGER);
      CREATE TABLE notifications (id INTEGER PRIMARY KEY, user_id INTEGER, actor_id INTEGER, post_id INTEGER, type TEXT, title TEXT, read INTEGER);
      INSERT INTO communities VALUES (10, 1, 'legacy_space', 'Legacy Space', 'A discussion Space from SQLite');
      INSERT INTO posts VALUES (20, 1, 10, 'A legacy project', 'Legacy #Science discussion', '2026-01-01 10:00:00');
      INSERT INTO comments VALUES (30, 2, 20, NULL, 'A legacy comment'), (31, 1, 20, 30, 'A legacy reply');
      INSERT INTO community_members VALUES (10, 1), (10, 2);
      INSERT INTO follows VALUES (2, 1);
      INSERT INTO post_votes VALUES (20, 2, 1);
      INSERT INTO bookmarks VALUES (20, 2);
      INSERT INTO sessions VALUES (40, 1, '2099-01-01T00:00:00Z');
      INSERT INTO conversations VALUES (50, 1, 2);
      INSERT INTO messages VALUES (60, 50, 2, 'A legacy private message', 1);
      INSERT INTO notifications VALUES (70, 1, 2, 20, 'comment', 'Legacy notification', 0);
    `)
    const add = sqlite.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?)')
    add.run(1, 'legacy_owner', 'legacy_owner@example.test', hash, '2025-06-01T00:00:00Z')
    add.run(2, 'legacy_member', 'legacy_member@example.test', hash, '2025-07-01T00:00:00Z')
  } finally {
    sqlite.close()
  }
  const dry = await migrateSqlite(fixture, backups, { dryRun: true })
  assert.equal(dry.counts.users.source, 2)
  assert.equal(await dbClient.db().collection('users').countDocuments({ legacyId: '1' }), 0)
  const first = await migrateSqlite(fixture, backups, { mongoUri: mongoUri.href })
  const second = await migrateSqlite(fixture, backups, { mongoUri: mongoUri.href })
  assert.deepEqual(first.counts, second.counts)
  assert.notEqual(first.backup, second.backup)
  const restored = new DatabaseSync(first.backup, { readOnly: true })
  try {
    assert.equal(restored.prepare('SELECT COUNT(*) AS total FROM users').get().total, 2)
  } finally {
    restored.close()
  }
  assert.equal(first.counts.memberships.source, 2)
  assert.equal(first.counts.memberships.destination, 1)
  assert.equal(first.counts.memberships.implicit, 1)
  assert.equal(await dbClient.db().collection('users').countDocuments({ legacyId: '1' }), 1)
  const auth = await request('/auth/login', { method: 'POST', body: { email: 'legacy_owner@example.test', password } })
  const user = { cookie: auth.cookie }
  assert.equal(auth.data.id, '1')
  assert.equal(auth.data.createdAt, '2025-06-01T00:00:00.000Z')
  assert.equal((await request('/posts/20', { user })).data.communityId, '10')
  assert.equal((await request('/posts/20/comments', { user })).data.find((item) => item.id === '31').parentCommentId, '30')
  const list = await request('/conversations', { user })
  assert.equal(list.data[0].lastMessage.body, 'A legacy private message')
  assert.equal((await request('/notifications', { user })).data[0].postId, '20')
})

test('configured browser origins, input shapes, and registration rate limits', async () => {
  const allowed = 'http://localhost:5173'
  const unknown = 'http://different-origin.example.test'
  const health = await fetch(base + '/api/health', { headers: { Origin: allowed } })
  assert.equal(health.headers.get('access-control-allow-origin'), allowed)
  assert.equal(health.headers.get('access-control-allow-credentials'), 'true')
  const denied = await fetch(base + '/api/health', { headers: { Origin: unknown } })
  assert.equal(denied.headers.get('access-control-allow-origin'), null)
  await request('/auth/logout', { method: 'POST', user: alice, headers: { Origin: unknown }, expected: 403 })
  assert.equal((await request('/auth/me', { user: alice })).data.id, alice.id)
  const handshake = await fetch(base + '/socket.io/?EIO=4&transport=polling', { headers: { Origin: unknown } })
  assert.equal(handshake.status, 403)
  await request('/auth/login', { method: 'POST', body: { email: { username: 'alice' }, password }, expected: 400 })
  await request('/conversations', { method: 'POST', user: alice, body: { userId: { username: 'bob' } }, expected: 400 })
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await request('/auth/register', { method: 'POST', body: { email: 'invalid', password }, expected: 400 })
  }
  const limited = await request('/auth/register', { method: 'POST', body: { email: 'invalid', password }, expected: 429 })
  assert.equal(limited.error.code, 'RATE_LIMITED')
})
