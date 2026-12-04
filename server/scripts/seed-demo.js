import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import {
  Bookmark, Comment, Community, Conversation, Follow, Membership, Message, Post, User, Vote,
} from '../models/index.js'

const defaultPassword = 'SocialEchoDemo2026!'

const accountDetails = [
  {
    username: 'shrinivas',
    email: 'shrinivas@demo.socialecho.test',
    displayName: 'Shrinivas',
    bio: 'Building useful things, one small step at a time.',
    location: 'Belagavi',
  },
  {
    username: 'shreyansh',
    email: 'shreyansh@demo.socialecho.test',
    displayName: 'Shreyansh',
    bio: 'Here for thoughtful conversations and shared learning.',
    location: 'Belagavi',
  },
  {
    username: 'chandu',
    email: 'chandu@demo.socialecho.test',
    displayName: 'Chandu',
    bio: 'Sharing campus ideas and weekend experiments.',
    location: 'Belagavi',
  },
]

const communityDetails = [
  {
    legacyId: 'demo-community-builders',
    name: 'builders_corner',
    title: 'Builders Corner',
    description: 'Share projects, practical tips, and progress from your latest build.',
    about: 'A friendly place to learn in public, trade ideas, and celebrate small releases.',
    color: '#ad624e',
    owner: 'shrinivas',
  },
  {
    legacyId: 'demo-community-study',
    name: 'study_circle',
    title: 'Study Circle',
    description: 'Find study partners and share the learning habits that work for you.',
    about: 'Keep it curious, supportive, and practical. All subjects and study styles are welcome.',
    color: '#547a68',
    owner: 'shreyansh',
  },
  {
    legacyId: 'demo-community-campus',
    name: 'campus_ideas',
    title: 'Campus Ideas',
    description: 'Discuss student life and make campus activities easier to discover.',
    about: 'A place for constructive ideas, useful events, and community projects.',
    color: '#6874a5',
    owner: 'chandu',
  },
]

const postDetails = [
  {
    legacyId: 'demo-post-project-roadmap',
    author: 'shrinivas',
    community: 'builders_corner',
    title: 'My first full-stack project roadmap',
    body: 'I am breaking a large idea into small milestones: sketch the main flow, build one useful feature, then ask for feedback. What is the first step you take when starting a project?',
    hashtags: ['buildinpublic', 'projects'],
  },
  {
    legacyId: 'demo-post-group-study',
    author: 'shreyansh',
    community: 'study_circle',
    title: 'How we make group study sessions work',
    body: 'We each bring one question, spend a focused block working quietly, and finish by explaining one idea to the group. Sharing this in case it helps someone else get started.',
    hashtags: ['studytips', 'learning'],
  },
  {
    legacyId: 'demo-post-campus-noticeboard',
    author: 'chandu',
    community: 'campus_ideas',
    title: 'A simpler way to find campus events',
    body: 'Could a shared weekly events list make it easier to find club meetups, workshops, and deadlines? What would make a campus calendar genuinely useful to you?',
    hashtags: ['campuslife', 'ideas'],
  },
  {
    legacyId: 'demo-post-weekend-sprint',
    author: 'chandu',
    community: 'builders_corner',
    title: 'Small wins from our weekend coding sprint',
    body: 'We shipped a clearer landing page and fixed a few rough edges. The best part was keeping the scope small enough to finish together.',
    hashtags: ['webdev', 'teamwork'],
  },
  {
    legacyId: 'demo-post-learning-resources',
    author: 'shrinivas',
    community: 'study_circle',
    title: 'What learning resource do you keep coming back to?',
    body: 'I am collecting good references for the next study session. Drop a book, video, course, or website that helped something finally click for you.',
    hashtags: ['resources', 'learning'],
  },
  {
    legacyId: 'demo-post-student-events',
    author: 'shreyansh',
    community: 'campus_ideas',
    title: 'What should we add to a student events calendar?',
    body: 'I would start with workshops, club meetings, and project showcases. Which events are easy to miss, and what details would help you decide to attend?',
    hashtags: ['events', 'campuslife'],
  },
]

const commentDetails = [
  {
    legacyId: 'demo-comment-project-feedback',
    post: 'demo-post-project-roadmap',
    author: 'shreyansh',
    body: 'Starting with the main user flow helps me keep the first version focused.',
  },
  {
    legacyId: 'demo-comment-project-reply',
    post: 'demo-post-project-roadmap',
    author: 'chandu',
    parent: 'demo-comment-project-feedback',
    body: 'Agreed. A small working version makes it much easier to get useful feedback.',
  },
  {
    legacyId: 'demo-comment-study-habit',
    post: 'demo-post-group-study',
    author: 'shrinivas',
    body: 'The quiet work block is a great idea. We are trying a similar approach this week.',
  },
  {
    legacyId: 'demo-comment-calendar-suggestion',
    post: 'demo-post-campus-noticeboard',
    author: 'shreyansh',
    body: 'A weekly summary with a clear location and sign-up link would be especially helpful.',
  },
  {
    legacyId: 'demo-comment-sprint-celebration',
    post: 'demo-post-weekend-sprint',
    author: 'shrinivas',
    body: 'Finishing a small feature together is a great way to build momentum.',
  },
  {
    legacyId: 'demo-comment-resource-share',
    post: 'demo-post-learning-resources',
    author: 'chandu',
    body: 'Short project-based tutorials are my favorite way to practice a new tool.',
  },
]

