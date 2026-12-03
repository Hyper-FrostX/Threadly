import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, dirname } from 'node:path'
import mongoose from 'mongoose'

const run = process.argv[2]
if (!/^[a-f0-9]{32}$/.test(run || '')) throw new Error('A generated browser test run ID is required.')

const database = 'socialecho_browser_' + run
const target = resolve(tmpdir(), database)
if (dirname(target) !== resolve(tmpdir())) throw new Error('The browser test upload path is outside the temporary directory.')
const base = new URL(process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017')
base.pathname = '/' + database
const client = new mongoose.mongo.MongoClient(base.href, { serverSelectionTimeoutMS: 5000 })
try {
  await client.connect()
  await client.db(database).dropDatabase()
} finally {
  await client.close()
  await rm(target, { recursive: true, force: true })
}
