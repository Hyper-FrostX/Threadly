import { Activity, Hash, MessageCircle, UserPlus, UsersRound } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'
import { useApiResource } from '../../hooks/useApiResource.js'
import { getPosts } from '../../services/postService.js'
import { getUser, getUsers, setFollow } from '../../services/userService.js'
import Avatar from '../common/Avatar.jsx'

const loadPulse = () => getPosts({ sort: 'trending', limit: 8 })

function PanelStatus({ text, retry }) {
  return <div className="home-panel-note" role={retry ? 'alert' : 'status'}>
    <p>{text}</p>
    {retry ? <button type="button" className="home-text-link" onClick={retry}>Try again</button> : null}
  </div>
}

function ThePulse() {
  const { postVersion, postChanges } = useThreadly()
  const resource = useApiResource(loadPulse, postVersion)
  const posts = (resource.data?.posts || []).map((post) => Object.hasOwn(postChanges, post.id) ? postChanges[post.id] : post).filter(Boolean)
  const counts = new Map()
  for (const post of posts) {
    for (const tag of post.hashtags || []) counts.set(tag, (counts.get(tag) || 0) + 1)
  }
  const topics = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const active = posts.filter((post) => post.commentCount > 0)
  const discussions = (active.length ? active : posts).slice(0, 3)

  return <section className="home-panel pulse-panel" aria-labelledby="pulse-title">
    <header className="home-panel-heading">
      <h2 id="pulse-title"><span className="home-panel-icon pulse-icon"><Activity size={17} aria-hidden="true" /></span>The Pulse</h2>
    </header>
    {resource.status === 'error' ? <PanelStatus text="Couldn’t load discussions." retry={resource.retry} /> : null}
    {!posts.length && resource.status === 'loading' ? <PanelStatus text="Loading The Pulse..." /> : null}
    {!posts.length && resource.status === 'success' ? <PanelStatus text="Discussions will appear here as people post." /> : null}
    {topics.length ? <div className="pulse-topics">
      <h3>{active.length ? 'Topics in active posts' : 'Topics in discussions'}</h3>
      <div className="pulse-tags">{topics.map(([tag]) => <Link className="pulse-tag" key={tag} to={'/explore?q=' + encodeURIComponent('#' + tag)}>
        <Hash size={13} aria-hidden="true" />{tag}
      </Link>)}</div>
    </div> : null}
    {discussions.length ? <div className="pulse-discussions">
      <h3>{active.length ? 'Active discussions' : 'Discover discussions'}</h3>
      <ul>{discussions.map((post) => <li key={post.id}><Link to={'/post/' + encodeURIComponent(post.id)}>
        <span className="pulse-discussion-title">{post.title}</span>
        <span className="pulse-replies"><MessageCircle size={13} aria-hidden="true" /> {post.commentCount} {post.commentCount === 1 ? 'reply' : 'replies'}</span>
      </Link></li>)}</ul>
    </div> : null}
  </section>
}

function PeopleSuggestions({ viewer }) {
  const { requireSignIn, reportError } = useThreadly()
  const [followed, setFollowed] = useState([])
  const [pending, setPending] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const load = useCallback(async () => {
    const candidates = (await getUsers()).filter((user) => user.id !== viewer)
    if (!viewer) return candidates
    // The directory is capped and only individual profiles expose the viewer's follow status.
    const profiles = await Promise.all(candidates.map((user) => getUser(user.id)))
    return profiles.filter((user) => !user.followed)
  }, [viewer])
  const { data, status, retry } = useApiResource(load)
  const people = (data || []).filter((user) => !followed.includes(user.id)).slice(0, 3)

  async function follow(user) {
    if (pending || !requireSignIn()) return
    setPending(user.id)
    try {
      await setFollow(user.id, true)
      setFollowed((previous) => [...previous, user.id])
      setAnnouncement('You followed ' + user.displayName + '.')
    } catch (error) {
      reportError(error)
    } finally {
      setPending(null)
    }
  }

  return <>
    {announcement ? <p className="follow-confirmation" role="status">{announcement}</p> : null}
    {status === 'error' ? <PanelStatus text="Couldn’t load suggestions." retry={retry} /> : null}
    {status === 'loading' && !data ? <PanelStatus text="Finding people to connect with..." /> : null}
    {status === 'success' && !people.length ? <PanelStatus text="You’re caught up with these suggestions." /> : null}
    <ul className="home-people-list">{people.map((user) => <li key={user.id}>
      <Link className="home-person" to={'/profile/' + user.username}>
        <Avatar name={user.displayName} source={user.avatar} />
        <span className="person-details"><strong>{user.displayName}</strong><small>@{user.username}</small></span>
      </Link>
      <button type="button" className="home-follow" disabled={Boolean(pending)} onClick={() => follow(user)} aria-label={'Follow ' + user.displayName}>
        <UserPlus size={14} aria-hidden="true" />{pending === user.id ? 'Following...' : 'Follow'}
      </button>
    </li>)}</ul>
  </>
}

export default function HomeDiscovery() {
  const { currentUser, sessionLoading } = useThreadly()
  return <aside className="home-discovery" aria-label="Discover from home">
    <ThePulse />
    <section className="home-panel people-panel" aria-labelledby="people-title">
      <header className="home-panel-heading">
        <h2 id="people-title"><span className="home-panel-icon"><UsersRound size={16} aria-hidden="true" /></span>People to connect with</h2>
      </header>
      {sessionLoading ? <PanelStatus text="Finding people to connect with..." />
        : <PeopleSuggestions key={currentUser?.id || 'guest'} viewer={currentUser?.id} />}
    </section>
  </aside>
}
