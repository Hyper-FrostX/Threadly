import { Bookmark, Heart, MessageCircle, Share2, ThumbsDown } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'
import { formatRelativeTime } from '../../utils/formatTime.js'
import * as api from '../../services/postService.js'
import PostOwnershipActions from './PostOwnershipActions.jsx'
import RichText from '../common/RichText.jsx'
import Avatar from '../common/Avatar.jsx'

export default function PostCard({ post, detail = false }) {
  const { requireSignIn, postChanges, rememberPost, reportError, sessionLoading } = useThreadly()
  const [share, setShare] = useState('')
  const [pending, setPending] = useState(false)
  const [brokenImage, setBrokenImage] = useState('')
  if (Object.hasOwn(postChanges, post.id)) post = postChanges[post.id]
  if (!post) return null
  const path = '/post/' + encodeURIComponent(post.id)
  const url = window.location.origin + path
  const { bookmarked, communityInfo: community } = post

  async function act(callback) {
    if (pending || !requireSignIn()) return
    setPending(true)
    try {
      rememberPost(await callback())
    } catch (error) {
      reportError(error)
    } finally {
      setPending(false)
    }
  }

  async function sharePost() {
    try {
      await navigator.clipboard.writeText(url)
      setShare('copied')
    } catch {
      setShare('manual')
    }
  }

  const content = { tags: post.hashtags, mentions: post.mentions }
  return (
    <article className="post-card">
      <div className="flex items-center gap-3">
        <Link to={'/c/' + post.community} aria-label={'Visit ' + community.title} className="community-dot h-10 w-10 shrink-0" style={{ backgroundColor: community.color }}>
          {community.title.charAt(0).toUpperCase()}
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={'/c/' + post.community} className="block truncate text-sm font-bold hover:text-primary">{community.title}</Link>
          <span className="block truncate text-[11px] text-muted">t/{post.community}</span>
        </div>
        <time className="shrink-0 text-[11px] text-muted" dateTime={post.createdAt}>{formatRelativeTime(post.createdAt)}</time>
        <PostOwnershipActions post={post} compact={!detail} />
      </div>
      <div className="mt-4 flex items-center gap-2 text-xs">
        <Avatar name={post.authorProfile?.displayName || post.author} source={post.authorProfile?.avatar} size="sm" />
        <Link to={'/profile/' + post.author} className="truncate font-semibold hover:text-primary">{post.authorProfile?.displayName || post.author}</Link>
      </div>
      {detail ? <h1 className="mt-3 wrap-anywhere text-2xl font-extrabold leading-tight"><RichText text={post.title} {...content} /></h1> :
        <h2 className="mt-3 wrap-anywhere text-lg font-extrabold leading-7 sm:text-xl"><RichText text={post.title} {...content} fallbackTo={path} /></h2>}
      {post.body ? <p className={'mt-3 wrap-anywhere whitespace-pre-line text-sm leading-6 text-muted ' + (detail ? '' : 'line-clamp-4')}><RichText text={post.body} {...content} /></p> : null}
      {post.image && post.image !== brokenImage ? (
        <Link to={path} className="mt-4 block overflow-hidden rounded-xl border border-line bg-background" aria-label="View post with image">
          <img src={post.image} alt={'Image attached to ' + post.title} width={post.imageWidth} height={post.imageHeight}
            className={(detail ? 'max-h-[480px]' : 'max-h-[390px]') + ' w-full object-contain'} loading={detail ? 'eager' : 'lazy'} onError={() => setBrokenImage(post.image)} />
        </Link>
      ) : null}
      <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-line pt-3">
        <button type="button" disabled={pending || sessionLoading} onClick={() => act(() => api.votePost(post.id, post.userVote === 1 ? 0 : 1))}
          className={'action-pill bg-primary/10 text-primary ' + (post.userVote === 1 ? 'ring-1 ring-primary/40' : '')}
          aria-label="Appreciate post (upvote)" aria-pressed={post.userVote === 1}>
          <Heart size={15} fill={post.userVote === 1 ? 'currentColor' : 'none'} /><span className="hidden sm:inline">Appreciate</span> {post.score.toLocaleString()}
        </button>
        <button type="button" disabled={pending || sessionLoading} onClick={() => act(() => api.votePost(post.id, post.userVote === -1 ? 0 : -1))}
          className={'action-pill ' + (post.userVote === -1 ? 'bg-primary/10 text-primary' : '')} aria-label="Not for me (downvote)"
          title="Not for me" aria-pressed={post.userVote === -1}><ThumbsDown size={15} /></button>
        <Link to={path + '#comments'} className="action-pill" aria-label={post.commentCount + (post.commentCount === 1 ? ' reply' : ' replies')}>
          <MessageCircle size={16} /> {post.commentCount} <span className="hidden sm:inline">{post.commentCount === 1 ? 'reply' : 'replies'}</span>
        </Link>
        <button type="button" onClick={sharePost} className="action-pill" aria-label="Copy post link"><Share2 size={15} /> <span className="hidden sm:inline">Share</span></button>
        <button type="button" disabled={pending || sessionLoading} onClick={() => act(() => api.setBookmark(post.id, !bookmarked))}
          className={'action-pill ml-auto ' + (bookmarked ? 'text-primary' : '')} aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark post'}>
          <Bookmark size={16} fill={bookmarked ? 'currentColor' : 'none'} /> <span className="hidden sm:inline">{bookmarked ? 'Saved' : 'Save'}</span>
        </button>
        {share === 'copied' ? <span role="status" className="w-full text-right text-xs text-muted">Link copied</span> : null}
        {share === 'manual' ? <label className="form-label w-full">Copy this link<input readOnly value={url} className="form-control" onFocus={(event) => event.target.select()} /></label> : null}
      </div>
    </article>
  )
}
