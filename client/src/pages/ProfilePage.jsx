import { CalendarDays, MapPin, MessageCircle, Sparkles } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Avatar from '../components/common/Avatar.jsx'
import Modal from '../components/common/Modal.jsx'
import PostFeed from '../components/posts/PostFeed.jsx'
import { useThreadly } from '../context/threadly.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { openConversation } from '../services/messageService.js'
import { getConnections, getUser, setFollow, updateProfile } from '../services/userService.js'
import { formatRelativeTime } from '../utils/formatTime.js'

export default function ProfilePage() {
  const { username } = useParams()
  const { currentUser, sessionLoading, requireSignIn } = useThreadly()
  const target = username || currentUser?.username
  if (!target && sessionLoading) return <p className="empty-state" role="status">Loading account…</p>
  if (!target) return <section className="empty-state"><button type="button" className="button-primary mx-auto" onClick={requireSignIn}>Sign in to see your profile</button></section>
  return <Profile key={target + ':' + (currentUser?.id || '')} username={target} />
}

function Profile({ username }) {
  const { currentUser, setCurrentUser, sessionLoading, requireSignIn, reportError } = useThreadly()
  const loader = useCallback(() => getUser(username), [username])
  const { data, error, retry } = useApiResource(loader)
  const [updated, setUpdated] = useState(null)
  const [editing, setEditing] = useState(false)
  const [connections, setConnections] = useState('')
  const [failedCover, setFailedCover] = useState('')
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()
  const profile = updated || data
  if (error) return <div className="empty-state" role="alert">{error.message}{error.status !== 404 ? <button type="button" className="button-secondary mx-auto mt-3" onClick={retry}>Retry</button> : null}</div>
  if (!profile) return <div className="empty-state" role="status">Loading profile…</div>
  const own = profile.id === currentUser?.id

  async function act(operation) {
    if (!requireSignIn() || pending) return
    setPending(true)
    try {
      await operation()
    } catch (failure) {
      reportError(failure)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-5">
      <section className="profile-card">
        <div className="relative h-28 overflow-hidden bg-gradient-to-r from-primary/35 via-primary/10 to-surface sm:h-32">
          {profile.coverUrl && failedCover !== profile.coverUrl ? <img src={profile.coverUrl} alt="" referrerPolicy="no-referrer"
            className="h-full w-full object-cover" onError={() => setFailedCover(profile.coverUrl)} /> : null}
        </div>
        <div className="px-5 pb-5">
          <div className="relative -mt-8 flex items-end justify-between gap-2">
            <Avatar name={profile.displayName} source={profile.avatar} size="lg" />
            <div className="flex flex-wrap justify-end gap-2">
              {own ? <button type="button" className="button-secondary" onClick={() => setEditing(true)}>Edit profile</button> : <>
                <button type="button" className="button-secondary" disabled={pending || sessionLoading}
                  onClick={() => act(async () => setUpdated(await setFollow(profile.id, !profile.followed)))}>{profile.followed ? 'Unfollow' : 'Follow'}</button>
                <button type="button" className="button-primary" disabled={pending || sessionLoading} onClick={() => act(async () => {
                  const chat = await openConversation(profile.id)
                  navigate('/messages/' + chat.id)
                })}><MessageCircle size={16} /> Message</button>
              </>}
            </div>
          </div>
          <h1 className="mt-3 wrap-anywhere text-xl font-extrabold">{profile.displayName}</h1>
          <p className="text-sm text-muted">@{profile.username}</p>
          <p className="mt-3 max-w-xl wrap-anywhere whitespace-pre-line text-sm leading-6">{profile.bio}</p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
            {profile.location ? <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{profile.location}</span> : null}
            <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />Joined {formatRelativeTime(profile.joinedAt)}</span>
          </div>
          <div className="mt-5 grid grid-cols-3 rounded-xl border border-line bg-background p-3 text-left">
            <button type="button" className="px-1 text-left hover:text-primary" onClick={() => setConnections('followers')}>
              <strong className="block text-lg">{profile.followerCount}</strong> <span className="text-xs text-muted">Followers</span>
            </button>
            <button type="button" className="border-l border-line px-2 text-left hover:text-primary" onClick={() => setConnections('following')}>
              <strong className="block text-lg">{profile.followingCount}</strong> <span className="text-xs text-muted">Following</span>
            </button>
            <div className="border-l border-line px-2"><strong className="block text-lg">{profile.karma ?? 0}</strong><span className="text-xs text-muted">Appreciation</span></div>
          </div>
        </div>
      </section>
      <div className="flex items-center gap-2 px-1 text-sm font-bold"><Sparkles size={16} className="text-primary" /> Posts by {profile.displayName}</div>
      <PostFeed authorId={profile.id} showTabs={false} emptyMessage="This profile has not shared any posts yet." />
      {editing ? <EditProfile profile={profile} onClose={() => setEditing(false)} onSaved={(user) => {
        setUpdated({ ...profile, ...user }); setCurrentUser(user); setEditing(false)
      }} /> : null}
      {connections ? <Connections key={connections} id={profile.id} direction={connections} onClose={() => setConnections('')} /> : null}
    </div>
  )
}

function EditProfile({ profile, onClose, onSaved }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    setPending(true)
    try {
      onSaved(await updateProfile(fields))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }
  return <Modal title="Edit profile" onClose={() => !pending && onClose()}>
    <form className="space-y-4" onSubmit={submit}>
      <label className="form-label">Display name<input className="form-control" name="displayName" defaultValue={profile.displayName} maxLength={80} required /></label>
      <label className="form-label">Bio<textarea className="form-control min-h-24" name="bio" defaultValue={profile.bio} maxLength={280} /></label>
      <label className="form-label">Location<input className="form-control" name="location" defaultValue={profile.location} maxLength={80} /></label>
      <label className="form-label">Profile picture URL<input className="form-control" name="avatar" type="url" defaultValue={profile.avatar || ''} maxLength={2048} /></label>
      <label className="form-label">Cover image URL<input className="form-control" name="coverUrl" type="url" defaultValue={profile.coverUrl || ''} maxLength={2048} /></label>
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
      <button type="submit" className="button-primary ml-auto" disabled={pending}>{pending ? 'Saving…' : 'Save profile'}</button>
    </form>
  </Modal>
}

function Connections({ id, direction, onClose }) {
  const [page, setPage] = useState(1)
  const load = useCallback(() => getConnections(id, direction, page), [direction, id, page])
  const { data, error, status, retry } = useApiResource(load)
  return <Modal title={direction === 'followers' ? 'Followers' : 'Following'} onClose={onClose}>
    {status === 'loading' ? <p role="status" className="text-sm text-muted">Loading accounts…</p> : null}
    {error ? <p role="alert" className="text-sm text-muted">{error.message} <button type="button" className="text-primary" onClick={retry}>Retry</button></p> : null}
    {status === 'success' && !data.data.length ? <p className="text-sm text-muted">No accounts to show.</p> : null}
    <ul className="space-y-2">
      {data?.data.map((user) => <li key={user.id}><Link to={'/profile/' + user.username} onClick={onClose}
        className="flex items-center gap-3 rounded-xl px-2 py-1 hover:bg-background">
        <Avatar name={user.displayName} source={user.avatar} size="sm" />
        <span className="min-w-0 truncate text-sm font-semibold">@{user.username}</span>
      </Link></li>)}
    </ul>
    {page > 1 || data?.meta.hasNextPage ? <div className="mt-3 flex gap-2">
      <button type="button" className="button-secondary" disabled={page === 1 || status === 'loading'} onClick={() => setPage(page - 1)}>Previous</button>
      <button type="button" className="button-secondary" disabled={!data?.meta.hasNextPage || status === 'loading'} onClick={() => setPage(page + 1)}>Next</button>
    </div> : null}
  </Modal>
}
