import { AtSign, Bell, Check, MessageCircle, UserPlus } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { useThreadly } from '../context/threadly.js'
import { useApiResource } from '../hooks/useApiResource.js'
import Avatar from '../components/common/Avatar.jsx'
import api from '../services/api.js'
import { formatRelativeTime } from '../utils/formatTime.js'

function target(item) {
  if (item.conversationId) return '/messages/' + item.conversationId
  if (item.postId) return '/post/' + encodeURIComponent(item.postId) + (item.commentId ? '#comment-' + item.commentId : '')
  if (item.actor) return '/profile/' + item.actor
  if (/^\/(post|profile|c)\/[a-z0-9_.-]+(?:#comments)?$/i.test(item.targetUrl || '')) return item.targetUrl
  return null
}

export default function NotificationsPage() {
  const { currentUser, sessionLoading, requireSignIn } = useThreadly()
  return <div className="space-y-5">
    <header className="surface-panel page-heading"><div><h1>Notifications</h1><p className="mt-2 text-sm text-muted">Replies, mentions, messages, and new followers.</p></div><span className="notification-icon"><Bell size={17} /></span></header>
    {sessionLoading ? <div className="empty-state" role="status">Loading account…</div>
      : currentUser ? <List key={currentUser.id} />
        : <section className="empty-state"><button type="button" className="button-primary mx-auto" onClick={requireSignIn}>Sign in to see your notifications</button></section>}
  </div>
}

function List() {
  const { noticeVersion, reportError } = useThreadly()
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const loader = useCallback(async () => (await api.get('/notifications', { params: { page } })).data, [page])
  const { data, error, status, retry } = useApiResource(loader, noticeVersion)

  async function mark(id) {
    if (busy) return
    setBusy(true)
    try {
      await api.patch(id ? '/notifications/' + encodeURIComponent(id) + '/read' : '/notifications/read-all')
      retry()
    } catch (failure) {
      reportError(failure)
    } finally {
      setBusy(false)
    }
  }

  return <section className="space-y-3">
    <div className="flex items-center justify-between">
      <p className="text-sm text-muted">{data?.meta.unread ?? 0} unread</p>
      <button type="button" className="button-secondary" disabled={busy || !data?.meta.unread} onClick={() => mark()}>Mark all as read</button>
    </div>
    {status === 'loading' && !data ? <p className="empty-state" role="status">Loading notifications…</p> : null}
    {error ? <p className="empty-state" role="alert">{error.message} <button type="button" className="button-secondary mx-auto mt-2" onClick={retry}>Retry</button></p> : null}
    {status === 'success' && !data.data.length ? <p className="empty-state">You have no notifications yet.</p> : null}
    {data?.data.map((item) => {
      const to = target(item)
      const TypeIcon = item.type === 'follow' ? UserPlus : item.type === 'mention' ? AtSign : item.conversationId || item.postId ? MessageCircle : Bell
      return <article key={item.id} className={'notification-row' + (item.read ? '' : ' is-unread')}>
        <div className="relative shrink-0">
          {item.actor ? <Avatar name={item.actor} /> : null}
          <span className={'notification-icon' + (item.actor ? ' notification-icon-overlay' : '')}><TypeIcon size={item.actor ? 12 : 17} /></span>
        </div>
        <span className="sr-only">{item.read ? 'Read' : 'Unread'}</span>
        <div className="min-w-0 flex-1">
          {to ? <Link to={to} onClick={() => { if (!item.read) void mark(item.id) }} className="text-sm font-bold hover:text-primary">{item.title}</Link>
            : <p className="text-sm font-bold">{item.title}</p>}
          {item.body ? <p className="mt-1 wrap-anywhere text-sm text-muted">{item.body}</p> : null}
          <time className="mt-1 block text-xs text-muted" dateTime={item.createdAt}>{formatRelativeTime(item.createdAt)}</time>
        </div>
        {!item.read ? <button type="button" className="icon-button" aria-label="Mark notification as read" disabled={busy} onClick={() => mark(item.id)}><Check size={17} /></button> : null}
      </article>
    })}
    {page > 1 || data?.meta.hasNextPage ? <div className="flex gap-3">
      <button type="button" className="button-secondary" disabled={page === 1 || status === 'loading'} onClick={() => setPage(page - 1)}>Previous</button>
      <button type="button" className="button-secondary" disabled={!data?.meta.hasNextPage || status === 'loading'} onClick={() => setPage(page + 1)}>Next</button>
    </div> : null}
  </section>
}
