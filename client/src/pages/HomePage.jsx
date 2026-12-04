import HomeDashboard from '../components/home/HomeDashboard.jsx'
import HomeDiscovery from '../components/home/HomeDiscovery.jsx'
import QuickComposer from '../components/home/QuickComposer.jsx'
import PostFeed from '../components/posts/PostFeed.jsx'

export default function HomePage() {
  return (
    <div className="home-dashboard">
      <header className="home-intro">
        <h1>Your world, connected.</h1>
        <p>Catch up with the people and spaces you care about.</p>
      </header>
      <HomeDashboard />
      <div className="home-stream">
        <div className="home-feed">
          <QuickComposer />
          <PostFeed initialSort="latest" heading="Your Feed" editorial />
        </div>
        <HomeDiscovery />
      </div>
    </div>
  )
}
