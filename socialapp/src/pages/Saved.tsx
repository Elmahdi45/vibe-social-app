import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bookmark } from 'lucide-react'
import { postsAPI, avatarUrl, mediaUrl } from '../api'
import './Saved.css'

interface Post {
  id: number; content: string; image_url?: string; created_at: string
  user_id: number; first_name: string; last_name: string; username: string
  avatar_seed: string; avatar_url?: string
  reactions_count: number; comments_count: number
}

function timeAgo(d: string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s/60)}m ago`
  if (s < 86400) return `${Math.floor(s/3600)}h ago`
  return `${Math.floor(s/86400)}d ago`
}

export default function Saved() {
  const navigate = useNavigate()
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    postsAPI.bookmarks().then(setPosts).catch(console.error).finally(() => setLoading(false))
  }, [])

  const unsave = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation()
    await postsAPI.bookmark(id)
    setPosts(p => p.filter(x => x.id !== id))
  }

  return (
    <div className="saved-page animate-in">
      <div className="saved-header">
        <Bookmark size={22} />
        <h1>Saved Posts</h1>
        <span className="saved-count">{posts.length}</span>
      </div>

      {loading ? (
        <div className="saved-loading">
          {[1,2,3].map(i => <div key={i} className="saved-skeleton" />)}
        </div>
      ) : posts.length === 0 ? (
        <div className="saved-empty">
          <Bookmark size={48} />
          <p>No saved posts</p>
          <span>Tap the bookmark icon on any post to save it here.</span>
        </div>
      ) : (
        <div className="saved-grid">
          {posts.map(p => (
            <div key={p.id} className="saved-card" onClick={() => navigate(`/profile/${p.user_id}`)}>
              <div className="saved-card-header">
                <img src={avatarUrl(p)} alt="" className="saved-card-avatar" />
                <div>
                  <p className="saved-card-name">{p.first_name} {p.last_name}</p>
                  <p className="saved-card-time">{timeAgo(p.created_at)}</p>
                </div>
                <button
                  className="saved-card-remove"
                  onClick={e => unsave(e, p.id)}
                  title="Remove from saved"
                >
                  <Bookmark size={16} fill="currentColor" />
                </button>
              </div>

              <p className="saved-card-content">{p.content}</p>

              {p.image_url && (
                <div className="saved-card-image-wrap">
                  {p.image_url.endsWith('.mp4')
                    ? <video src={mediaUrl(p.image_url)!} className="saved-card-image" />
                    : <img src={mediaUrl(p.image_url)!} alt="" className="saved-card-image" />
                  }
                </div>
              )}

              <div className="saved-card-stats">
                <span>❤️ {p.reactions_count}</span>
                <span>💬 {p.comments_count}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
