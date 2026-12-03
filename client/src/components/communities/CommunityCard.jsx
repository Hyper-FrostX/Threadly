import { ArrowUpRight, Check, Plus, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useThreadly } from '../../context/threadly.js'

export default function CommunityCard({ community }) {
  const { toggleJoin, sessionLoading } = useThreadly()
  const [pending, setPending] = useState(false)
  return (
    <article className="community-card">
      <div className="flex items-start justify-between gap-3">
        <Link to={`/c/${community.name}`} className="community-dot h-12 w-12 text-lg" style={{ backgroundColor: community.color }}>
          {(community.title || community.name).charAt(0).toUpperCase()}
        </Link>
        {community.isOwner ? <span className="text-xs font-semibold text-muted">Owner</span> :
          <button type="button" disabled={pending || sessionLoading} className={community.joined ? 'button-secondary h-9 px-3 text-xs' : 'button-primary h-9 px-3 text-xs'}
            onClick={async () => { setPending(true); await toggleJoin(community); setPending(false) }}>
            {community.joined ? <><Check size={14} /> Leave</> : <><Plus size={14} /> Join</>}
          </button>}
      </div>
      <Link to={`/c/${community.name}`} className="mt-4 block text-base font-bold hover:text-primary">t/{community.name}</Link>
      <p className="mt-1 text-sm font-medium text-muted">{community.title}</p>
      <p className="mt-3 min-h-10 text-sm leading-5 text-muted">{community.description}</p>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted"><Users size={14} /> {community.members.toLocaleString()} {community.members === 1 ? 'member' : 'members'}</span>
        <Link to={`/c/${community.name}`} aria-label={`View t/${community.name}`} className="rounded-lg p-1.5 text-muted hover:bg-background hover:text-primary"><ArrowUpRight size={17} /></Link>
      </div>
    </article>
  )
}
