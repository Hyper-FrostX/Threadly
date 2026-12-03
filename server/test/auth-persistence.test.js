import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import mongoose from 'mongoose'

test('account, profile, and authenticated session persist across API processes', async (t) => {
  const database = new URL(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017')
  database.pathname = '/socialecho_auth_' + randomUUID().replaceAll('-', '')
  const parent = resolve(tmpdir())
  const uploads = await mkdtemp(join(parent, 'socialecho-auth-'))
  const client = new mongoose.mongo.MongoClient(database.href, { serverSelectionTimeoutMS: 4000 })
  const secret = randomUUID() + randomUUID()
  let child, base, cookie

  async function stop() {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const closed = once(child, 'exit')
      child.kill()
      await closed
    }
  }

  t.after(async () => {
    await stop()
    try {
      await client.db().dropDatabase()
    } finally {
      await client.close()
      if (dirname(uploads) === parent) await rm(uploads, { recursive: true, force: true })
    }
  })

  async function start() {
    child = spawn(process.execPath, ['index.js'], {
      cwd: new URL('../', import.meta.url), windowsHide: true,
      env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: '0', MONGO_URI: database.href, JWT_SECRET: secret,
        JWT_EXPIRES_IN: '7d', UPLOAD_DIR: uploads },
    })
    base = await new Promise((resolve, reject) => {
      let log = ''
      const timer = setTimeout(() => reject(new Error(log || 'API start timed out.')), 12000)
      child.stdout.on('data', (chunk) => {
        log += chunk
        const url = /listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(log)?.[1]
        if (url) { clearTimeout(timer); resolve(url) }
      })
      child.stderr.on('data', (chunk) => { log += chunk })
      child.once('error', (error) => { clearTimeout(timer); reject(error) })
      child.once('exit', () => { clearTimeout(timer); reject(new Error(log)) })
    })
  }

  async function request(path, method, body) {
    return fetch(base + '/api' + path, { method, headers: {
      ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}),
    }, body: body ? JSON.stringify(body) : undefined })
  }

  await client.connect()
  await start()
  const account = { username: 'persistent_account', email: 'persistent@example.test', password: 'A temporary test password!' }
  const registered = await request('/auth/register', 'POST', account)
  assert.equal(registered.status, 201)
  cookie = registered.headers.get('set-cookie').split(';')[0]
  const edited = await request('/users/profile', 'PUT', {
    displayName: 'Persistent Account', bio: 'Remember this bio.', location: 'Test City',
    avatarUrl: 'https://example.test/avatar.png', coverUrl: 'https://example.test/cover.png',
  })
  assert.equal(edited.status, 200)
  assert.equal((await edited.json()).data.email, undefined)

  await stop()
  await start()
  const me = (await (await request('/auth/me', 'GET')).json()).data
  assert.equal(me.email, account.email)
  assert.equal(me.bio, 'Remember this bio.')
  assert.equal(me.avatar, 'https://example.test/avatar.png')
  assert.equal(me.coverUrl, 'https://example.test/cover.png')
  assert.equal(me.passwordHash, undefined)
  const publicAccount = (await (await request('/users/' + account.username, 'GET')).json()).data
  assert.equal(publicAccount.email, undefined)
  assert.equal(publicAccount.displayName, 'Persistent Account')
  assert.equal(publicAccount.location, 'Test City')
  assert.equal((await request('/auth/logout', 'POST')).status, 204)
  assert.equal((await request('/auth/me', 'GET')).status, 401)
  const login = await request('/auth/login', 'POST', { identity: account.username.toUpperCase(), password: account.password })
  assert.equal(login.status, 200)
  assert.equal((await login.json()).data.username, account.username)
})
