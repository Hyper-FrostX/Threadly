import { createServer } from 'node:http'
import mongoose from 'mongoose'
import app from './app.js'
import { connectDatabase } from './config/database.js'
import { env } from './config/env.js'
import { resumePostCleanup } from './services/postService.js'
import { removeOrphanedImages } from './services/uploadService.js'
import { attachSockets } from './socket.js'

async function start() {
  if (Buffer.byteLength(env.jwtSecret) < 32 || env.jwtSecret.startsWith('change_this') || env.jwtSecret.startsWith('replace_')) {
    throw new Error('Set JWT_SECRET to a generated random value of at least 32 bytes.')
  }
  await connectDatabase()
  await resumePostCleanup()
  await removeOrphanedImages()

  const server = createServer(app)
  const io = attachSockets(server)
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(env.port, env.host, resolve)
  })
  console.log('SocialEcho API listening at http://' + env.host + ':' + server.address().port + ' (MongoDB connected)')
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await io.close()
      await mongoose.disconnect()
    })
  }
}

try {
  await start()
} catch (error) {
  console.error('SocialEcho startup failed.', error.name === 'MongoServerSelectionError' || error.name === 'MongooseServerSelectionError'
    ? 'Check that MongoDB is running and MONGO_URI is correct.'
    : (error.code ? error.code : error.message))
  await mongoose.disconnect()
  process.exitCode = 1
}
