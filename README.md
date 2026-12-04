# SocialEcho

SocialEcho is an MCA minor project for topic-based communities and one-to-one conversations. Members create Spaces, publish posts with optional images, discuss ideas, and discover people and topics through search.

## Features

- Registration, sign-in by email or username, and sign-out with bcrypt password hashes and revocable JWT sessions
- Public profiles, editable profile and cover images, follower lists, latest and ranked feeds, and private bookmarks
- Space creation, membership and member lists, owner editing, and owner moderation
- Author-controlled posts and comments, post and reply voting, nested replies, validated image uploads, and direct post links
- Linked hashtags and mentions, username suggestions, and search across people, posts, Spaces, and hashtags
- Notifications for follows, comments, replies, mentions, and private messages, with persistent read state
- Private messages with persistent history, typing indicators, presence, unread counts, and read receipts
- Responsive layouts and the original light and dark themes

## Architecture

| Layer | Technology |
| --- | --- |
| Interface | React, React Router, Vite, Tailwind CSS, and Lucide |
| HTTP | Express, Axios, Helmet, and express-rate-limit |
| Persistence | MongoDB Community Server and Mongoose |
| Authentication | bcryptjs, signed JWTs, and MongoDB sessions |
| Realtime | Socket.IO and Socket.IO Client |
| Images | Multer, Sharp, and local storage |
| Tests | Node test runner and Playwright |

React uses REST for persistent operations and Socket.IO for live chat and notification events. The API verifies a session against MongoDB before granting protected access. Post images are decoded, re-encoded as WebP, and attached to a MongoDB post record. Uploaded files are read through the API.

| Records | MongoDB collections |
| --- | --- |
| Accounts and sessions | Users, follows, and expiring JWT sessions |
| Spaces and posts | Communities, memberships, posts, comments and replies, votes, and bookmarks |
| Messaging | One conversation per pair of users, plus messages with timestamps and read receipts |
| Activity | Notifications with recipient ownership and read state |

Mongoose defines unique indexes for usernames, emails, membership, votes, bookmarks, conversation pairs, and message retry keys. Posts also use indexes for authors, Spaces, feed order, and hashtags. [Collection definitions](server/models/index.js)

    start.ps1 / stop.ps1   Windows launcher and shutdown
    scripts/               PowerShell process tracking
    client/src/
      components/       Shared layout, forms, and post components
      context/          Account, theme, and live update state
      pages/            Feed, profile, Spaces, search, messages, and notifications
      services/         HTTP client and endpoint functions
    client/test/        Chrome and Chromium browser workflows
    server/
      config/           Environment, MongoDB, and CORS
      routes/           HTTP entry points
      controllers/      HTTP responses
      services/         Persistence and application behavior
      models/           MongoDB schemas and indexes
      scripts/          SQLite importer and isolated test cleanup
      verification/     MongoDB process restart verification
      socket.js         Socket.IO connection and event handlers
      test/             REST, live chat, persistence, and migration tests

## Local setup

