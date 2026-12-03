import { readFileSync } from 'node:fs'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import { env } from '../config/env.js'

const loopback = ['localhost', '127.0.0.1']
const port = (url) => Number(url.port || 80)
const mongoPort = () => {
  const local = /^mongodb:\/\/(?:[^@/]+@)?(?:127\.0\.0\.1|localhost)(?::(\d+))?(?:[/?]|$)/i.exec(env.mongoUri)
  if (!local) return null
  const result = Number(local[1] || 27017)
  if (result < 1 || result > 65535) throw new Error('Set a valid local MongoDB port.')
  return result
}

function settings() {
  const browser = new URL(env.clientUrls[0])
  if (browser.protocol !== 'http:' || !loopback.includes(browser.hostname) || browser.href !== browser.origin + '/') {
    throw new Error('Set the first CLIENT_URL to a local HTTP origin, such as http://localhost:5173.')
  }
  let clientEnv = {}
  try {
    clientEnv = dotenv.parse(readFileSync(new URL('../../client/.env', import.meta.url)))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const endpoint = new URL(process.env.VITE_API_URL || clientEnv.VITE_API_URL || 'http://' + browser.hostname + ':' + env.port + '/api')
  if (endpoint.protocol !== 'http:' || endpoint.hostname !== browser.hostname ||
      !['/api', '/api/'].includes(endpoint.pathname) || port(endpoint) !== env.port ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
      ![endpoint.hostname, '0.0.0.0', '::'].includes(env.host)) {
    throw new Error('Use matching loopback addresses in HOST, CLIENT_URL and VITE_API_URL, and match the API port to PORT.')
  }
  return {
    browser: browser.origin, browserHost: browser.hostname, browserPort: port(browser),
    api: endpoint.origin + '/api', apiHost: endpoint.hostname, apiPort: env.port, mongoPort: mongoPort(),
    mongoExe: process.env.MONGOD_EXE || '', mongoData: process.env.MONGODB_DATA_DIR || '', mongoLog: process.env.MONGODB_LOG_PATH || '',
  }
}

async function databaseCommand(mode, expectedPid) {
  const client = new mongoose.mongo.MongoClient(env.mongoUri, { serverSelectionTimeoutMS: 1500, connectTimeoutMS: 1000 })
  try {
    await client.connect()
    if (mode === 'ping') {
      await client.db().command({ ping: 1 }, { timeoutMS: 1500 })
      return
    }

    const admin = client.db('admin')
    const info = await admin.command({ serverStatus: 1 }, { timeoutMS: 2000 })
    const executable = info.process?.split(/[\\/]/).at(-1)
    if (!mongoPort() || Number(info.pid) !== expectedPid || !/^mongod(?:\.exe)?$/i.test(executable || '')) {
      throw new Error('The configured MongoDB endpoint does not match the managed local process.')
    }
    try {
      await admin.command({ shutdown: 1, timeoutSecs: 5 }, { timeoutMS: 12000 })
    } catch (error) {
      if (!(error instanceof mongoose.mongo.MongoNetworkError)) throw error
      // MongoDB closes the connection during shutdown. PowerShell verifies that the PID exits.
    }
  } finally {
    await client.close()
  }
}

const [mode, pid] = process.argv.slice(2)
try {
  if (mode === 'settings') console.log(JSON.stringify(settings()))
  else if (mode === 'ping') await databaseCommand(mode)
  else if (mode === 'shutdown' && /^[1-9]\d*$/.test(pid || '')) await databaseCommand(mode, Number(pid))
  else throw new Error('Invalid launcher request.')
} catch (error) {
  if (mode !== 'ping') {
    console.error(mode === 'settings' && error instanceof TypeError ? 'Check the local URLs in your environment files.'
      : error instanceof mongoose.mongo.MongoError ? 'MongoDB could not be shut down safely.' : error.message)
  }
  process.exitCode = 1
}
