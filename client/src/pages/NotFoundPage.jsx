import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <section className="surface-panel py-12 text-center"><Compass className="mx-auto mb-3 text-primary" size={28} />
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">
        The page you are looking for does not exist.
      </p>
      <Link to="/" className="button-primary mt-5">
        Back to home
      </Link>
    </section>
  )
}