const conversationMessages = [
  {
    members: ['shrinivas', 'shreyansh'],
    messages: [
      ['shrinivas', 'Want to compare notes on the project roadmap later?'],
      ['shreyansh', 'Sure! I will bring a couple of ideas from our study group.'],
    ],
  },
  {
    members: ['shreyansh', 'chandu'],
    messages: [
      ['chandu', 'I am collecting suggestions for the campus events list.'],
      ['shreyansh', 'I will ask the study circle what events they would like to see.'],
    ],
  },
  {
    members: ['chandu', 'shrinivas'],
    messages: [
      ['shrinivas', 'Nice work on the weekend sprint. What are you building next?'],
      ['chandu', 'Thanks! I would like to try a small event calendar prototype.'],
    ],
  },
]

function assertSafeTarget(uri) {
  if (env.nodeEnv !== 'development') {
    throw new Error('Demo seeding is only allowed when NODE_ENV=development.')
  }
  const target = new URL(uri)
  if (!['localhost', '127.0.0.1', '::1'].includes(target.hostname.toLowerCase())) {
    throw new Error('Demo seeding is restricted to a local MongoDB server.')
  }
}

async function findOrCreate(Model, filter, values) {
  const existing = await Model.findOne(filter)
  return existing || Model.create(values)
}

async function findOrCreateUser(details, passwordHash) {
  const found = await User.findOne({ $or: [{ username: details.username }, { email: details.email }] }).select('+email')
  if (found) {
    if (found.username !== details.username || found.email !== details.email) {
      throw new Error('Demo account identity conflicts with an existing user: ' + details.username)
    }
    return found
  }
  return User.create({ ...details, passwordHash })
}

async function seedDemoData() {
  assertSafeTarget(env.mongoUri)
  const password = process.env.DEMO_PASSWORD || defaultPassword
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new Error('DEMO_PASSWORD must contain 8 to 72 bytes.')
  }

  await connectDatabase()
  const existingUsers = await User.countDocuments({ username: { $in: accountDetails.map(({ username }) => username) } })
  const passwordHash = existingUsers === accountDetails.length ? null : await bcrypt.hash(password, 12)
  const users = new Map()
  for (const details of accountDetails) {
    users.set(details.username, await findOrCreateUser(details, passwordHash))
  }

  const communities = new Map()
  for (const details of communityDetails) {
    const { owner, ...fields } = details
    const ownerId = users.get(owner)._id
    communities.set(details.name, await findOrCreate(Community, { legacyId: details.legacyId }, { ...fields, ownerId }))
  }

  for (const community of communityDetails) {
    const communityId = communities.get(community.name)._id
    for (const username of accountDetails.map(({ username }) => username)) {
      if (username !== community.owner) {
        await findOrCreate(Membership, { communityId, userId: users.get(username)._id }, { communityId, userId: users.get(username)._id })
      }
    }
  }

  const posts = new Map()
  for (const details of postDetails) {
    const authorId = users.get(details.author)._id
    const communityId = communities.get(details.community)._id
    posts.set(details.legacyId, await findOrCreate(Post, { legacyId: details.legacyId }, {
      legacyId: details.legacyId, authorId, communityId, title: details.title, body: details.body, hashtags: details.hashtags,
    }))
  }

  const comments = new Map()
  for (const details of commentDetails) {
    const postId = posts.get(details.post)._id
    const parentCommentId = details.parent ? comments.get(details.parent)._id : null
    comments.set(details.legacyId, await findOrCreate(Comment, { legacyId: details.legacyId }, {
      legacyId: details.legacyId, postId, authorId: users.get(details.author)._id, parentCommentId, body: details.body,
    }))
  }

  const follows = [['shrinivas', 'shreyansh'], ['shreyansh', 'chandu'], ['chandu', 'shrinivas']]
  for (const [username, target] of follows) {
    const userId = users.get(username)._id
    const targetId = users.get(target)._id
    await findOrCreate(Follow, { userId, targetId }, { userId, targetId })
  }

  for (const [index, details] of postDetails.entries()) {
    const postId = posts.get(details.legacyId)._id
    const voter = users.get(accountDetails[(index + 1) % accountDetails.length].username)._id
    await findOrCreate(Vote, { postId, userId: voter }, { postId, userId: voter, value: 1 })
    if (index % 2 === 0) {
      const userId = users.get(accountDetails[(index + 2) % accountDetails.length].username)._id
      await findOrCreate(Bookmark, { postId, userId }, { postId, userId })
    }
  }

  for (const { members, messages } of conversationMessages) {
    const participants = members.map((username) => users.get(username)._id)
    const pair = participants.map(String).sort().join(':')
    const conversation = await findOrCreate(Conversation, { pair }, { pair, participants, activityAt: new Date() })
    let activityAt = conversation.activityAt
    for (const [index, [sender, body]] of messages.entries()) {
      const senderId = users.get(sender)._id
      const recipientId = participants.find((participant) => String(participant) !== String(senderId))
      const created = await findOrCreate(Message, {
        conversationId: conversation._id, senderId, clientId: 'demo-' + pair + '-' + index,
      }, {
        conversationId: conversation._id, senderId, recipientId, clientId: 'demo-' + pair + '-' + index, body,
        readAt: index === messages.length - 1 ? null : new Date(),
      })
      if (created.createdAt > activityAt) activityAt = created.createdAt
    }
    if (activityAt > conversation.activityAt) {
      conversation.activityAt = activityAt
      await conversation.save()
    }
  }

  console.log('Demo data is ready: 3 accounts, 3 Spaces, 6 posts, 6 comments, and 3 conversations.')
  console.log('Initial password for newly created accounts: ' + password)
  console.log('Existing accounts are never reset; use DEMO_PASSWORD to choose the initial password.')
}

try {
  await seedDemoData()
} catch (error) {
  console.error('Demo data seeding failed:', error.message)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
