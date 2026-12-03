import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { corsOptions } from './config/cors.js'
import { env } from './config/env.js'
import { errorHandler } from './middleware/errorHandler.js'
import { notFound } from './middleware/notFound.js'
import { httpError } from './utils/httpError.js'
import apiRouter from './routes/index.js'

const app = express()
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, strictTransportSecurity: env.nodeEnv === 'production' ? undefined : false }))
app.use(cors(corsOptions))
app.use((req, _res, next) => {
  const origin = req.get('Origin')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && !env.clientUrls.includes(origin)) {
    return next(httpError(403, 'ORIGIN_NOT_ALLOWED', 'This origin cannot modify SocialEcho data.'))
  }
  next()
})
app.use(express.json({ limit: '64kb' }))
app.use('/api', apiRouter)
app.use(notFound)
app.use(errorHandler)
export default app
