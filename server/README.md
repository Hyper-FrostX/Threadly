# SocialEcho API

Default base URL is http://localhost:5000/api. REST uses JSON except for file uploads. Successful responses use { success, data } and include meta for paginated routes. Errors use { success: false, error: { code, message } }. Successful delete and logout operations return 204.

## Endpoints

| Method and path | Authentication | Behavior |
| --- | --- | --- |
| GET /health | Public | Pings MongoDB |
| POST /auth/register | Public | Creates an account and sets a session cookie |
| POST /auth/login | Public | Authenticates and sets a session cookie |
| POST /auth/logout | Optional | Revokes the current session and clears its cookie |
| GET /auth/me | Required | Returns the signed-in user |
| GET /users?q=prefix | Public | Lists matching usernames, at most 12 |
| GET /users/:userId | Public | Finds a user by ID or username with follow counts |
| GET /users/:userId/posts | Public | Lists a user's posts |
| GET /users/:userId/followers | Public | Pages through a user's followers |
| GET /users/:userId/following | Public | Pages through the accounts a user follows |
| PUT /users/profile | Required | Updates the current profile |
| POST or DELETE /users/:userId/follow | Required | Follows or unfollows a user |
| GET /communities | Public | Lists Spaces. Signed-in clients may add joined=true |
| GET /communities/:communityId | Public | Finds a Space by ID or name |
| GET /communities/:communityId/members | Public | Pages through members, starting with the owner |
| POST /communities | Required | Creates a Space owned by the caller |
| PUT /communities/:communityId | Owner | Edits a Space |
| POST or DELETE /communities/:communityId/join | Required | Joins or leaves a Space |
| GET /posts | Public | Lists posts, optionally filtered by communityId or authorId |
| GET /posts/saved | Required | Lists only the caller's bookmarks |
| GET /posts/:postId | Public | Returns a post and any image information |
| GET /posts/images/:name | Public | Serves an image attached to a visible post |
| POST /posts | Required | Publishes a post |
| PUT /posts/:postId | Author | Edits a post |
| DELETE /posts/:postId | Author or Space owner | Removes a post and its related records |
| POST /posts/:postId/vote | Required | Sets the vote to -1, 0, or 1 |
| PUT /posts/:postId/bookmark | Required | Sets bookmark state. The compatibility POST endpoint toggles it if omitted |
| GET /posts/:postId/comments | Public | Pages through comments oldest first |
| POST /posts/:postId/comments | Required | Adds a top-level comment |
| POST /comments/:commentId/replies | Required | Adds a reply |
| POST /comments/:commentId/vote | Required | Sets the comment vote to -1, 0, or 1 |
| PUT or DELETE /comments/:commentId | Author | Changes a comment or leaves a deleted marker for its replies |
| GET /search?q=term | Public | Searches people, Spaces, posts, and hashtags |
| GET /notifications | Required | Lists notifications and returns unread count in meta |
| GET /notifications/unread | Required | Returns the unread notification total |
| PATCH /notifications/:notificationId/read | Recipient | Marks one notification read or unread |
| PATCH /notifications/read-all | Required | Marks all the caller's notifications read |
| GET /conversations | Required | Lists private conversations and unread counts. Accepts page, limit, and q |
| GET /conversations/unread | Required | Returns the unread message total |
| POST /conversations | Required | Finds or creates the private conversation for the caller and userId |
| GET /conversations/:id | Participant | Gets the conversation and partner details |
| GET /conversations/:id/messages | Participant | Returns message history and meta.nextCursor. Pass it as before on the next request |
| PATCH /conversations/:id/read | Participant | Marks received messages read through the supplied message ID |

Public post, profile, and Space endpoints can include caller-specific state when given a session. An HTTP client can send the session cookie or send its JWT as Authorization: Bearer. Never log the cookie or token.

## Payloads and pagination

- Registration uses username, email, and password, with optional displayName. Login uses identity and password, where identity is an email address or username. The explicit email and username fields also work. The signed-in user can see their email through GET /auth/me.
- Profile edits accept displayName, bio, location, avatar or avatarUrl, and coverUrl. Image URLs use HTTPS. An empty value clears the corresponding image.
- Space creation uses name, title, and description. Space edits accept title, description, and about. The owner holds an implicit membership.
- A new post uses communityId, title, and an optional body. Uploads use multipart/form-data, with the file under image. JSON can set a compatible HTTPS image URL or use removeImage to remove an existing image. Votes use { value }. Bookmark updates use { bookmarked }.
- Comments and replies use { body }. Each returned comment has parentCommentId for thread reconstruction. Deleted comments keep a placeholder and are excluded from the visible count.
- Endpoints with page and limit start at page 1 and cap limit at 100. Feeds accept latest, popular, and trending. Search accepts #tag for exact hashtags and @username for username suggestions. Only posts in search results are paginated.
- Individual notification updates accept optional { read: false } to make the notification unread. Conversation reads use { through: messageId }.

## Socket.IO

Socket.IO uses the same host as the API, with the standard /socket.io path. Browser connections use the session cookie. Other clients can use handshake.auth.token. The server joins private rooms from the verified session. All history and send operations check participation.

| Direction | Event | Fields |
| --- | --- | --- |
| Client to server | message:send | conversationId, clientId, body |
| Client to server | message:typing | conversationId, typing |
| Server to client | message:new | Persisted message with server-derived senderId |
| Server to client | message:read | conversationId, userId, through, createdAt, readAt |
| Server to client | message:typing | conversationId, device, typing |
| Server to client | presence:changed | username, online |
| Server to client | notifications:changed | Refresh notification list and unread count |
| Server to client | conversations:changed | Refresh conversation list |

Send acknowledgments are { ok: true, data } on success and { ok: false, code, message } on error. Keep the same clientId when retrying an unconfirmed message. The client reconciles history on reconnection. Closing one tab leaves presence online while another authenticated connection is active.

## SQLite schema

Use the mapper in scripts/migrate-sqlite.js for an existing SQL export. It reads the following tables and common snake_case or camelCase column names. Users are required. Missing optional tables represent zero records. Unsupported populated tables stop the dry run with an error so they can be mapped explicitly.

| Table | Important columns |
| --- | --- |
| users | id, username, email, password_hash, display_name, bio, location, avatar_url, cover_url, karma |
| communities or spaces | id, name, title, description, owner_id, about, color |
| posts | id, author_id, community_id, title, body, image_url |
| comments | id, post_id, author_id, parent_comment_id, body, deleted_at |
| memberships, community_memberships, or community_members | community_id, user_id, optional role |
| votes or post_votes | post_id, user_id, value |
| comment_votes | comment_id, user_id, value |
| bookmarks | post_id, user_id |
| follows or follow_relationships | user_id and target_id, or follower_id and followed_id |
| sessions or auth_sessions | id, user_id, expires_at, optional revoked_at |
| conversations | id, user1_id, user2_id |
| messages | id, conversation_id, sender_id, body, client_id, read_at or read |
| notifications | id, user_id, actor_id, type, title, body, read, post_id, comment_id, conversation_id, optional target_url |

Creation and update timestamps and existing base scores are preserved when present. Time values without a timezone are interpreted as UTC. The report counts expired and revoked sessions separately. Owner membership rows are implicit. A legacy Space with no recorded owner keeps its members and posts without granting moderation to an inferred owner. Seed profiles without a bcrypt hash retain their public content with sign-in disabled. The private signing metadata stays in the backup, and existing users sign in again with a new session. Keep the source and all verified backups until the migrated records and accounts have been checked. Local image paths and unsupported notification types need a source-specific mapping before import.
