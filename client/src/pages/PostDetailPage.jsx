import { ArrowLeft, MessageCircle, Send } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import Avatar from '../components/common/Avatar.jsx'
import MentionInput from '../components/common/MentionInput.jsx'
import CommentThread from '../components/posts/CommentThread.jsx'
import PostCard from '../components/posts/PostCard.jsx'
import { useThreadly } from '../context/threadly.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { deleteComment, getPost, getPostComments, saveComment, voteComment } from '../services/postService.js'

export default function PostDetailPage() {
  const { postId } = useParams()
  const { currentUser } = useThreadly()
  return <PostDetail key={postId + ':' + (currentUser?.id || '')} id={postId} />
}

function PostDetail({ id }) {
  const { currentUser, requireSignIn, postVersion, rememberPost } = useThreadly()
  const loader = useCallback(() => getPost(id), [id])
  const { data: post, status, error, retry } = useApiResource(loader, postVersion)

  if (error?.status === 404) return <section className="empty-state"><h1 className="text-xl font-bold">Post not found</h1><p className="mt-2">This post may have been deleted or the link may be incorrect.</p><Link to="/" className="mt-4 inline-block font-semibold text-primary">Back to home</Link></section>
  if (error) return <div className="empty-state" role="alert">{error.message}<button className="button-secondary mx-auto mt-3" onClick={retry}>Retry</button></div>
  if (status === 'loading' && !post) return <div className="empty-state" role="status">Loading post…</div>

  return (
    <div className="space-y-4">
      <Link to="/" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-primary"><ArrowLeft size={15} /> Back to feed</Link>
      <PostCard post={post} detail />
      <Discussion post={post} currentUser={currentUser} requireSignIn={requireSignIn} refreshPost={async () => rememberPost(await getPost(id))} />
    </div>
  )
}

function Discussion({ post, currentUser, requireSignIn, refreshPost }) {
  const { hash } = useLocation()
  const [body, setBody] = useState('')
  const [comments, setComments] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [completed, setCompleted] = useState('')
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [sending, setSending] = useState(false)
  const request = page + ':' + retry
  const loading = completed !== request

  useEffect(() => {
    let active = true
    getPostComments(post.id, page).then(({ rows, pagination: meta }) => {
      if (!active) return
      setComments((old) => [...new Map([...(page === 1 ? [] : old), ...rows].map((row) => [row.id, row])).values()])
      setPagination(meta)
      setError('')
    }).catch((failure) => {
      if (active) setError(failure.message)
    }).finally(() => { if (active) setCompleted(request) })
    return () => { active = false }
  }, [page, post.id, request])

  useEffect(() => {
    if (!hash || loading) return
    const target = document.getElementById(hash.slice(1))
    if (target) target.scrollIntoView({ block: 'start' })
    else if (hash.startsWith('#comment-') && pagination?.hasNextPage && !error) {
      const frame = requestAnimationFrame(() => setPage((current) => current + 1))
      return () => cancelAnimationFrame(frame)
    }
  }, [comments, error, hash, loading, pagination])

  async function changeComment(value, parentId, commentId) {
    const row = await saveComment(post.id, value, parentId, commentId)
    setComments((old) => commentId ? old.map((item) => item.id === commentId ? row : item) : [...old.filter((item) => item.id !== row.id), row])
    void refreshPost().catch(() => {})
  }

  async function removeComment(id) {
    await deleteComment(id)
    setComments((old) => old.map((item) => item.id === id ? { ...item, author: null, body: '', deleted: true, canEdit: false } : item))
    void refreshPost().catch(() => {})
  }

  async function appreciateComment(id, value) {
    const result = await voteComment(id, value)
    setComments((old) => old.map((item) => item.id === id ? result : item))
  }

  async function submit(event) {
    event.preventDefault()
    if (sending || !requireSignIn()) return
    setSending(true)
    setFormError('')
    try {
      await changeComment(body)
      setBody('')
    } catch (failure) {
      setFormError(failure.message)
    } finally {
      setSending(false)
    }
  }

  const groups = new Map()
  const ids = new Set(comments.map((row) => row.id))
  for (const comment of [...comments].sort((first, second) => first.createdAt.localeCompare(second.createdAt))) {
    const parent = ids.has(comment.parentCommentId) ? comment.parentCommentId : null
    if (!groups.has(parent)) groups.set(parent, [])
    groups.get(parent).push(comment)
  }

  return (
    <section id="comments" className="post-card scroll-mt-24">
      <h2 className="mb-4 flex items-center gap-2 font-bold"><MessageCircle size={18} className="text-primary" /> Join the conversation</h2>
      {currentUser ? <form onSubmit={submit} className="flex items-start gap-3">
        <Avatar name={currentUser.displayName} source={currentUser.avatar} size="sm" />
        <div className="min-w-0 flex-1">
          <MentionInput value={body} onChange={setBody} className="form-control min-h-24 resize-y" maxLength={5000} minLength={2}
            placeholder="Share a thoughtful reply…" aria-label="Write a comment" required />
          {formError ? <p className="mt-2 text-xs text-red-600" role="alert">{formError}</p> : null}
          <div className="mt-2 flex justify-end">
            <button type="submit" className="button-primary h-9 px-3 text-xs" disabled={sending}><Send size={14} /> {sending ? 'Posting…' : 'Comment'}</button>
          </div>
        </div>
      </form> : <button type="button" className="button-secondary" onClick={requireSignIn}>Sign in to comment</button>}
      <div className="mt-5 divide-y divide-line">
        {(groups.get(null) || []).map((comment) => <CommentThread key={comment.id} comment={comment} groups={groups}
          requireSignIn={requireSignIn} onSave={changeComment} onDelete={removeComment} onVote={appreciateComment} />)}
        {!comments.length && !loading && !error ? <p className="py-4 text-sm text-muted">No comments yet. Be the first to add one.</p> : null}
      </div>
      {loading ? <p role="status" className="text-sm text-muted">Loading comments…</p> : null}
      {error && !loading ? <div role="alert" className="text-sm">{error} <button type="button" className="button-secondary" onClick={() => setRetry((value) => value + 1)}>Retry</button></div> : null}
      {!loading && !error && pagination?.hasNextPage ? <button type="button" className="button-secondary mt-3" onClick={() => setPage(page + 1)}>Load more comments</button> : null}
    </section>
  )
}
