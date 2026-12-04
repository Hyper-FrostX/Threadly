import { Heart, Reply } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Avatar from '../common/Avatar.jsx'
import MentionInput from '../common/MentionInput.jsx'
import RichText from '../common/RichText.jsx'
import { formatRelativeTime } from '../../utils/formatTime.js'

export default function CommentThread({ comment, groups, onSave, onDelete, onVote, requireSignIn, depth = 0 }) {
  const [mode, setMode] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  function open(next) {
    if (!requireSignIn()) return
    setError('')
    setBody(next === 'edit' ? comment.body : '')
    setMode(next)
  }

  async function operate(operation) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await operation()
      setMode('')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  const author = comment.author
  return (
    <article id={'comment-' + comment.id} className={'comment-row scroll-mt-24 py-3 ' + (depth && depth <= 3 ? 'comment-reply' : '')}>
      <div className="flex items-start gap-2">
        <Avatar name={author?.displayName} source={author?.avatar} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {author ? <Link to={'/profile/' + author.username} className="font-bold hover:text-primary">{author.displayName || author.username}</Link> : <span className="text-muted">Deleted comment</span>}
            <time className="text-muted" dateTime={comment.createdAt}>{formatRelativeTime(comment.createdAt)}</time>
            {!comment.deleted && comment.updatedAt !== comment.createdAt ? <span className="text-muted">Edited</span> : null}
          </div>
          {!comment.deleted ? <>
            <p className="mt-1.5 wrap-anywhere whitespace-pre-line text-sm leading-6 text-muted"><RichText text={comment.body} mentions={comment.mentions} /></p>
            <div className="comment-actions mt-1 flex flex-wrap gap-x-3 text-xs font-semibold text-muted">
              <button type="button" className={'inline-flex items-center gap-1 hover:text-primary ' + (comment.userVote === 1 ? 'text-primary' : '')}
                disabled={pending} aria-label="Appreciate reply" aria-pressed={comment.userVote === 1}
                onClick={() => { if (requireSignIn()) void operate(() => onVote(comment.id, comment.userVote === 1 ? 0 : 1)) }}>
                <Heart size={14} fill={comment.userVote === 1 ? 'currentColor' : 'none'} /> {comment.score}
              </button>
              <button type="button" className="inline-flex items-center gap-1 hover:text-primary" onClick={() => open('reply')}><Reply size={13} /> Reply</button>
              {comment.canEdit ? <>
                <button type="button" className="hover:text-primary" onClick={() => open('edit')}>Edit comment</button>
                <button type="button" className="hover:text-primary" disabled={pending}
                  onClick={() => { if (window.confirm('Delete this comment? Replies will stay visible.')) void operate(() => onDelete(comment.id)) }}>Delete comment</button>
              </> : null}
            </div>
          </> : null}
          {mode && !comment.deleted ? (
            <form className="mt-3" onSubmit={(event) => {
              event.preventDefault()
              void operate(() => mode === 'edit' ? onSave(body, null, comment.id) : onSave(body, comment.id))
            }}>
              <MentionInput className="form-control min-h-20 resize-y" value={body} onChange={setBody} maxLength={5000} minLength={2}
                aria-label={mode === 'edit' ? 'Edit comment text' : 'Write a reply'} required />
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" className="button-secondary h-8 px-3 text-xs" disabled={pending} onClick={() => setMode('')}>Cancel</button>
                <button type="submit" className="button-primary h-8 px-3 text-xs" disabled={pending}>{mode === 'edit' ? 'Save comment' : 'Post reply'}</button>
              </div>
            </form>
          ) : null}
          {error ? <p className="mt-1 text-xs text-red-600" role="alert">{error}</p> : null}
        </div>
      </div>
      {(groups.get(comment.id) || []).map((child) => <CommentThread key={child.id} comment={child} groups={groups}
        onSave={onSave} onDelete={onDelete} onVote={onVote} requireSignIn={requireSignIn} depth={depth + 1} />)}
    </article>
  )
}
