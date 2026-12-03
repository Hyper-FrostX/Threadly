import mongoose from 'mongoose'
import { httpError } from './httpError.js'

export const publicId = (record) => record.legacyId || String(record._id)
export const sameId = (first, second) => first != null && second != null && String(first) === String(second)

export function identifier(value, alias) {
  const alternatives = [{ legacyId: value }]
  if (mongoose.isObjectIdOrHexString(value)) alternatives.push({ _id: value })
  if (alias) alternatives.push({ [alias]: String(value).toLowerCase() })
  return { $or: alternatives }
}

export async function requireRecord(query, code, message) {
  const record = await query
  if (!record) throw httpError(404, code, message)
  return record
}

export async function ensureOnce(Model, match, fields = {}) {
  try {
    const now = new Date()
    return await Model.updateOne(match, { $setOnInsert: { createdAt: now, updatedAt: now, ...fields } }, { upsert: true, timestamps: false })
  } catch (error) {
    if (error.code !== 11000 || !await Model.exists(match)) throw error
    return { upsertedCount: 0 }
  }
}
