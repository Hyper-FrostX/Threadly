import { Check, Plus, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useThreadly } from '../../context/threadly.js'

export default function CommunityCard({ community }) {
  const { toggleJoin, sessionLoading } = useThreadly()
  const [pending, setPending] = useState(false)
  const path = '/c/' + community.name
  return (
    <article className="community-card" style={{ '--space-color': community.color }}>
      <div className="space-cover" aria-hidden="true" />
      <div className="space-card-body">
        <span className="community-dot" aria-hidden="true">{community.title.charAt(0).toUpperCase()}</span>
        <h3><Link to={path} className="wrap-anywhere hover:text-primary">{community.title}</Link></h3>
        {community.title !== community.name ? <p className="text-xs text-muted">{community.name}</p> : null}
        <p className="mt-3 flex-1 wrap-anywhere text-sm leading-6 text-muted">{community.description}</p>
        <div className="space-card-footer">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted"><Users size={15} /> {community.members.toLocaleString()} {community.members === 1 ? 'member' : 'members'}</span>
          {community.isOwner ? <span className="topic-chip">Owner</span> :
            <button type="button" disabled={pending || sessionLoading} className={community.joined ? 'button-secondary' : 'button-primary'}
              aria-pressed={community.joined}
              onClick={async () => { setPending(true); try { await toggleJoin(community) } finally { setPending(false) } }}>
              {community.joined ? <><Check size={15} /> Leave</> : <><Plus size={15} /> Join</>}
            </button>}
        </div>
      </div>
    </article>
  )
}
