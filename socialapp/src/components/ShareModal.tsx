import { useState, useEffect } from 'react'
import { X, Search, Send, Check } from 'lucide-react'
import { friendsAPI, messagesAPI, avatarUrl } from '../api'
import './ShareModal.css'

interface Friend {
  id: number
  first_name: string
  last_name: string
  username: string
  avatar_seed: string
  avatar_url?: string
}

interface Props {
  postId: number
  postContent: string
  onClose: () => void
}

export default function ShareModal({ postId, postContent, onClose }: Props) {
  const [friends, setFriends] = useState<Friend[]>([])
  const [filtered, setFiltered] = useState<Friend[]>([])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    friendsAPI.list()
      .then(data => { setFriends(data); setFiltered(data) })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!search.trim()) {
      setFiltered(friends)
    } else {
      const q = search.toLowerCase()
      setFiltered(friends.filter(f =>
        `${f.first_name} ${f.last_name} ${f.username}`.toLowerCase().includes(q)
      ))
    }
  }, [search, friends])

  const toggle = (id: number) => {
    setSelected(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  const handleSend = async () => {
    if (selected.length === 0) return
    setSending(true)
    try {
      // Send the post to each selected friend
      await Promise.all(
        selected.map(userId =>
          messagesAPI.sharePost(userId, postId, message.trim() || undefined)
        )
      )
      setSent(true)
      setTimeout(() => onClose(), 1200)
    } catch (err) {
      console.error(err)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="share-overlay" onClick={onClose}>
      <div className="share-modal" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="share-header">
          <h2>Share post</h2>
          <button className="share-close" onClick={onClose}><X size={18} /></button>
        </div>

        {/* Post preview */}
        <div className="share-post-preview">
          <p>"{postContent.length > 80 ? postContent.slice(0, 80) + '…' : postContent}"</p>
        </div>

        {/* Search friends */}
        <div className="share-search">
          <Search size={15} className="share-search-icon" />
          <input
            type="text"
            placeholder="Search friends..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
          />
        </div>

        {/* Friends list */}
        <div className="share-friends-list">
          {loading ? (
            <div className="share-loading">
              {[1,2,3].map(i => <div key={i} className="share-skeleton" />)}
            </div>
          ) : filtered.length === 0 ? (
            <p className="share-empty">
              {friends.length === 0 ? 'Add friends to share with them' : 'No friends match your search'}
            </p>
          ) : (
            filtered.map(f => (
              <button
                key={f.id}
                className={`share-friend ${selected.includes(f.id) ? 'share-friend--selected' : ''}`}
                onClick={() => toggle(f.id)}
              >
                <img src={avatarUrl(f)} alt="" className="share-friend-avatar" />
                <div className="share-friend-info">
                  <p className="share-friend-name">{f.first_name} {f.last_name}</p>
                  <p className="share-friend-handle">@{f.username}</p>
                </div>
                <div className={`share-check ${selected.includes(f.id) ? 'share-check--on' : ''}`}>
                  {selected.includes(f.id) && <Check size={13} />}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Optional message */}
        {selected.length > 0 && (
          <input
            className="share-message-input"
            type="text"
            placeholder="Add a message... (optional)"
            value={message}
            onChange={e => setMessage(e.target.value)}
            maxLength={300}
          />
        )}

        {/* Send button */}
        <button
          className={`share-send-btn ${sent ? 'share-send-btn--sent' : ''}`}
          onClick={handleSend}
          disabled={selected.length === 0 || sending || sent}
        >
          {sent ? (
            <><Check size={16} /> Sent!</>
          ) : sending ? (
            <span className="spinner" style={{ width: 16, height: 16 }} />
          ) : (
            <>
              <Send size={16} />
              Send to {selected.length > 0 ? `${selected.length} friend${selected.length > 1 ? 's' : ''}` : '...'}
            </>
          )}
        </button>
      </div>
    </div>
  )
}
