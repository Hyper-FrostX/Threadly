import { useEffect, useState } from 'react'
import { useThreadly } from '../context/threadly.js'
import { getPosts, getSaved } from '../services/postService.js'

export function usePostListing({ initialSort = 'latest', communityId, authorId, saved }) {
  const { currentUser, postChanges, postVersion } = useThreadly()
  const viewer = currentUser?.id
  const [sort, setSort] = useState(initialSort)
  const [page, setPage] = useState(1)
  const [retryKey, setRetryKey] = useState(0)
  const [state, setState] = useState({ key: '', request: '', posts: [], pagination: null, error: null })
  const key = [sort, communityId, authorId, saved, viewer].join(':')
  const request = [key, retryKey, postVersion, page].join(':')

  useEffect(() => {
    let active = true
    const load = saved ? getSaved : getPosts
    load({ page, limit: 10, sort, communityId, authorId }).then((result) => {
      if (!active) return
      setState((previous) => {
        const rows = page === 1 || previous.key !== key ? [] : previous.posts
        const posts = [...new Map([...rows, ...result.posts].map((post) => [post.id, post])).values()]
        return { key, request, posts, pagination: result.pagination, error: null }
      })
    }).catch((error) => {
      if (active) setState((previous) => ({ ...previous, key, request, error, posts: previous.key === key ? previous.posts : [] }))
    })
    return () => { active = false }
  }, [authorId, communityId, key, page, request, saved, sort])

  const rows = state.key === key ? state.posts : []
  const posts = rows.map((post) => Object.hasOwn(postChanges, post.id) ? postChanges[post.id] : post)
    .filter((post) => post && (!saved || post.bookmarked) && (!communityId || post.communityId === communityId))

  return {
    posts, total: state.request === request && !state.error ? state.pagination?.total : undefined,
    status: state.request !== request ? 'loading' : state.error ? 'error' : 'success',
    error: state.request === request ? state.error : null,
    retry: () => setRetryKey((count) => count + 1),
    reloadFirstPage: () => { setPage(1); setRetryKey((count) => count + 1) },
    loadMore: () => setPage((count) => count + 1),
    changeSort: (value) => { setPage(1); setSort(value) },
    selectedSort: sort, canLoadMore: Boolean(state.key === key && state.pagination?.hasNextPage),
  }
}