Use Node.js 24 LTS, npm, and a running MongoDB Community Server. Install MongoDB using the package for your operating system. For Windows, the MSI installer can register a Windows service. The ZIP distribution can run under your account with a writable data directory. [MongoDB Community installation](https://www.mongodb.com/docs/manual/administration/install-community/) · [Windows ZIP installation](https://www.mongodb.com/docs/v8.0/tutorial/install-mongodb-on-windows-zip/)

From the repository root, install dependencies and copy the configuration templates.

    npm ci --prefix server
    npm ci --prefix client
    Copy-Item server/.env.example server/.env
    Copy-Item client/.env.example client/.env
    node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"

Set JWT_SECRET in server/.env to the generated value.

### Windows launcher

    .\start.ps1

The launcher checks MongoDB connectivity, starts a local instance if needed, starts the API and Vite, and opens the app after both respond. It checks MONGOD_EXE, then PATH and common portable and installed MongoDB locations. Use the launcher with the first CLIENT_URL and VITE_API_URL on the same loopback hostname. Pass -NoBrowser to skip opening a window. Logs and process IDs are stored in the ignored .socialecho-local directory.

    .\stop.ps1

The shutdown script stops the API and Vite processes started by the launcher and requests a clean MongoDB shutdown only for its own MongoDB process. Use .\stop.ps1 -KeepMongoDB to keep the database running. An existing MongoDB service or manually started process can keep serving other projects.

The app is at [localhost:5173](http://localhost:5173). The API is at [localhost:5000/api](http://localhost:5000/api), and [the health endpoint](http://localhost:5000/api/health) verifies the MongoDB connection. Register an account and create a Space to publish your first post. Use a separate browser profile or private window for a second account when demonstrating live chat.

### Demonstration data

With MongoDB running and `server/.env` configured for local development, seed the demonstration accounts and sample content:

    npm run seed:demo

The seed adds Shrinivas (`shrinivas`), Shreyansh (`shreyansh`), and Chandu (`chandu`), three Spaces, sample posts and discussions, follows, bookmarks, and private message history. Newly created accounts use `SocialEchoDemo2026!` by default; set `DEMO_PASSWORD` before seeding to choose another initial password. Existing accounts and seeded records are not overwritten. The seeder refuses non-development environments and non-local MongoDB hosts. These are local demonstration credentials, not production accounts.

### Manual fallback

Start an installed MongoDB service or launch the portable executable with a writable data directory. Then run the API and frontend commands from the repository root in separate terminals.

    mongod --dbpath <writable-data-directory> --bind_ip 127.0.0.1 --port 27017
    npm start
    npm run dev:client

Stop manually started foreground processes with Ctrl+C in their terminals.

| Variable | Purpose | Local default |
| --- | --- | --- |
| MONGO_URI | MongoDB connection string and database | mongodb://127.0.0.1:27017/socialecho |
| JWT_SECRET | Random signing secret, at least 32 bytes | Required |
| JWT_EXPIRES_IN | JWT and session lifetime | 7d |
| HOST | API bind address | localhost |
| PORT | API port | 5000 |
| NODE_ENV | Set to production for Secure session cookies over HTTPS | development |
| CLIENT_URL | Comma-separated browser origins allowed by REST and Socket.IO | http://localhost:5173 |
| UPLOAD_DIR | Writable image storage directory | server/uploads |
| VITE_API_URL | Client API base URL | http://localhost:5000/api |
| MONGOD_EXE | Optional absolute path to the Windows MongoDB executable | Detected from the machine |
| MONGODB_DATA_DIR | Optional data directory for a launcher-managed instance | Local SocialEcho data folder |
| MONGODB_LOG_PATH | Optional log path for a launcher-managed instance | mongod.log alongside the data directory |

Use the same hostname everywhere during local testing so browser session cookies work. Back up MongoDB and the upload directory together if you need to restore the full app.

## SQLite import

The Threadly checkout and the previous SocialEcho checkout contained no original SQLite file, including the former default server/data/threadly.sqlite path. No original records were migrated. This project uses the current MongoDB database. The importer recognizes the former schema if a genuine database becomes available.

Run the importer with the API stopped and MongoDB running. Give it the actual source file and a private backup directory. Start with a dry run, then run the import with the same source.

    npm run migrate:sqlite --prefix server -- "D:\data\socialecho.sqlite" "D:\private\socialecho-backups" --dry-run
    npm run migrate:sqlite --prefix server -- "D:\data\socialecho.sqlite" "D:\private\socialecho-backups"

Each invocation creates and verifies a new SQLite backup. The importer checks references, schema constraints, and source and destination record counts. It gives records stable MongoDB IDs and keeps existing public identifiers for users, posts, comments, Spaces, and notifications. Re-running before cutover leaves matching MongoDB records unchanged. Imported users keep their bcrypt hashes and sign in again to receive a SocialEcho JWT. [Supported tables and import rules](server/README.md#sqlite-schema)

## Testing and build

Start local MongoDB, then run these commands from the repository root.

    npm test
    npm run test:mongodb
    npm exec --prefix client -- playwright install chromium
    npm run test:browser
    npm run lint
    npm run build
    npm audit --prefix server
    npm audit --prefix client

The regular backend and browser suites use unique MongoDB databases and temporary upload directories. Set MONGO_TEST_URI for a different test server. The MongoDB restart suite starts its own instance on an available loopback port and verifies message history after restarting MongoDB and Express. It uses SOCIALECHO_TEST_MONGOD_EXE, MONGOD_EXE, or mongod from PATH. Set SOCIALECHO_TEST_TEMP to a writable directory on a different drive if needed.

For an existing Chrome install, set SOCIALECHO_BROWSER_EXECUTABLE to its absolute path to skip the Playwright browser download. The browser suite uses ports 5188 and 5108 by default. Override them with SOCIALECHO_TEST_UI_PORT and SOCIALECHO_TEST_API_PORT if those ports are already in use.

## API and live chat

REST routes start with /api. Use the session cookie from registration or login. Public endpoints include feeds, Space and profile pages, post details, and search. Protected endpoints cover mutations, bookmarks, notifications, and conversations. [REST endpoints, payloads, and Socket.IO events](server/README.md)

REST creates and lists conversations between two registered users. Socket.IO validates the same session as REST. The server stores a message before acknowledging it, and a client-generated message ID lets the client retry safely. Conversation history is paged by message ID. Reading a conversation persists receipts, updates unread counts, and informs the other participant. A user stays online while at least one authenticated connection is active.

## Troubleshooting and limits

- If the health endpoint returns 503 or the API cannot start, check that MongoDB is running at MONGO_URI and both ports are available.
- If either app port already belongs to another process, check the reported port and choose a free one. The launcher preserves services it did not start.
- If login works in REST but fails in the browser, check CLIENT_URL and VITE_API_URL. Use localhost consistently or configure both to use the same alternate host.
- If an upload fails, select a still JPEG, PNG, or WebP file of up to 5 MB. The server verifies the decoded image and limits it to 25 megapixels.
- Use one API process for the local deployment. Presence, typing, and rate limits are held in that process, while sessions, messages, and notifications are stored in MongoDB.
- The build writes static files to client/dist. A production static host should serve index.html for client routes, allow the configured API origin, and use HTTPS so Secure cookies and clipboard access work.
