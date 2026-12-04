import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'

const execute = promisify(execFile)
const databaseUrl = new URL(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017')
const localHosts = ['localhost', '127.0.0.1', '[::1]']
const canSeed = localHosts.includes(databaseUrl.hostname.toLowerCase())
const serverDirectory = fileURLToPath(new URL('../', import.meta.url))

async function seed(uri, nodeEnv = 'development') {
  return execute(process.execPath, ['scripts/seed-demo.js'], {
    cwd: serverDirectory,
    env: { ...process.env, NODE_ENV: nodeEnv, MONGO_URI: uri, DEMO_PASSWORD: 'Seed test password 2026!' },
  })
}

test('demo seed is local-only, idempotent, and preserves existing records', {
  skip: canSeed ? false : 'The demo seeder only supports local MongoDB.',
}, async () => {
  databaseUrl.pathname = '/socialecho_seed_' + randomUUID().replaceAll('-', '')
  const uri = databaseUrl.href
  const client = new mongoose.mongo.MongoClient(uri)
  await client.connect()

  try {
    await seed(uri)
    const database = client.db()
    const accounts = database.collection('users')
    const posts = database.collection('posts')
    assert.equal(await accounts.countDocuments(), 3)
    assert.equal(await database.collection('communities').countDocuments(), 3)
    assert.equal(await posts.countDocuments(), 6)
    assert.equal(await database.collection('comments').countDocuments(), 6)
    assert.equal(await database.collection('conversations').countDocuments(), 3)
    assert.equal(await database.collection('messages').countDocuments(), 6)

    const shrinivas = await accounts.findOne({ username: 'shrinivas' })
    assert.ok(await bcrypt.compare('Seed test password 2026!', shrinivas.passwordHash))
    await accounts.updateOne({ _id: shrinivas._id }, { $set: { displayName: 'Edited profile' } })
    await posts.updateOne({ legacyId: 'demo-post-project-roadmap' }, { $set: { body: 'Edited post' } })

    await seed(uri)
    assert.equal(await accounts.countDocuments(), 3)
    assert.equal(await database.collection('communities').countDocuments(), 3)
    assert.equal(await posts.countDocuments(), 6)
    assert.equal((await accounts.findOne({ username: 'shrinivas' })).displayName, 'Edited profile')
    assert.equal((await posts.findOne({ legacyId: 'demo-post-project-roadmap' })).body, 'Edited post')

    await assert.rejects(seed(uri, 'production'), /Demo seeding is only allowed/)
  } finally {
    await client.db().dropDatabase()
    await client.close()
  }
})
