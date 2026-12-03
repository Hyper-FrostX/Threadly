import { httpError } from './httpError.js'

export function textField(value, label, min, max) {
  if (typeof value === 'string') {
    const text = value.trim()
    if (text.length >= min && text.length <= max) return text
  }
  const message = min ? label + ' must be between ' + min + ' and ' + max + ' characters.' : label + ' must be at most ' + max + ' characters.'
  throw httpError(400, 'VALIDATION_ERROR', message)
}

export function named(value, label) {
  const name = textField(value, label, 3, 32).toLowerCase()
  if (!/^[a-z0-9_]+$/.test(name)) throw httpError(400, 'VALIDATION_ERROR', label + ' can contain letters, numbers and underscores.')
  return name
}

export function selectFields(input, fields) {
  return Object.fromEntries(fields.filter(([field]) => input[field] !== undefined).map(
    ([field, label, min, max]) => [field, textField(input[field], label, min, max)],
  ))
}

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
