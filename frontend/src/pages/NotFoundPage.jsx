import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <main className="not-found">
      <span>404</span>
      <h1>Page not found</h1>
      <p>The requested AudienceIQ route does not exist.</p>
      <button className="primary-button" type="button" onClick={() => navigate('/app')}><ArrowLeft size={16} /> Return to workspace</button>
    </main>
  )
}
