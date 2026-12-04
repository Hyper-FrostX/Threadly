import { useCallback, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import api, { API_ORIGIN, unwrapResponse } from '../services/api.js'
import * as spaces from '../services/communityService.js'
import * as posts from '../services/postService.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { ThreadlyContext } from './threadly.js'

export function ThreadlyProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [notice, setNotice] = useState(null)
  const [createPostOpen, setCreatePostOpen] = useState(false)
  const [createCommunityOpen, setCreateCommunityOpen] = useState(false)
  const [editingPost, setEditingPost] = useState(null)
  const [postChanges, setPostChanges] = useState({})
  const [communityChanges, setCommunityChanges] = useState({})
  const [postVersion, setPostVersion] = useState(0)
  const [live, setLive] = useState(null)
  const [unread, setUnread] = useState({ messages: 0, notifications: 0 })
  const [noticeVersion, setNoticeVersion] = useState(0)
  const channel = useRef(null)
  const viewer = currentUser?.id
  const directoryLoader = useCallback(async () => {
    const [directory, joined] = await Promise.all([spaces.getCommunities(), viewer ? spaces.getCommunities({ joined: true, limit: 100 }) : []])
    return [...new Map([...directory, ...joined].map((space) => [space.id, space])).values()]
  }, [viewer])
  const directory = useApiResource(directoryLoader)
  const communities = (directory.data || []).map((space) => communityChanges[space.id] ?? space)

  const reportError = useCallback((error) => setNotice({ type: 'error', message: error.message }), [])
  const session = useCallback((user) => {
    setCurrentUser(user)
    setSessionLoading(false)
    setPostChanges({})
    setCommunityChanges({})
    setUnread({ messages: 0, notifications: 0 })
    if (!user) {
      setCreatePostOpen(false)
      setCreateCommunityOpen(false)
      setEditingPost(null)
    }
  }, [])

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const user = unwrapResponse(await api.get('/auth/me'))
        if (active) session(user)
      } catch (error) {
        if (!active) return
        if (error.status !== 401) reportError(error)
        session(null)
      }
    }
    const expire = () => session(null)
    const updates = typeof BroadcastChannel === 'function' ? new BroadcastChannel('socialecho-session') : null
    channel.current = updates
    if (updates) updates.onmessage = load
    void load()
    window.addEventListener('socialecho:auth-required', expire)
    return () => {
      active = false
      updates?.close()
      channel.current = null
      window.removeEventListener('socialecho:auth-required', expire)
    }
  }, [reportError, session])

  useEffect(() => {
    if (!viewer) return
    const connection = io(API_ORIGIN, { withCredentials: true, autoConnect: false })
    let active = true
    let notificationsRequest = 0
    let messageRequest = 0
    async function refreshNotifications() {
      const request = ++notificationsRequest
      try {
        const { unread } = unwrapResponse(await api.get('/notifications/unread'))
        if (active && request === notificationsRequest) setUnread((current) => ({ ...current, notifications: unread }))
      } catch {
        // The Notifications screen handles its own request errors.
      }
    }
    async function refreshMessages() {
      const request = ++messageRequest
      try {
        const { unread } = unwrapResponse(await api.get('/conversations/unread'))
        if (active && request === messageRequest) setUnread((current) => ({ ...current, messages: unread }))
      } catch {
        // The Messages screen handles its own request errors.
      }
    }
    function notificationsChanged() {
      void refreshNotifications()
      setNoticeVersion((value) => value + 1)
    }
    function refresh() {
      setLive({ viewer, connection })
      void refreshMessages()
      notificationsChanged()
    }
    function disconnected(reason) {
      if (reason === 'io server disconnect') api.get('/auth/me').catch((error) => {
        if (active && error.status === 401) session(null)
      })
    }
    connection.on('connect', refresh)
    connection.on('disconnect', disconnected)
    connection.on('notifications:changed', notificationsChanged)
    connection.on('message:new', refreshMessages)
    connection.on('message:read', refreshMessages)
    connection.connect()
    return () => {
      active = false
      connection.removeAllListeners()
      connection.disconnect()
    }
  }, [session, viewer])

  async function authenticate(mode, fields) {
    const user = unwrapResponse(await api.post('/auth/' + mode, fields))
    session(user)
    setNotice(null)
    setAuthOpen(false)
    channel.current?.postMessage('changed')
  }

  async function signOut() {
    try {
      await api.post('/auth/logout')
      session(null)
      channel.current?.postMessage('changed')
    } catch (error) {
      reportError(error)
    }
  }

  function requireSignIn() {
    if (currentUser) return true
    if (!sessionLoading) setAuthOpen(true)
    return false
  }

  function showComposer(space, focus) {
    if (requireSignIn()) setCreatePostOpen({ space, focus })
  }

  function showCommunityForm() {
    if (requireSignIn()) setCreateCommunityOpen(true)
  }

  function rememberPost(post) {
    setPostChanges((current) => ({ ...current, [post.id]: post }))
  }

  const changeCommunity = useCallback((community) => {
    setCommunityChanges((current) => ({ ...current, [community.id]: community }))
  }, [])

  async function toggleJoin(community) {
    if (!requireSignIn()) return
    try {
      const updated = await spaces.setMembership(community.id, !community.joined)
      changeCommunity(updated)
      directory.retry()
      return updated
    } catch (error) {
      reportError(error)
    }
  }

  async function deletePost(id) {
    try {
      await posts.deletePost(id)
      setPostChanges((current) => ({ ...current, [id]: null }))
      setPostVersion((version) => version + 1)
      setNotice({ type: 'success', message: 'Post deleted.' })
      return true
    } catch (error) {
      reportError(error)
      return false
    }
  }

  return (
    <ThreadlyContext.Provider value={{
      currentUser, setCurrentUser, sessionLoading, signOut, authenticate, authOpen, setAuthOpen, requireSignIn,
      communities, directoryStatus: directory.status, directoryError: directory.error, reloadDirectory: directory.retry,
      communityChanges, changeCommunity, notice, reportError, dismissNotice: () => setNotice(null),
      createPostOpen, showComposer, closeComposer: () => setCreatePostOpen(false),
      createCommunityOpen, showCommunityForm, closeCommunityForm: () => setCreateCommunityOpen(false),
      editingPost, setEditingPost, deletePost, postChanges, rememberPost, postVersion,
      refreshPosts: () => setPostVersion((version) => version + 1),
      socket: viewer && live?.viewer === viewer ? live.connection : null, unread, noticeVersion, toggleJoin,
    }}>
      {children}
    </ThreadlyContext.Provider>
  )
}
