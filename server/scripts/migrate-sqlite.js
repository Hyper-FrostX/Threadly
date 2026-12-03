import { createHash, randomUUID } from 'node:crypto'
import { mkdir, realpath, stat } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import mongoose from 'mongoose'
import * as models from '../models/index.js'
import { connectDatabase } from '../config/database.js'
import { hashtags } from '../services/contentService.js'

const aliases = {
  users: ['users'],
  communities: ['communities', 'spaces'],
  posts: ['posts'],
  comments: ['comments'],
  memberships: ['memberships', 'community_memberships', 'community_members'],
  follows: ['follows', 'follow_relationships'],
  votes: ['votes', 'post_votes'],
  commentVotes: ['comment_votes'],
  bookmarks: ['bookmarks'],
  sessions: ['sessions', 'auth_sessions'],
  conversations: ['conversations'],
  messages: ['messages'],
  notifications: ['notifications'],
}
const modelByTable = {
  users: models.User, communities: models.Community, posts: models.Post, comments: models.Comment,
  memberships: models.Membership, follows: models.Follow, votes: models.Vote, commentVotes: models.CommentVote, bookmarks: models.Bookmark,
  sessions: models.Session, conversations: models.Conversation, messages: models.Message, notifications: models.Notification,
}
const field = (row, ...names) => names.map((name) => row[name]).find((value) => value !== undefined && value !== null)
const key = (row) => String(field(row, 'id', 'legacyId'))
const bool = (value) => value === true || value === 1 || value === 1n || value === '1' || value === 'true'
const quote = (name) => '"' + name.replaceAll('"', '""') + '"'
const asId = (table, value) => new mongoose.Types.ObjectId(createHash('sha256').update('socialecho-sqlite:' + table + ':' + value).digest('hex').slice(0, 24))

function date(value, fallback) {
  if (value === undefined) return fallback
  if (typeof value === 'number' || typeof value === 'bigint' || /^\d{10,13}$/.test(value)) {
    const timestamp = Number(value)
    return new Date(timestamp < 1e12 ? timestamp * 1000 : timestamp)
  }
  const text = String(value)
  return new Date(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text) ? text.replace(' ', 'T') + 'Z' : text)
}

async function verifiedSnapshot(sourceFile, backupDir) {
  const sourceName = await realpath(sourceFile)
  if (!(await stat(sourceName)).isFile()) throw new Error('The SQLite source must be a file.')
  await mkdir(backupDir, { recursive: true })
  const destination = resolve(backupDir, basename(sourceName) + '.' + randomUUID() + '.sqlite3')
  const source = new DatabaseSync(sourceName, { readOnly: true })
  try {
    await backup(source, destination)
  } finally {
    source.close()
  }
  const snapshot = new DatabaseSync(destination, { readOnly: true })
  try {
    const integrity = snapshot.prepare('PRAGMA integrity_check').all()
    if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') throw new Error('SQLite backup failed integrity verification.')
    if (snapshot.prepare('PRAGMA foreign_key_check').get()) throw new Error('SQLite contains foreign-key violations. Backup retained at ' + destination)
    return { snapshot, destination }
  } catch (error) {
    snapshot.close()
    throw error
  }
}

function readRows(snapshot) {
  const names = snapshot.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((row) => row.name)
  const known = new Set(Object.values(aliases).flat())
  known.add('metadata')
  const unexpected = names.filter((name) => !known.has(name) && snapshot.prepare('SELECT 1 FROM ' + quote(name) + ' LIMIT 1').get())
  if (unexpected.length) throw new Error('Unsupported tables contain records: ' + unexpected.join(', '))
  const rows = {}
  for (const [table, choices] of Object.entries(aliases)) {
    const present = choices.filter((name) => names.includes(name))
    if (present.length > 1) throw new Error('Ambiguous SQLite tables for ' + table)
    if (!present.length) {
      rows[table] = []
      continue
    }
    const select = snapshot.prepare('SELECT * FROM ' + quote(present[0]))
    select.setReadBigInts(true)
    rows[table] = select.all()
  }
  if (!names.includes('users')) throw new Error('The SQLite source has no users table.')
  return rows
}

const hashFormat = /^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/

