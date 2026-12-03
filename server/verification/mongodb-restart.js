import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import mongoose from 'mongoose'
import { io } from 'socket.io-client'
import '../config/env.js'

const localhost = '127.0.0.1'

async function freePort() {
  const listener = createServer()
  listener.listen(0, localhost)
  await once(listener, 'listening')
  const { port } = listener.address()
  await new Promise((complete) => listener.close(complete))
  return port
}

async function ready(name, probe, logs = () => '') {
  const deadline = Date.now() + 20_000
  do {
    try {
      const ready = await probe()
      if (ready) return ready
    } catch {
      // Listener and driver connections may be unavailable during a restart.
    }
    await delay(150)
  } while (Date.now() < deadline)
  throw new Error(name + ' did not come up.\n' + logs())
}

function nextConnection(connection) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      connection.off('connect', onConnect)
      reject(new Error('Socket failed to connect.'))
    }, 15000)
    const onConnect = () => { clearTimeout(timer); resolve(connection.id) }
    connection.once('connect', onConnect)
  })
}

test('Socket.IO and MongoDB retain private message history when both services restart', { timeout: 95000 }, async (t) => {
  const parent = resolve(process.env.SOCIALECHO_TEST_TEMP || tmpdir())
  await mkdir(parent, { recursive: true })
  const workspace = await mkdtemp(join(parent, 'socialecho-mongo-restart-'))
  const dataPath = join(workspace, 'data')
  await mkdir(dataPath)
  const mongoPort = await freePort()
  const apiPort = await freePort()
  const mongoUri = 'mongodb://' + localhost + ':' + mongoPort + '/socialecho_restart'
  const base = 'http://' + localhost + ':' + apiPort
  const mongoExe = process.env.SOCIALECHO_TEST_MONGOD_EXE || process.env.MONGOD_EXE || 'mongod'
  const secret = randomUUID() + randomUUID()
  let mongo, api, sender, receiver

  function connectedClient() {
    return new mongoose.mongo.MongoClient(mongoUri, {
      directConnection: true, serverSelectionTimeoutMS: 1000, connectTimeoutMS: 800,
    })
  }

  function launch(name, executable, args, options = {}) {
    const child = spawn(executable, args, { windowsHide: true, ...options })
    let error
    let logs = ''
    child.on('error', (failure) => { error = failure })
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { logs = (logs + chunk).slice(-6000) })
    return { child, error: () => error, logs: () => name + ': ' + (error?.message || '') + '\n' + logs }
  }

  async function stopApi() {
    if (!api?.child.pid || api.child.exitCode !== null || api.child.signalCode !== null) return
    const exited = once(api.child, 'exit')
    api.child.kill()
    await exited
  }

  async function stopMongo() {
    if (!mongo?.child.pid || mongo.child.exitCode !== null || mongo.child.signalCode !== null) return
    const client = connectedClient()
    try {
      const admin = client.db('admin')
      const status = await admin.command({ serverStatus: 1 })
      assert.equal(status.pid, mongo.child.pid, 'The port must belong to the isolated test MongoDB')
      await assert.rejects(admin.command({ shutdown: 1, timeoutSecs: 1 }, { timeoutMS: 8000 }),
        (error) => error instanceof mongoose.mongo.MongoNetworkError)
    } finally {
      await client.close()
    }
    await ready('Clean MongoDB shutdown', () => mongo.child.exitCode !== null, mongo.logs)
    assert.equal(mongo.child.exitCode, 0, mongo.logs())
  }

  t.after(async () => {
    sender?.disconnect()
    receiver?.disconnect()
    try {
      await stopApi()
      await stopMongo()
    } finally {
      // A failed shutdown retains the test data directory for diagnosis.
      if ((!mongo?.child.pid || mongo.child.exitCode !== null) && dirname(workspace) === parent) {
        await rm(workspace, { recursive: true, force: true })
      }
    }
  })

  async function mongoStart() {
    mongo = launch('MongoDB', mongoExe, ['--dbpath', dataPath, '--port', String(mongoPort),
      '--bind_ip', localhost, '--logpath', join(workspace, 'mongod.log'), '--logappend'])
    await ready('Isolated MongoDB', async () => {
      const client = connectedClient()
      try {
        return (await client.db('admin').command({ serverStatus: 1 })).pid === mongo.child.pid
      } finally {
        await client.close()
      }
    }, mongo.logs)
  }

  async function apiStart() {
    api = launch('API', process.execPath, ['index.js'], {
      cwd: new URL('../', import.meta.url),
      env: { ...process.env, PORT: String(apiPort), HOST: localhost, MONGO_URI: mongoUri, UPLOAD_DIR: join(workspace, 'uploads'),
        NODE_ENV: 'test', JWT_SECRET: secret, JWT_EXPIRES_IN: '7d' },
    })
    await ready('API', async () => api.child.pid && (await fetch(base + '/api/health')).ok, api.logs)
  }

  async function register(username) {
    const response = await fetch(base + '/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email: username + '@example.test', password: 'Local restart test password!' }),
    })
    assert.equal(response.status, 201)
    return { id: (await response.json()).data.id, cookie: response.headers.get('set-cookie').split(';')[0] }
  }

  await mongoStart()
  await apiStart()
  const alice = await register('restart_alice')
  const bob = await register('restart_bob')
  const start = await fetch(base + '/api/conversations', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: alice.cookie }, body: JSON.stringify({ userId: bob.id }),
  })
  assert.equal(start.status, 201)
  const conversationId = (await start.json()).data.id
  sender = io(base, { autoConnect: false, extraHeaders: { Cookie: alice.cookie }, reconnectionDelay: 150, reconnectionDelayMax: 500 })
  receiver = io(base, { autoConnect: false, extraHeaders: { Cookie: bob.cookie }, reconnectionDelay: 150, reconnectionDelayMax: 500 })
  const firstConnection = nextConnection(sender)
  const secondConnection = nextConnection(receiver)
  sender.connect()
  receiver.connect()
  const [oldSender, oldReceiver] = await Promise.all([firstConnection, secondConnection])
  const command = { conversationId, clientId: randomUUID(), body: 'A message that must persist.' }
  const delivered = once(receiver, 'message:new', { signal: AbortSignal.timeout(6000) })
  const initial = await sender.timeout(5000).emitWithAck('message:send', command)
  assert.equal(initial.ok, true)
  assert.equal((await delivered)[0].id, initial.data.id)
  const path = base + '/api/conversations/' + conversationId
  const marked = await fetch(path + '/read', { method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: bob.cookie }, body: JSON.stringify({ through: initial.data.id }) })
  assert.equal(marked.status, 204)

  await stopMongo()
  await ready('API reports MongoDB unavailable', async () => (await fetch(base + '/api/health')).status === 503)
  await mongoStart()
  await ready('API reconnected to MongoDB', async () => (await fetch(base + '/api/health')).ok)

  const beforeRestart = await fetch(path + '/messages', { headers: { Cookie: bob.cookie } })
  assert.equal(beforeRestart.status, 200)
  const restored = (await beforeRestart.json()).data
  assert.deepEqual(restored.map((message) => message.id), [initial.data.id])
  assert.ok(restored[0].readAt)
  assert.equal(restored[0].body, command.body)

  const rejoined = Promise.all([nextConnection(sender), nextConnection(receiver)])
  await stopApi()
  await apiStart()
  const [newSender, newReceiver] = await rejoined
  assert.notEqual(oldSender, newSender)
  assert.notEqual(oldReceiver, newReceiver)
  const retry = await sender.timeout(5000).emitWithAck('message:send', command)
  assert.equal(retry.ok && retry.data.id, initial.data.id)
  const incoming = once(receiver, 'message:new', { signal: AbortSignal.timeout(6000) })
  const next = await sender.timeout(5000).emitWithAck('message:send', { ...command, clientId: randomUUID(), body: 'Sent after both restarts.' })
  assert.equal(next.ok, true)
  assert.equal((await incoming)[0].id, next.data.id)
  const history = await fetch(path + '/messages', { headers: { Cookie: bob.cookie } })
  assert.equal(history.status, 200)
  assert.deepEqual((await history.json()).data.map((message) => message.id), [initial.data.id, next.data.id])
})
