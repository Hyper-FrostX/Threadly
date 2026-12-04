import { useCallback, useState } from 'react'
import { Search } from 'lucide-react'
import CommunityCard from '../components/communities/CommunityCard.jsx'
import { useThreadly } from '../context/threadly.js'
import { useApiResource } from '../hooks/useApiResource.js'
import { searchAll } from '../services/searchService.js'

export default function CommunitiesPage() {
  const { communities, directoryStatus, directoryError, reloadDirectory, showCommunityForm, communityChanges, sessionLoading } = useThreadly()
  const [query, setQuery] = useState('')
  const term = query.trim()
  const loader = useCallback(async () => term ? (await searchAll(term)).communities : [], [term])
  const search = useApiResource(loader)
  const filtered = term ? (search.status === 'success' ? search.data : []) : communities
  const status = term ? search.status : directoryStatus
  const error = term ? search.error : directoryError
  return (
    <section className="space-y-5">
      <header className="page-heading surface-panel flex-wrap gap-3">
        <div><h1 className="text-2xl font-extrabold tracking-tight">Spaces</h1><p className="mt-1 text-sm text-muted">Find communities for the things you care about.</p></div>
        <button type="button" className="button-primary" onClick={showCommunityForm} disabled={sessionLoading}>Create Space</button>
      </header>
      <label className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-primary/50">
        <Search size={17} className="text-muted" />
        <input value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" placeholder="Find a Space" aria-label="Find a Space" />
      </label>
      {status === 'loading' ? <div className="empty-state" role="status">Loading Spaces…</div> : null}
      {error ? <div className="empty-state" role="alert">{error.message}<button type="button" className="button-secondary mx-auto mt-3" onClick={term ? search.retry : reloadDirectory}>Retry</button></div> : null}
      {status === 'success' && filtered.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((space) => <CommunityCard key={space.id} community={communityChanges[space.id] || space} />)}
      </div> : null}
      {status === 'success' && !filtered.length ? <div className="empty-state">{term ? 'No Spaces match that search.' : 'There are no Spaces yet.'}</div> : null}
    </section>
  )
}
