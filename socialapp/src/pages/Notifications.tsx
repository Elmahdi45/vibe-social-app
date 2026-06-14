import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Heart, MessageCircle, UserPlus, UserCheck, AtSign, CheckCheck } from 'lucide-react'
import { notificationsAPI, avatarUrl } from '../api'
import './Notifications.css'

interface Notif {
  id: number; type: string; read_at: string | null; created_at: string
  actor_id: number; first_name: string; last_name: string; username: string
  avatar_seed: string; avatar_url?: string
  post_id?: number; post_preview?: string
}

function timeAgo(d: string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

const ICONS: Record<string, { icon: React.ReactNode; color: string; text: string }> = {
  like:           { icon: <Heart size={14} />,         color: '#ff6b9d', text: 'liked your post' },
  reaction:       { icon: <Heart size={14} />,         color: '#ff6b9d', text: 'reacted to your post' },
  comment:        { icon: <MessageCircle size={14} />, color: '#7c5cfc', text: 'commented on your post' },
  reply:          { icon: <AtSign size={14} />,        color: '#7c5cfc', text: 'replied to your comment' },
  friend_request: { icon: <UserPlus size={14} />,      color: '#5cf0fc', text: 'sent you a friend request' },
  friend_accept:  { icon: <UserCheck size={14} />,     color: '#22c55e', text: 'accepted your friend request' },
  message:        { icon: <MessageCircle size={14} />, color: '#fc5c9c', text: 'sent you a message' },
}

export default function Notifications() {
  const navigate = useNavigate()
  const [notifs, setNotifs] = useState<Notif[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    notificationsAPI.list()
      .then(setNotifs)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const markAllRead = async () => {
    await notificationsAPI.readAll()
    setNotifs(n => n.map(x => ({ ...x, read_at: new Date().toISOString() })))
  }

  const handleClick = async (n: Notif) => {
    if (!n.read_at) {
      await notificationsAPI.readOne(n.id)
      setNotifs(prev => prev.map(x => x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x))
    }
    if (n.type === 'message') navigate('/chat')
    else if (n.post_id) navigate(`/profile/${n.actor_id}`)
    else if (n.type === 'friend_request') navigate('/friends')
    else navigate(`/profile/${n.actor_id}`)
  }

  const unread = notifs.filter(n => !n.read_at).length

  return (
    <div className="notif-page animate-in">
      <div className="notif-header">
        <div className="notif-title">
          <Bell size={22} />
          <h1>Notifications</h1>
          {unread > 0 && <span className="notif-badge">{unread}</span>}
        </div>
        {unread > 0 && (
          <button className="mark-read-btn" onClick={markAllRead}>
            <CheckCheck size={15} /> Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <div className="notif-loading">
          {[1,2,3,4].map(i => <div key={i} className="notif-skeleton" />)}
        </div>
      ) : notifs.length === 0 ? (
        <div className="notif-empty">
          <Bell size={48} />
          <p>No notifications yet</p>
          <span>When someone likes, comments, or adds you as a friend, you'll see it here.</span>
        </div>
      ) : (
        <div className="notif-list">
          {notifs.map(n => {
            const info = ICONS[n.type] || ICONS.comment
            return (
              <div
                key={n.id}
                className={`notif-item ${!n.read_at ? 'notif-item--unread' : ''}`}
                onClick={() => handleClick(n)}
              >
                <div className="notif-avatar-wrap">
                  <img src={avatarUrl(n)} alt="" className="notif-avatar" />
                  <span className="notif-type-icon" style={{ background: info.color }}>
                    {info.icon}
                  </span>
                </div>
                <div className="notif-body">
                  <p className="notif-text">
                    <strong>{n.first_name} {n.last_name}</strong> {info.text}
                  </p>
                  {n.post_preview && (
                    <p className="notif-preview">"{n.post_preview.slice(0, 60)}{n.post_preview.length > 60 ? '...' : ''}"</p>
                  )}
                  <span className="notif-time">{timeAgo(n.created_at)}</span>
                </div>
                {!n.read_at && <span className="notif-dot" />}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
