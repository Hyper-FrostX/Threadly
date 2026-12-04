import { Layers } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useThreadly } from '../../context/threadly.js'

const echoLines = Array.from({ length: 15 }, (_, index) => index)

function DailyEcho() {
  const { currentUser } = useThreadly()
  const firstName = currentUser?.displayName.trim().split(/\s+/)[0]

  return <section className="daily-echo" aria-labelledby="daily-echo-title">
    <svg className="daily-echo-art" viewBox="0 0 340 190" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1">
        {echoLines.map((index) => <path key={index} opacity={0.23 + index * 0.032}
          d="M14 195 C105 185 81 111 150 89 S239 145 286 94 S261 22 341 1"
          transform={'translate(' + (index * 11 - 59) + ' ' + (index * 8 - 61) + ')'} />)}
      </g>
    </svg>
    <div className="daily-echo-copy">
      <h2 id="daily-echo-title">Your Daily Echo</h2>
      <p>{firstName ? 'Welcome back, ' + firstName + '.' : 'Welcome to SocialEcho.'}</p>
      <Link to="/communities" className="daily-echo-link">Explore Spaces</Link>
    </div>
  </section>
}

function YourSpaces() {
  const { currentUser, sessionLoading, communities, directoryStatus, reloadDirectory } = useThreadly()
  const joined = currentUser ? communities.filter((space) => space.joined) : []
  const loading = sessionLoading || (currentUser && directoryStatus === 'loading' && !joined.length)

  return <section className="home-panel home-spaces" aria-labelledby="your-spaces-title">
    <header className="home-panel-heading">
      <h2 id="your-spaces-title">Your Spaces</h2>
      {joined.length ? <Link to="/communities" className="home-text-link">View all</Link> : null}
    </header>
    {loading ? <div className="home-space-skeleton" role="status"><span className="sr-only">Loading your Spaces</span><i /><i /><i /></div>
      : currentUser && directoryStatus === 'error' && !joined.length ? <div className="home-panel-note" role="alert">
        <p>Couldn’t load your Spaces.</p> <button type="button" className="home-text-link" onClick={reloadDirectory}>Try again</button>
      </div>
        : joined.length ? <ul className="home-space-list" aria-label="Joined Spaces">
          {joined.map((space) => <li key={space.id}>
            <Link to={'/c/' + space.name} className="home-space-tile" style={{ '--space-color': space.color }}>
              <span className="home-space-letter" aria-hidden="true">{space.title.charAt(0).toUpperCase()}</span>
              <span>{space.title}</span>
            </Link>
          </li>)}
        </ul> : <div className="home-space-empty">
          <Layers size={23} aria-hidden="true" />
          <div><p>{currentUser ? 'Your joined Spaces will appear here.' : 'Join Spaces to keep them close.'}</p>
            <Link to="/communities" className="home-text-link">Browse Spaces</Link></div>
        </div>}
  </section>
}

export default function HomeDashboard() {
  return <div className="home-bento">
    <DailyEcho />
    <YourSpaces />
  </div>
}
