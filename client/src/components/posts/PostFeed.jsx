import { usePostListing } from '../../hooks/usePostListing.js'
import { FEED_SORTS } from '../../utils/constants.js'
import PostCard from './PostCard.jsx'

export default function PostFeed({ initialSort, communityId, authorId, saved, showTabs = true, emptyMessage = 'There are no posts here yet.' }) {
  const listing = usePostListing({ initialSort, communityId, authorId, saved })
  return (
    <section>
      {showTabs ? (
        <div className="feed-tabs" aria-label="Sort posts">
          {FEED_SORTS.map((item) => (
            <button type="button" key={item.id} aria-pressed={listing.selectedSort === item.id} onClick={() => listing.changeSort(item.id)}
              className={'feed-tab ' + (listing.selectedSort === item.id ? 'feed-tab-active' : '')}>{item.label}</button>
          ))}
        </div>
      ) : null}
      <div className="space-y-3">{listing.posts.map((post) => <PostCard key={post.id} post={post} />)}</div>
      {listing.status === 'loading' ? <div className="empty-state mt-3" role="status">Loading posts…</div> : null}
      {listing.error ? <div className="empty-state mt-3" role="alert">{listing.error.message}
        <button type="button" className="button-secondary mx-auto mt-3" onClick={listing.retry}>Retry</button>
      </div> : null}
      {listing.status === 'success' && !listing.posts.length ? <div className="empty-state">{emptyMessage}</div> : null}
      {listing.canLoadMore && listing.status === 'success' ? <button type="button" className="button-secondary mt-4 w-full" onClick={listing.loadMore}>Load more posts</button> : null}
    </section>
  )
}
