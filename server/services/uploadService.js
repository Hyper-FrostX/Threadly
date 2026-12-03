import { randomUUID } from 'node:crypto'
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import multer from 'multer'
import sharp from 'sharp'
import { env } from '../config/env.js'
import { Post } from '../models/index.js'
import { httpError } from '../utils/httpError.js'

const formats = new Map([['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp']])
const validName = /^[a-f0-9-]{36}\.webp$/

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 8, fieldSize: 16 * 1024, parts: 9 },
  fileFilter: (_req, file, callback) => {
    if (![...formats.values()].includes(file.mimetype)) return callback(httpError(400, 'INVALID_UPLOAD', 'Choose a JPEG, PNG or WebP image.'))
    callback(null, true)
  },
}).single('image')

export async function saveImage(file) {
  let output
  try {
    const image = sharp(file.buffer, { failOn: 'warning', limitInputPixels: 25_000_000 })
    const metadata = await image.metadata()
    if (formats.get(metadata.format) !== file.mimetype || (metadata.pages ?? 1) > 1) throw new Error('Image format')
    output = await image.rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer({ resolveWithObject: true })
  } catch {
    throw httpError(400, 'INVALID_UPLOAD', 'Choose a valid, still JPEG, PNG or WebP image.')
  }
  const name = randomUUID() + '.webp'
  await mkdir(env.uploadDir, { recursive: true })
  try {
    await writeFile(resolve(env.uploadDir, name), output.data, { flag: 'wx' })
  } catch (error) {
    if (error.code !== 'EEXIST') await removeImage(name)
    throw error
  }
  return { name, width: output.info.width, height: output.info.height, bytes: output.data.length }
}

export async function removeImage(name) {
  if (!name || !validName.test(name)) return
  try {
    await unlink(resolve(env.uploadDir, name))
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not remove upload', error.code || error.name)
  }
}

export async function serveImage(req, res, next) {
  const { name } = req.params
  if (!validName.test(name) || !await Post.exists({ 'image.name': name, deletedAt: null })) {
    throw httpError(404, 'IMAGE_NOT_FOUND', 'Image not found.')
  }
  res.type('webp').sendFile(resolve(env.uploadDir, name), { cacheControl: true, maxAge: 300_000 }, (error) => {
    if (error) next(error)
  })
}

export async function removeOrphanedImages() {
  await mkdir(env.uploadDir, { recursive: true })
  const used = new Set(await Post.distinct('image.name', { deletedAt: null }))
  const names = await readdir(env.uploadDir)
  await Promise.all(names.filter((name) => !used.has(name)).map(removeImage))
}
