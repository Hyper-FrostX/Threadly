import { Bookmark, Heart, MessageCircle, Share2, ThumbsDown } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'
import { formatRelativeTime } from '../../utils/formatTime.js'
import * as api from '../../services/postService.js'
import PostOwnershipActions from './PostOwnershipActions.jsx'
import RichText from '../common/RichText.jsx'
import Avatar from '../common/Avatar.jsx'

export default function PostCard({ post, detail = false, editorial = false, onBookmarkChange }) {
  const { requireSignIn, postChanges, rememberPost, reportError, sessionLoading } = useThreadly()
  const [share, setShare] = useState('')
  const [pending, setPending] = useState(false)
  const [expanded, setExpanded] = useState(false)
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

  async function updateBookmark() {
    await act(async () => {
      const updated = await api.setBookmark(post.id, !bookmarked)
      onBookmarkChange?.()
      return updated
    })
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
  const collapsible = !detail && (post.body?.length > 240 || (post.body?.split('\n').length || 0) > 4)
  const writtenText = (post.title + '\n' + (post.body || '')).normalize('NFC').toLowerCase()
  const additionalTags = (post.hashtags || []).filter((tag) => !writtenText.includes('#' + tag.toLowerCase()))
  const authorName = post.authorProfile?.displayName || post.author
  const Heading = detail ? 'h1' : editorial ? 'h3' : 'h2'
  return (
    <article className={editorial ? 'post-card editorial-post' : 'post-card'}>
      <div className="post-byline">
        <Link to={'/profile/' + post.author} aria-label={'View profile of ' + authorName}>
          <Avatar name={authorName} source={post.authorProfile?.avatar} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={'/profile/' + post.author} className="block truncate text-sm font-extrabold hover:text-primary">{authorName}</Link>
          <div className="flex flex-wrap gap-x-2 text-xs leading-5 text-muted">
            <span className="truncate">@{post.author}</span>
            <span aria-hidden="true">·</span>
            {editorial ? <><Link to={'/c/' + post.community} className="editorial-space">{community.title}</Link><span aria-hidden="true">·</span></> : null}
            <time dateTime={post.createdAt}>{formatRelativeTime(post.createdAt)}</time>
          </div>
        </div>
        <PostOwnershipActions post={post} compact={!detail} />
      </div>
      {!editorial ? <Link className="topic-chip mt-3 max-w-full" to={'/c/' + post.community}>{community.title}</Link> : null}
      <Heading className={editorial ? 'editorial-headline' : 'mt-3 wrap-anywhere font-extrabold leading-tight ' + (detail ? 'text-2xl' : 'text-lg sm:text-xl')}>
        <RichText text={post.title} {...content} fallbackTo={detail ? undefined : path} />
      </Heading>
      {post.body ? <p className={'post-preview mt-3 wrap-anywhere whitespace-pre-line text-sm leading-6 text-muted ' + (collapsible && !expanded ? 'line-clamp-4' : '')}><RichText text={post.body} {...content} /></p> : null}
      {collapsible ? <button className="mt-2 min-h-9 text-sm font-bold text-primary" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Read more'}</button> : null}
      {post.image && post.image !== brokenImage ? (
        <Link to={path} className="post-media mt-4 overflow-hidden rounded-xl border border-line" aria-label="View post with image">
          <img src={post.image} alt={'Image attached to ' + post.title} width={post.imageWidth} height={post.imageHeight}
            className={(detail ? 'max-h-[480px]' : 'max-h-[390px]') + ' w-full object-contain'} loading={detail ? 'eager' : 'lazy'} onError={() => setBrokenImage(post.image)} />
        </Link>
      ) : null}
      {additionalTags.length ? <div className="mt-4 flex flex-wrap gap-2">{additionalTags.map((tag) => <Link key={tag} className="topic-chip" to={'/explore?q=' + encodeURIComponent('#' + tag)}>#{tag}</Link>)}</div> : null}
      <div className="post-actions">
        <div className="post-votes">
          <button type="button" disabled={pending || sessionLoading} onClick={() => act(() => api.votePost(post.id, post.userVote === 1 ? 0 : 1))}
            className="action-pill" aria-label="Appreciate post (upvote)" aria-pressed={post.userVote === 1}>
            <Heart size={15} fill={post.userVote === 1 ? 'currentColor' : 'none'} /><span className="hidden sm:inline">Appreciate</span> {post.score.toLocaleString()}
          </button>
          <button type="button" disabled={pending || sessionLoading} onClick={() => act(() => api.votePost(post.id, post.userVote === -1 ? 0 : -1))}
            className="action-pill" aria-label="Not for me (downvote)"
            title="Not for me" aria-pressed={post.userVote === -1}><ThumbsDown size={15} /></button>
        </div>
        <Link to={path + '#comments'} className="action-pill" aria-label={post.commentCount + (post.commentCount === 1 ? ' reply' : ' replies')}>
          <MessageCircle size={16} /> {post.commentCount} <span className="hidden sm:inline">{post.commentCount === 1 ? 'reply' : 'replies'}</span>
        </Link>
        <button type="button" onClick={sharePost} className={'action-pill ' + (editorial ? 'ml-auto' : '')} aria-label="Copy post link"><Share2 size={15} /> <span className="hidden sm:inline">Share</span></button>
        <button type="button" disabled={pending || sessionLoading} onClick={updateBookmark}
          className={'action-pill ' + (editorial ? '' : 'ml-auto ') + (bookmarked ? 'text-primary' : '')} aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark post'} aria-pressed={bookmarked}>
          <Bookmark size={16} fill={bookmarked ? 'currentColor' : 'none'} /> <span className="hidden sm:inline">{bookmarked ? 'Saved' : 'Save'}</span>
        </button>
        {share === 'copied' ? <span role="status" className="w-full text-right text-xs text-muted">Link copied</span> : null}
        {share === 'manual' ? <label className="form-label w-full">Copy this link<input readOnly value={url} className="form-control" onFocus={(event) => event.target.select()} /></label> : null}
      </div>
    </article>
  )
}