function convert(rows) {
  const ids = Object.fromEntries(['users', 'communities', 'posts', 'comments', 'conversations'].map((table) => {
    const values = rows[table].map(key)
    if (values.includes('undefined') || new Set(values).size !== values.length) throw new Error('Unusable identifiers in ' + table)
    return [table, new Set(values)]
  }))
  function ref(table, value, optional = false) {
    if (optional && value === undefined) return undefined
    if (!ids[table].has(String(value))) throw new Error('Missing referenced ' + table + ' record.')
    return asId(table, value)
  }
  const user = (row, ...fields) => ref('users', field(row, ...fields))
  const space = (row) => ref('communities', field(row, 'community_id', 'communityId', 'space_id', 'spaceId'))
  const post = (row) => ref('posts', field(row, 'post_id', 'postId'))
  const author = (row) => user(row, 'author_id', 'authorId', 'user_id', 'userId')
  const explicitOwners = new Map(rows.memberships.filter((row) => row.role === 'owner').map((row) =>
    [String(space(row)), user(row, 'user_id', 'userId')]))
  const owner = (row) => ref('users', field(row, 'owner_id', 'ownerId', 'created_by', 'createdBy'), true) ??
    explicitOwners.get(String(ref('communities', key(row)))) ?? null
  const byCommunity = new Map(rows.communities.map((row) => [String(ref('communities', key(row))), owner(row)]))
  const commentsById = new Map(rows.comments.map((row) => [key(row), row]))
  const participants = (row) => [
    user(row, 'user1_id', 'user1Id', 'participant1_id', 'participant1Id'),
    user(row, 'user2_id', 'user2Id', 'participant2_id', 'participant2Id'),
  ]
  const chats = new Map(rows.conversations.map((row) => [key(row), participants(row)]))
  const latest = new Map()
  const converted = {}
  const handlers = {
    users(row) {
      const passwordHash = field(row, 'password_hash', 'passwordHash', 'password')
      if (passwordHash && !hashFormat.test(passwordHash)) throw new Error('User has an unsupported bcrypt hash.')
      const username = field(row, 'username')
      const email = field(row, 'email')
      return { legacyId: key(row), username, email: email || 'inactive+' + asId('users', key(row)) + '@socialecho.invalid',
        displayName: field(row, 'display_name', 'displayName') || username, passwordHash, loginDisabled: !passwordHash,
        bio: field(row, 'bio'), location: field(row, 'location'), karma: Number(field(row, 'karma') ?? 0),
        avatar: safeUrl(field(row, 'avatar', 'avatar_url', 'avatarUrl')), coverUrl: safeUrl(field(row, 'cover_url', 'coverUrl')) }
    },
    communities(row) {
      return { legacyId: key(row), name: field(row, 'name', 'slug'), title: field(row, 'title', 'display_name', 'displayName'),
        description: field(row, 'description'), about: field(row, 'about'), color: field(row, 'color'), ownerId: owner(row) }
    },
    posts(row) {
      const title = field(row, 'title')
      const body = field(row, 'body', 'content') || ''
      const image = safeUrl(field(row, 'image', 'image_url', 'imageUrl'))
      return { legacyId: key(row), authorId: author(row), communityId: space(row), title, body, hashtags: hashtags(title + '\n' + body),
        baseScore: Number(field(row, 'base_score', 'baseScore') ?? 0),
        ...(image ? { image: { url: image } } : {}) }
    },
    comments(row) {
      const parent = field(row, 'parent_comment_id', 'parentCommentId', 'parent_id')
      const postId = post(row)
      let follow = parent
      const visited = new Set([key(row)])
      while (follow !== undefined) {
        const ancestor = commentsById.get(String(follow))
        if (!ancestor || visited.has(String(follow)) || String(post(ancestor)) !== String(postId)) throw new Error('Invalid comment ancestry.')
        visited.add(String(follow))
        follow = field(ancestor, 'parent_comment_id', 'parentCommentId', 'parent_id')
      }
      const deletedAt = date(field(row, 'deleted_at', 'deletedAt'), null)
      return { legacyId: key(row), postId, authorId: author(row), parentCommentId: ref('comments', parent, true),
        baseScore: Number(field(row, 'base_score', 'baseScore') ?? 0), body: deletedAt ? '' : field(row, 'body', 'content'), deletedAt }
    },
    memberships(row) {
      return { communityId: space(row), userId: user(row, 'user_id', 'userId') }
    },
    follows(row) {
      const userId = user(row, 'user_id', 'userId', 'follower_id', 'followerId')
      const targetId = user(row, 'target_id', 'targetId', 'following_id', 'followingId', 'followed_id', 'followedId')
      if (String(userId) === String(targetId)) throw new Error('A follow relationship targets itself.')
      return { userId, targetId }
    },
    votes(row) {
      return { postId: post(row), userId: user(row, 'user_id', 'userId'), value: Number(field(row, 'value', 'vote')) }
    },
    commentVotes(row) {
      const comment = field(row, 'comment_id', 'commentId')
      const commentId = ref('comments', comment)
      return { postId: post(commentsById.get(String(comment))), commentId,
        userId: user(row, 'user_id', 'userId'), value: Number(field(row, 'value', 'vote')) }
    },
    bookmarks(row) {
      return { postId: post(row), userId: user(row, 'user_id', 'userId') }
    },
    sessions(row) {
      return { userId: user(row, 'user_id', 'userId'), expiresAt: date(field(row, 'expires_at', 'expiresAt')),
        revoked: Boolean(field(row, 'revoked_at', 'revokedAt')) }
    },
    conversations(row, createdAt) {
      const members = participants(row)
      return { pair: members.map(String).sort().join(':'), participants: members, activityAt: createdAt }
    },
    messages(row, createdAt) {
      const chat = field(row, 'conversation_id', 'conversationId')
      const conversationId = ref('conversations', chat)
      const senderId = user(row, 'sender_id', 'senderId')
      const members = chats.get(String(chat))
      if (!members.some((participant) => String(participant) === String(senderId))) throw new Error('Nonparticipant message sender.')
      if (!latest.has(String(conversationId)) || latest.get(String(conversationId)) < createdAt) latest.set(String(conversationId), createdAt)
      return { conversationId, senderId, recipientId: members.find((id) => String(id) !== String(senderId)),
        clientId: field(row, 'client_id', 'clientId') || String(asId('messages', key(row))), body: field(row, 'body', 'content'),
        readAt: date(field(row, 'read_at', 'readAt'), bool(field(row, 'read', 'is_read')) ? createdAt : null) }
    },
    notifications(row) {
      const link = field(row, 'target_url', 'targetUrl')
      const targetUrl = typeof link === 'string' && /^\/(post|profile|c)\/[a-z0-9_.-]+(?:#comments)?$/i.test(link) ? link : undefined
      const linkedPost = /^\/post\/([a-z0-9_.-]+)/i.exec(targetUrl || '')?.[1]
      const postId = ref('posts', field(row, 'post_id', 'postId') ?? (ids.posts.has(linkedPost) ? linkedPost : undefined), true)
      const commentId = ref('comments', field(row, 'comment_id', 'commentId'), true)
      const conversationId = ref('conversations', field(row, 'conversation_id', 'conversationId'), true)
      return { legacyId: key(row), userId: user(row, 'user_id', 'userId'), actorId: ref('users', field(row, 'actor_id', 'actorId'), true),
        type: field(row, 'type'), title: field(row, 'title'), body: field(row, 'body'), read: bool(field(row, 'read', 'is_read')),
        key: 'sqlite:' + key(row), postId, commentId, conversationId, targetUrl }
    },
  }

  for (const [table, items] of Object.entries(rows)) {
    converted[table] = items.map((row, index) => {
      try {
        const createdAt = date(field(row, 'created_at', 'createdAt', 'joined_at', 'joinedAt'), new Date(0))
        const updatedAt = date(field(row, 'updated_at', 'updatedAt'), createdAt)
        const attrs = handlers[table](row, createdAt)
        const relation = { memberships: ['communityId', 'userId'], follows: ['userId', 'targetId'],
          votes: ['postId', 'userId'], commentVotes: ['commentId', 'userId'], bookmarks: ['postId', 'userId'] }[table]
        const sourceKey = field(row, 'id', 'legacyId') ?? (relation ? relation.map((name) => attrs[name]).join(':') : index)
        return { _id: asId(table, sourceKey), createdAt, updatedAt, ...attrs }
      } catch (error) {
        throw new Error(table + ' row ' + (index + 1) + ': ' + error.message)
      }
    })
  }
  for (const chat of converted.conversations) chat.activityAt = latest.get(String(chat._id)) || chat.activityAt
  for (const member of converted.memberships) member.implicit = String(byCommunity.get(String(member.communityId))) === String(member.userId)
  return converted
}

function safeUrl(value) {
  if (!value) return undefined
  let url
  try { url = new URL(value) } catch { throw new Error('Legacy images must be valid HTTP or HTTPS URLs.') }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Legacy images must be valid HTTP or HTTPS URLs.')
  return url.href
}

const unique = {
  users: [['username'], ['email']], communities: [['name']], memberships: [['communityId', 'userId']],
  follows: [['userId', 'targetId']], votes: [['postId', 'userId']], bookmarks: [['postId', 'userId']],
  commentVotes: [['commentId', 'userId']],
  conversations: [['pair']], messages: [['conversationId', 'senderId', 'clientId']], notifications: [['userId', 'key']],
}

async function validate(table, rows) {
  const model = modelByTable[table]
  const uniqueFields = unique[table] || []
  const sets = uniqueFields.map(() => new Set())
  return Promise.all(rows.map(async ({ implicit, revoked, ...input }, index) => {
    try {
      const record = new model(input)
      await record.validate()
      for (const [slot, fields] of uniqueFields.entries()) {
        const value = fields.map((name) => String(record.get(name))).join('\0')
        if (sets[slot].has(value)) throw new Error('Duplicate relation or unique field.')
        sets[slot].add(value)
      }
      return { ...record.toObject({ versionKey: false }), implicit, revoked }
    } catch {
      throw new Error(table + ' row ' + (index + 1) + ' does not satisfy the destination schema or unique constraints.')
    }
  }))
}

const relationshipFields = ['authorId', 'ownerId', 'userId', 'targetId', 'senderId', 'recipientId', 'actorId', 'communityId',
  'parentCommentId', 'commentId', 'postId', 'conversationId', 'participants']

export async function migrateSqlite(sqlitePath, backupDir, { dryRun = false, mongoUri } = {}) {
  const { snapshot, destination } = await verifiedSnapshot(sqlitePath, backupDir)
  console.log('Verified SQLite backup: ' + destination)
  const counts = {}
  let converted
  try {
    converted = convert(readRows(snapshot))
  } finally {
    snapshot.close()
  }
  for (const table of Object.keys(converted)) converted[table] = await validate(table, converted[table])
  if (!dryRun) await connectDatabase(mongoUri)
  try {
    for (const [table, rows] of Object.entries(converted)) {
      const model = modelByTable[table]
      const implicit = rows.filter((row) => row.implicit).length
      const revoked = rows.filter((row) => row.revoked).length
      const explicit = rows.filter((row) => !row.implicit && !row.revoked).map(({ implicit: _implicit, revoked: _revoked, ...row }) => row)
      const now = new Date()
      const valid = table === 'sessions' ? explicit.filter((row) => row.expiresAt > now) : explicit
      const expired = explicit.length - valid.length
      if (!dryRun && valid.length) {
        for (let index = 0; index < valid.length; index += 500) {
          const batch = valid.slice(index, index + 500)
          await model.bulkWrite(batch.map(({ _id, ...fields }) => ({
            updateOne: { filter: { _id }, update: { $setOnInsert: fields }, upsert: true, timestamps: false },
          })), { ordered: true })
          const existing = await model.find({ _id: { $in: batch.map((row) => row._id) } }).lean()
          const byId = new Map(existing.map((row) => [String(row._id), row]))
          for (const row of batch) {
            const saved = byId.get(String(row._id))
            if (!saved || relationshipFields.some((fieldName) => String(saved[fieldName] ?? '') !== String(row[fieldName] ?? ''))) {
              throw new Error('Destination count or relationship check failed in ' + table + '. Backup: ' + destination)
            }
          }
        }
      }
      counts[table] = { source: rows.length, destination: dryRun ? null : valid.length, implicit, expired, revoked }
    }
  } finally {
    if (!dryRun) await mongoose.disconnect()
  }
  return { backup: destination, counts }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [source, directory, flag] = process.argv.slice(2)
  if (!source || !directory || flag && flag !== '--dry-run') {
    console.error('Usage: node scripts/migrate-sqlite.js SOURCE BACKUP_DIRECTORY [--dry-run]')
    process.exitCode = 1
  } else {
    try {
      const result = await migrateSqlite(source, directory, { dryRun: flag === '--dry-run' })
      console.table(result.counts)
    } catch (error) {
      console.error('Migration stopped: ' + (error.code === 11000 ? 'A destination record already owns a unique value.' : error.message))
      process.exitCode = 1
    }
  }
}
