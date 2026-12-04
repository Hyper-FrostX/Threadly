import { Hash, MessageCircle, Users } from 'lucide-react'
import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getPosts } from '../../services/postService.js'
import Avatar from '../common/Avatar.jsx'

export default function DiscoverySections({ showPeople = false }) {
  const { postVersion, currentUser } = useThreadly()
  const load = useCallback(() => getPosts({ sort: 'popular', limit: 10 }), [])
  const { data } = useApiResource(load, postVersion)
  const posts = data?.posts || []
  if (!posts.length) return null
  const tags = [...new Set(posts.flatMap((post) => post.hashtags || []))].slice(0, 8)
  const people = [...new Map(posts.filter((post) => post.author !== currentUser?.username)
    .map((post) => [post.author, post])).values()].slice(0, 4)
  return <>
    <section className="side-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="section-label"><MessageCircle size={17} /> Popular discussions</h2>
        <Link to="/popular" className="shrink-0 text-sm font-semibold text-primary hover:underline">View all</Link>
      </div>
      <ul className="context-list">{posts.slice(0, 3).map((post) => <li key={post.id}>
        <Link to={'/post/' + post.id} className="context-row">
          <span className="min-w-0"><strong className="block wrap-anywhere">{post.title}</strong>
            <small>{post.commentCount} {post.commentCount === 1 ? 'reply' : 'replies'}</small></span>
        </Link>
      </li>)}</ul>
    </section>
    {tags.length ? <section className="side-card">
      <h2 className="section-label mb-3"><Hash size={17} /> Topics in popular posts</h2>
      <div className="flex flex-wrap gap-2">{tags.map((tag) => <Link key={tag} className="topic-chip" to={'/explore?q=' + encodeURIComponent('#' + tag)}>#{tag}</Link>)}</div>
    </section> : null}
    {showPeople && people.length ? <section className="side-card">
      <h2 className="section-label mb-3"><Users size={17} /> People to discover</h2>
      <ul className="context-list">{people.map(({ author, authorProfile }) => <li key={author}>
        <Link to={'/profile/' + author} className="context-row">
          <Avatar name={authorProfile?.displayName || author} source={authorProfile?.avatar} />
          <span className="min-w-0"><strong className="block truncate">{authorProfile?.displayName || author}</strong><small>@{author}</small></span>
        </Link>
      </li>)}</ul>
    </section> : null}
  </>
}
