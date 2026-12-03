import mongoose from 'mongoose'
import * as models from '../models/index.js'
import { env } from './env.js'

export async function connectDatabase(uri = env.mongoUri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
  await Promise.all(Object.values(models).map((model) => model.init()))
}
