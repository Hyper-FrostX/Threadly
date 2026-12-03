import mongoose from 'mongoose'

export async function getHealth(_req, res) {
  let connected = false
  if (mongoose.connection.readyState === 1) {
    try {
      await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2000 })
      connected = true
    } catch {
      connected = false
    }
  }
  return res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'unavailable', service: 'socialecho-api',
    database: connected ? 'connected' : 'unavailable', timestamp: new Date().toISOString(),
  })
}
