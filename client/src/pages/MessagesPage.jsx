import { ArrowLeft, MessageCircle, Search, Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import Avatar from '../components/common/Avatar.jsx'
import { useThreadly } from '../context/threadly.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { getConversation, getConversations, getMessages, markConversationRead, openConversation } from '../services/messageService.js'
import { getUsers } from '../services/userService.js'
import { formatRelativeTime } from '../utils/formatTime.js'

const messageTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' })
const messageOrder = (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)

function trackLatest(ref, message) {
  if (message && (!ref.current || messageOrder(ref.current, message) < 0)) ref.current = message
}

function mergeMessages(current, incoming) {
  const unique = new Map(current.map((message) => [message.id, message]))
  for (const message of incoming) {
    const previous = unique.get(message.id)
    unique.set(message.id, { ...message, readAt: message.readAt || previous?.readAt })
  }
  return [...unique.values()].sort(messageOrder)
}

export default function MessagesPage() {
  const { currentUser, sessionLoading, requireSignIn } = useThreadly()
  const { conversationId } = useParams()
  return <div className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight"><MessageCircle size={24} className="text-primary" /> Messages</h1>
    </header>
    {sessionLoading ? <div className="empty-state" role="status">Loading account…</div>
      : currentUser ? <Inbox key={currentUser.id} selected={conversationId} viewer={currentUser} />
        : <section className="empty-state"><button type="button" className="button-primary mx-auto" onClick={requireSignIn}>Sign in to see your messages</button></section>}
  </div>
}

function Inbox({ selected, viewer }) {
  const { socket } = useThreadly()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [newChat, setNewChat] = useState(false)
  const loader = useCallback(() => getConversations(page, query.trim()), [page, query])
  const { data, error, status, retry } = useApiResource(loader)

  useEffect(() => {
    if (!socket) return
    const events = ['connect', 'conversations:changed', 'message:new', 'message:read', 'presence:changed']
    events.forEach((event) => socket.on(event, retry))
    return () => events.forEach((event) => socket.off(event, retry))
  }, [retry, socket])

  return (
    <div className={'grid overflow-hidden rounded-2xl border border-line bg-surface sm:grid-cols-[minmax(172px,34%)_minmax(0,1fr)] ' +
      (selected ? 'h-[calc(100dvh-13.5rem)] min-h-72 sm:h-[68dvh] sm:min-h-96' : 'min-h-[64dvh]')}>
      <aside aria-label="Conversations" className={(selected ? 'hidden sm:flex' : 'flex') + ' min-h-0 min-w-0 flex-col border-line sm:border-r'}>
        <div className="space-y-3 border-b border-line p-3">
          <button type="button" className="button-primary w-full" onClick={() => setNewChat(!newChat)} aria-expanded={newChat}>{newChat ? 'Close user search' : 'New message'}</button>
          {newChat ? <PeoplePicker viewer={viewer} onPick={() => { setNewChat(false); retry() }} /> : null}
          <label className="relative block">
            <Search size={15} className="absolute left-3 top-3 text-muted" />
            <input className="form-control mt-0 pl-8 text-xs" aria-label="Search conversations" placeholder="Search conversations" maxLength={80} value={query}
              onChange={(event) => { setPage(1); setQuery(event.target.value) }} />
          </label>
        </div>
        {status === 'loading' && !data ? <p role="status" className="p-4 text-sm text-muted">Loading conversations…</p> : null}
        {error ? <div role="alert" className="p-3 text-sm">{error.message} <button type="button" onClick={retry} className="font-bold text-primary">Retry</button></div> : null}
        {status === 'success' && !data.data.length ? <p className="p-4 text-sm text-muted">{query ? 'No conversations match.' : 'Start a conversation to see it here.'}</p> : null}
        <nav className="min-h-0 max-h-[52dvh] flex-1 divide-y divide-line overflow-auto">
          {data?.data.map((chat) => <NavLink key={chat.id} to={'/messages/' + chat.id} className={({ isActive }) => 'flex items-center gap-2 p-3 hover:bg-background ' + (isActive ? 'bg-background' : '')}>
            <StatusAvatar user={chat.other} online={chat.online} />
            <div className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">{chat.other.displayName}</span>
              <span className="block truncate text-xs text-muted">{chat.lastMessage?.body || '@' + chat.other.username}</span>
              {chat.lastMessage ? <time className="block truncate text-[10px] text-muted" dateTime={chat.lastMessage.createdAt}>{formatRelativeTime(chat.lastMessage.createdAt)}</time> : null}
            </div>
            {chat.unread ? <span aria-label={chat.unread + ' unread messages'} className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">{chat.unread}</span> : null}
          </NavLink>)}
        </nav>
        {page > 1 || data?.meta.hasMore ? <div className="flex flex-wrap gap-2 border-t border-line p-3">
          <button type="button" className="button-secondary px-2 text-xs" disabled={page === 1 || status === 'loading'} onClick={() => setPage(page - 1)}>Previous</button>
          <button type="button" className="button-secondary px-2 text-xs" disabled={!data?.meta.hasMore || status === 'loading'} onClick={() => setPage(page + 1)}>Next</button>
        </div> : null}
      </aside>
      {selected ? <Conversation key={selected} id={selected} /> : <div className="hidden place-items-center p-5 text-center text-sm text-muted sm:grid">Choose a conversation to view your messages.</div>}
    </div>
  )
}

function PeoplePicker({ viewer, onPick }) {
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState('')
  const navigate = useNavigate()
  const loader = useCallback(() => query.trim() ? getUsers(query.trim()) : Promise.resolve([]), [query])
  const { data, error, status } = useApiResource(loader)
  const people = (status === 'success' ? data : []).filter((user) => user.id !== viewer.id)

  async function start(user) {
    setPending(true)
    setFailure('')
    try {
      const chat = await openConversation(user.id)
      navigate('/messages/' + chat.id)
      onPick()
    } catch (requestError) {
      setFailure(requestError.message)
    } finally {
      setPending(false)
    }
  }

  return <div className="space-y-2">
    <input className="form-control text-xs" aria-label="Find someone by username" placeholder="Find someone by username" maxLength={32}
      value={query} onChange={(event) => setQuery(event.target.value)} />
    {query && status === 'loading' ? <p className="text-xs text-muted" role="status">Finding people…</p> : null}
    {query && status === 'success' && !people.length ? <p className="text-xs text-muted">No matching users.</p> : null}
    <ul className="max-h-36 overflow-auto">
      {people.map((user) => <li key={user.id}><button type="button" disabled={pending} className="block w-full truncate rounded-lg px-2 py-2 text-left text-sm hover:bg-background" onClick={() => start(user)}>@{user.username}</button></li>)}
    </ul>
    {failure || error ? <p className="text-xs text-red-600" role="alert">{failure || error.message}</p> : null}
  </div>
}

function StatusAvatar({ user, online }) {
  return <span className="relative inline-flex shrink-0">
    <Avatar name={user.displayName} source={user.avatar} />
    <span className={'absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface ' + (online ? 'bg-emerald-500' : 'bg-slate-400')}
      role="img" aria-label={online ? 'Online' : 'Offline'} />
  </span>
}

function Conversation({ id }) {
  const { socket } = useThreadly()
  const [chat, setChat] = useState(null)
  const [messageWindow, setMessageWindow] = useState({ messages: [], cursor: null, loaded: false })
  const { messages, cursor } = messageWindow
  const [body, setBody] = useState('')
  const [pending, setPending] = useState(false)
  const [typing, setTyping] = useState({})
  const [connection, setConnection] = useState(null)
  const [error, setError] = useState('')
  const [sendError, setSendError] = useState('')
  const [olderPending, setOlderPending] = useState(false)
  const [olderError, setOlderError] = useState('')
  const [retry, setRetry] = useState(0)
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible' && document.hasFocus())
  const pane = useRef(null)
  const latestKnown = useRef(null)
  const attempted = useRef(null)
  const lastTyping = useRef(0)
  const idle = useRef(null)
  const lastRead = useRef(null)
  const stickToBottom = useRef(true)
  const offsetFromBottom = useRef(null)

  const connected = Boolean(socket && (connection?.socket === socket ? connection.connected : socket.connected))

  useEffect(() => {
    let active = true
    let request = 0
    const typingTimers = new Map()
    const load = async () => {
      const generation = ++request
      const anchor = latestKnown.current
      setError('')
      try {
        const [conversation, history] = await Promise.all([getConversation(id), getMessages(id)])
        if (!active || generation !== request) return
        setChat(conversation)
        const batch = history.data
        trackLatest(latestKnown, batch.at(-1))
        setMessageWindow((current) => {
          const overlaps = current.loaded && (!batch.length || batch.some((message) => message.id === anchor?.id))
          const retained = overlaps ? current.messages : current.messages.filter((message) =>
            !batch.length || messageOrder(message, batch[0]) >= 0)
          return {
            messages: mergeMessages(retained, batch),
            cursor: overlaps ? current.cursor : history.meta.nextCursor,
            loaded: true,
          }
        })
      } catch (failure) {
        if (active && generation === request) setError(failure.message)
      }
    }
    const updateVisibility = () => setVisible(document.visibilityState === 'visible' && document.hasFocus())
    const receive = (message) => {
      if (message.conversationId !== id) return
      trackLatest(latestKnown, message)
      setMessageWindow((current) => ({ ...current, messages: mergeMessages(current.messages, [message]) }))
    }
    const presence = (event) => setChat((current) => current?.other.username === event.username ? { ...current, online: event.online } : current)
    const read = (event) => {
      if (event.conversationId !== id) return
      setMessageWindow((current) => ({
        ...current,
        messages: current.messages.map((item) => !item.readAt && item.senderId !== event.userId &&
          (item.createdAt < event.createdAt || (item.createdAt === event.createdAt && item.id <= event.through)) ? { ...item, readAt: event.readAt } : item),
      }))
    }
    const typingChanged = (event) => {
      if (event.conversationId !== id) return
      clearTimeout(typingTimers.get(event.device))
      const remove = () => setTyping((current) => Object.fromEntries(Object.entries(current).filter(([device]) => device !== event.device)))
      if (event.typing) {
        setTyping((current) => ({ ...current, [event.device]: true }))
        typingTimers.set(event.device, setTimeout(() => { remove(); typingTimers.delete(event.device) }, 3000))
      } else {
        remove()
        typingTimers.delete(event.device)
      }
    }
    const onConnect = () => { setConnection({ socket, connected: true }); void load() }
    const onDisconnect = () => { setConnection({ socket, connected: false }); setTyping({}) }
    const listeners = { connect: onConnect, disconnect: onDisconnect, 'message:new': receive, 'message:read': read, 'message:typing': typingChanged, 'presence:changed': presence }
    Object.entries(listeners).forEach(([event, handler]) => socket?.on(event, handler))
    void load()
    window.addEventListener('focus', updateVisibility)
    window.addEventListener('blur', updateVisibility)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      active = false
      for (const timer of typingTimers.values()) clearTimeout(timer)
      clearTimeout(idle.current)
      if (socket?.connected && lastTyping.current) socket.emit('message:typing', { conversationId: id, typing: false })
      lastTyping.current = 0
      Object.entries(listeners).forEach(([event, handler]) => socket?.off(event, handler))
      window.removeEventListener('focus', updateVisibility)
      window.removeEventListener('blur', updateVisibility)
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [id, retry, socket])

  useEffect(() => {
    const node = pane.current
    if (!node) return
    if (offsetFromBottom.current !== null) {
      node.scrollTop = node.scrollHeight - offsetFromBottom.current
      offsetFromBottom.current = null
    } else if (stickToBottom.current) node.scrollTop = node.scrollHeight
  }, [messages])

  const selfId = chat?.selfId
  const incoming = messages.findLast((message) => message.senderId !== selfId && !message.readAt)
  useEffect(() => {
    if (!connected || !visible || !selfId || !incoming || lastRead.current === incoming.id) return
    lastRead.current = incoming.id
    markConversationRead(id, incoming.id).catch(() => {
      if (lastRead.current === incoming.id) lastRead.current = null
    })
  }, [connected, id, incoming, selfId, visible])

  async function older() {
    if (!cursor || olderPending) return
    setOlderError('')
    setOlderPending(true)
    try {
      const history = await getMessages(id, cursor)
      if (pane.current) offsetFromBottom.current = pane.current.scrollHeight - pane.current.scrollTop
      setMessageWindow((current) => current.cursor !== cursor ? current : {
        ...current, messages: mergeMessages(current.messages, history.data), cursor: history.meta.nextCursor,
      })
    } catch (failure) {
      setOlderError(failure.message)
    } finally {
      setOlderPending(false)
    }
  }

  function stopTyping() {
    if (socket?.connected && lastTyping.current) socket.emit('message:typing', { conversationId: id, typing: false })
    lastTyping.current = 0
    clearTimeout(idle.current)
  }

  function updateBody(value) {
    setBody(value)
    setSendError('')
    if (!socket?.connected || !value.trim()) {
      stopTyping()
      return
    }
    if (Date.now() - lastTyping.current > 1200) {
      lastTyping.current = Date.now()
      socket.emit('message:typing', { conversationId: id, typing: true })
    }
    clearTimeout(idle.current)
    idle.current = setTimeout(stopTyping, 2000)
  }

  async function send(event) {
    event.preventDefault()
    const text = body.trim()
    if (!text || !socket?.connected || pending) return
    const clientId = attempted.current?.body === text ? attempted.current.id : crypto.randomUUID()
    attempted.current = { body: text, id: clientId }
    setPending(true)
    setSendError('')
    try {
      stopTyping()
      const result = await socket.timeout(6000).emitWithAck('message:send', { conversationId: id, body: text, clientId })
      if (!result.ok) throw new Error(result.message)
      stickToBottom.current = true
      trackLatest(latestKnown, result.data)
      setMessageWindow((current) => ({ ...current, messages: mergeMessages(current.messages, [result.data]) }))
      setBody('')
      attempted.current = null
    } catch (failure) {
      setSendError(failure.message.includes('timed out') ? 'The message was not confirmed. Try Send again.' : failure.message)
    } finally {
      setPending(false)
    }
  }

  if (error && !chat) return <div className="p-4 text-sm" role="alert">{error}
    <div className="mt-3 flex gap-3"><Link to="/messages" className="button-secondary">Back</Link>
      <button type="button" className="button-secondary" onClick={() => setRetry(retry + 1)}>Retry</button></div>
  </div>
  if (!chat) return <div className="p-4 text-sm text-muted" role="status">Loading conversation…</div>
  const { other } = chat
  const isOnline = connected && chat.online
  return <section className="flex min-h-0 min-w-0 flex-col" aria-label={'Conversation with ' + other.username}>
    <header className="flex shrink-0 items-center gap-2 border-b border-line p-3">
      <Link to="/messages" aria-label="Back to conversations" className="icon-button shrink-0 sm:hidden"><ArrowLeft size={18} /></Link>
      <StatusAvatar user={other} online={isOnline} />
      <div className="min-w-0 flex-1">
        <Link to={'/profile/' + other.username} className="block truncate text-sm font-bold hover:text-primary">{other.displayName}</Link>
        <p className="truncate text-xs text-muted">@{other.username} · {isOnline ? 'Online' : 'Offline'}</p>
      </div>
    </header>
    <div ref={pane} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-4" aria-label="Message history" role="log"
      onScroll={(event) => { const node = event.currentTarget; stickToBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 60 }}>
      {cursor ? <button type="button" className="button-secondary mx-auto text-xs" onClick={older} disabled={olderPending}>{olderPending ? 'Loading…' : 'Load older messages'}</button> : null}
      {olderError ? <p className="text-sm text-red-600" role="alert">{olderError}</p> : null}
      {!messages.length ? <p className="py-8 text-center text-sm text-muted">Send the first message.</p> : null}
      {messages.map((message) => {
        const sent = message.senderId === selfId
        return <div key={message.id} className={'flex ' + (sent ? 'justify-end' : 'justify-start')}>
          <div className="max-w-[85%] min-w-0">
            <p className={'rounded-2xl px-3 py-2 wrap-anywhere whitespace-pre-wrap text-sm ' + (sent ? 'bg-primary/15 text-ink' : 'bg-background text-ink')}>{message.body}</p>
            <div className={'mt-1 flex flex-wrap gap-2 text-[10px] text-muted ' + (sent ? 'justify-end' : '')}>
              <time dateTime={message.createdAt}>{messageTime.format(new Date(message.createdAt))}</time>
              {sent ? <span>{message.readAt ? 'Read' : 'Sent'}</span> : null}
            </div>
          </div>
        </div>
      })}
    </div>
    <div className="min-h-6 shrink-0 px-3 text-xs text-muted" role="status">
      {!connected ? 'Reconnecting…' : Object.values(typing).some(Boolean) ? other.displayName + ' is typing…' : ''}
    </div>
    {error || sendError ? <p className="px-3 text-sm text-red-600" role="alert">{sendError || error}</p> : null}
    <form className="flex shrink-0 items-end gap-2 border-t border-line p-3" onSubmit={send}>
      <textarea className="form-control mt-0 min-h-10 min-w-0 flex-1 resize-none" rows={1} aria-label="Write a message" placeholder="Write a message…"
        value={body} maxLength={2000} disabled={pending} onChange={(event) => updateBody(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(event) } }} />
      <button type="submit" className="button-primary px-3" disabled={!connected || !body.trim() || pending} aria-label="Send message"><Send size={16} /> <span className="hidden md:inline">Send</span></button>
    </form>
  </section>
}
