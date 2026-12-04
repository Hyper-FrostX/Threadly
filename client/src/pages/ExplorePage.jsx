import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CommunityCard from '../components/communities/CommunityCard.jsx'
import Avatar from '../components/common/Avatar.jsx'
import DiscoverySections from '../components/layout/DiscoverySections.jsx'
import PostCard from '../components/posts/PostCard.jsx'
import { useThreadly } from '../context/threadly.js'
import { searchAll } from '../services/searchService.js'

export default function ExplorePage() {
  const { communities } = useThreadly()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') || ''
  return (
    <div className="space-y-6">
      <header className="echo-banner home-banner">
        <div className="echo-banner-copy"><h1>Discover</h1><p>Find people, Spaces, and topics you want to follow.</p></div>
      </header>
      <label className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 shadow-sm focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10">
        <Search size={18} className="text-muted" />
        <input value={query} maxLength={100} onChange={(event) => setParams(event.target.value ? { q: event.target.value } : {}, { replace: true })}
          className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" placeholder="Search people, posts, Spaces, and hashtags" aria-label="Explore search" />
      </label>
      {query.trim() ? <SearchResults key={query.trim()} query={query.trim()} /> : <>
        <section><h2 className="section-label mb-3">Spaces to explore</h2>
        {communities.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{communities.slice(0, 6).map((space) => <CommunityCard key={space.id} community={space} />)}</div>
          : <p className="empty-state">Spaces will appear here as people create them.</p>}
        </section>
        <div className="grid content-start items-start gap-4 md:grid-cols-2"><DiscoverySections showPeople /></div>
      </>}
    </div>
  )
}

function SearchResults({ query }) {
  const { currentUser, communityChanges } = useThreadly()
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [state, setState] = useState({ data: null, request: '', error: null })
  const request = [page, retry, currentUser?.id].join(':')
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchAll(query, page, controller.signal).then((result) => {
        if (controller.signal.aborted) return
        setState((previous) => {
          if (page === 1 || !previous.data) return { data: result, request, error: null }
          return { data: { ...previous.data, posts: [...new Map([...previous.data.posts, ...result.posts].map((post) => [post.id, post])).values()],
            pagination: result.pagination }, request, error: null }
        })
      }).catch((error) => {
        if (!controller.signal.aborted) setState((previous) => ({ ...previous, request, error }))
      })
    }, page === 1 ? 180 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [query, page, request])

  const loading = state.request !== request
  const { data, error } = state
  return <>
    {data?.hashtags.length ? <section><h2 className="mb-3 text-sm font-bold">Hashtags</h2>
      <div className="flex flex-wrap gap-2">{data.hashtags.map((tag) => <Link to={'/explore?q=' + encodeURIComponent('#' + tag.name)}
        key={tag.name} className="action-pill">#{tag.name} <span className="text-muted">{tag.count}</span></Link>)}</div>
    </section> : null}
    {data?.communities.length ? <section><h2 className="mb-3 text-sm font-bold">Matching Spaces</h2>
      <div className="grid gap-3 sm:grid-cols-2">{data.communities.map((community) => <CommunityCard key={community.id} community={communityChanges[community.id] || community} />)}</div>
    </section> : null}
    {data?.users.length ? <section><h2 className="mb-3 text-sm font-bold">People</h2>
      <div className="space-y-2">{data.users.map((user) => <Link key={user.id} to={'/profile/' + user.username} className="context-row mx-0 border border-line bg-surface p-3">
        <Avatar name={user.displayName} source={user.avatar} /><span className="min-w-0"><strong className="block truncate">{user.displayName}</strong><small>@{user.username}</small></span>
      </Link>)}</div>
    </section> : null}
    {data?.posts.length ? <section><h2 className="mb-3 text-sm font-bold">Matching posts</h2>
      <div className="space-y-3">{data.posts.map((post) => <PostCard key={post.id} post={post} />)}</div>
    </section> : null}
    {loading ? <div className="empty-state" role="status">Searching…</div> : null}
    {error && !loading ? <div className="empty-state" role="alert">{error.message} <button type="button" className="button-secondary mx-auto mt-3" onClick={() => setRetry(retry + 1)}>Retry</button></div> : null}
    {data && !loading && !error && ![data.hashtags, data.communities, data.users, data.posts].some((rows) => rows.length) ? <div className="empty-state">No results for “{query}”.</div> : null}
    {data?.pagination?.hasNextPage && !loading && !error ? <button className="button-secondary w-full" type="button" onClick={() => setPage(page + 1)}>Load more posts</button> : null}
  </>
}
