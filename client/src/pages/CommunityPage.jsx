import { ArrowLeft, Check, Plus, Users } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CreateCommunityModal from '../components/common/CreateCommunityModal.jsx'
import PostFeed from '../components/posts/PostFeed.jsx'
import { useThreadly } from '../context/threadly.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { getCommunity, getMembers } from '../services/communityService.js'

export default function CommunityPage() {
  const { communityName } = useParams()
  const { currentUser } = useThreadly()
  return <Community key={communityName + ':' + currentUser?.id} name={communityName} />
}

function Community({ name }) {
  const { toggleJoin, showComposer, communityChanges, sessionLoading } = useThreadly()
  const fetchSpace = useCallback(() => getCommunity(name), [name])
  const { data, error, retry } = useApiResource(fetchSpace)
  const [showMembers, setShowMembers] = useState(false)
  const [edit, setEdit] = useState(false)
  const [pending, setPending] = useState(false)
  if (error) return <section className="empty-state" role="alert"><h1 className="text-xl font-bold">{error.message}</h1>
    {error.status === 404 ? <Link className="mt-4 inline-block font-semibold text-primary" to="/communities">Explore Spaces</Link>
      : <button className="button-secondary mx-auto mt-3" type="button" onClick={retry}>Retry</button>}
  </section>
  if (!data) return <div className="empty-state" role="status">Loading Space…</div>
  const community = communityChanges[data.id] || data

  return (
    <div className="space-y-5">
      <Link to="/communities" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-primary"><ArrowLeft size={15} /> Spaces</Link>
      <section className="profile-card space-hero" style={{ '--space-color': community.color }}>
        <div className="space-cover" aria-hidden="true" />
        <div className="px-5 pb-5">
          <div className="space-identity relative flex items-end justify-between gap-3">
            <span className="community-dot">{community.title.charAt(0).toUpperCase()}</span>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="button-secondary h-9 px-3 text-xs" disabled={sessionLoading} onClick={() => showComposer(community)}>Create post</button>
              {community.isOwner ? <button type="button" className="button-secondary h-9 px-3 text-xs" onClick={() => setEdit(true)}>Edit Space</button>
                : <button type="button" disabled={pending || sessionLoading} onClick={async () => { setPending(true); await toggleJoin(community); setPending(false) }}
                  className={community.joined ? 'button-secondary h-9 px-3 text-xs' : 'button-primary h-9 px-3 text-xs'}>
                  {community.joined ? <><Check size={14} /> Leave</> : <><Plus size={14} /> Join</>}
                </button>}
            </div>
          </div>
          <h1 className="section-title mt-3 wrap-anywhere">{community.title}</h1>
          <p className="text-sm font-semibold text-muted">{community.name}</p>
          <p className="mt-2 wrap-anywhere text-sm leading-6 text-muted">{community.description}</p>
          {community.about ? <p className="mt-1 wrap-anywhere text-sm leading-6 text-muted">{community.about}</p> : null}
          {community.owner ? <p className="mt-3 text-sm text-muted">Hosted by <Link className="font-semibold text-primary" to={'/profile/' + community.owner.username}>@{community.owner.username}</Link></p> : null}
          <button type="button" className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted hover:text-primary" aria-expanded={showMembers} onClick={() => setShowMembers(!showMembers)}>
            <Users size={14} /> {community.members.toLocaleString()} {community.members === 1 ? 'member' : 'members'}
          </button>
          {showMembers ? <Members key={community.members} spaceId={community.id} owner={community.owner} /> : null}
        </div>
      </section>
      <PostFeed heading="Space discussions" communityId={community.id} emptyMessage="No posts in this Space yet. Start the conversation." />
      {edit ? <CreateCommunityModal space={community} onClose={() => setEdit(false)} /> : null}
    </div>
  )
}

function Members({ spaceId, owner }) {
  const [page, setPage] = useState(1)
  const loader = useCallback(() => getMembers(spaceId, page), [spaceId, page])
  const { data, error, status, retry } = useApiResource(loader)
  return <div className="mt-3 border-t border-line pt-3 text-sm">
    {error ? <p role="alert">{error.message} <button className="font-bold text-primary" type="button" onClick={retry}>Retry</button></p> : null}
    {status === 'loading' ? <p role="status">Loading members…</p> : null}
    <ul className="space-y-2">{data?.data.map((user) => <li key={user.id}>
      <Link className="font-semibold hover:text-primary" to={'/profile/' + user.username}>@{user.username}</Link>
      {user.id === owner?.id ? <span className="ml-2 text-xs text-muted">Owner</span> : null}
    </li>)}</ul>
    {page > 1 || data?.meta.hasNextPage ? <div className="mt-2 flex gap-3">
      <button type="button" className="button-secondary" disabled={page === 1 || status === 'loading'} onClick={() => setPage(page - 1)}>Previous</button>
      <button type="button" className="button-secondary" disabled={!data?.meta.hasNextPage || status === 'loading'} onClick={() => setPage(page + 1)}>Next</button>
    </div> : null}
  </div>
}
