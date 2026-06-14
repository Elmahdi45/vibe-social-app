import { useState, useEffect, useRef, useCallback } from 'react'
import { Send, MessageCircle, Image as ImageIcon, X, ArrowLeft, Trash2, Copy, Reply, Plus } from 'lucide-react'
import { messagesAPI, friendsAPI, avatarUrl, mediaUrl, getUser, getToken } from '../api'
import ConfirmDialog from '../components/ConfirmDialog'
import { useToast } from '../components/Toast'
import './Chat.css'

interface Message {
  id: number; content: string; image_url?: string; created_at: string
  sender_id: number; receiver_id: number
  first_name: string; last_name: string; username: string
  avatar_seed: string; avatar_url?: string
  shared_post_id?: number
  shared_post_content?: string
  shared_post_image?: string
  shared_post_author_first?: string
  shared_post_author_last?: string
  shared_post_author_username?: string
  reply_to?: string
  reactions?: Record<string, number>
  my_reaction?: string
}
interface Conversation {
  id: number; first_name: string; last_name: string; username: string
  avatar_seed: string; avatar_url?: string
  last_message?: string; unread_count?: number
}

function timeAgo(d: string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return new Date(d).toLocaleDateString()
}

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢']
const ALL_EMOJI_ROWS = [
  ['😀', '😂', '😍', '🤩', '😎', '🥰', '😘', '🤗'],
  ['😅', '🙄', '😒', '😡', '😭', '😤', '🥺', '😱'],
  ['🎉', '🔥', '💯', '✨', '❤️', '💔', '👏', '🙌'],
  ['👍', '👎', '🤝', '💪', '🖤', '💜', '💙', '💚'],
  ['🍕', '🎂', '🍺', '🎮', '🏆', '🎵', '💃', '🚀'],
]

interface ContextMenu {
  x: number; y: number; message: Message
}

export default function Chat() {
  const me = getUser()
  const { showToast } = useToast()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [friends, setFriends] = useState<Conversation[]>([])
  const [selected, setSelected] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [mediaFile, setMediaFile] = useState<File | null>(null)
  const [mediaPreview, setMediaPreview] = useState<string | null>(null)
  const [isTyping, setIsTyping] = useState(false)
  const [connected, setConnected] = useState(false)
  const [mobileView, setMobileView] = useState<'list' | 'thread'>('list')
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [confirmDeleteConvo, setConfirmDeleteConvo] = useState(false)
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState<{ msg: Message; scope: 'me' | 'all' } | null>(null)
  const ws = useRef<WebSocket | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const contextMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const token = getToken()
    const socket = new WebSocket(`ws://localhost:5000/ws?token=${token}`)
    ws.current = socket
    socket.onopen = () => setConnected(true)
    socket.onclose = () => setConnected(false)
    socket.onerror = () => setConnected(false)
    socket.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data)
        if (data.type === 'message') {
          setMessages(prev => [...prev, data.message])
          setConversations(prev => {
            const exists = prev.find(c => c.id === data.message.sender_id)
            if (!exists) return prev
            return [{ ...exists, last_message: data.message.content }, ...prev.filter(c => c.id !== data.message.sender_id)]
          })
        }
        if (data.type === 'message_sent') setMessages(prev => [...prev, data.message])
        if (data.type === 'typing') {
          setIsTyping(true)
          if (typingTimer.current) clearTimeout(typingTimer.current)
          typingTimer.current = setTimeout(() => setIsTyping(false), 2000)
        }
      } catch { }
    }
    return () => socket.close()
  }, [])

  useEffect(() => {
    messagesAPI.conversations().then(setConversations).catch(console.error)
    friendsAPI.list().then(setFriends).catch(console.error)
  }, [])

  useEffect(() => {
    if (!selected) return
    setMessages([])
    messagesAPI.thread(selected.id).then(setMessages).catch(console.error)
  }, [selected])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  // Close context menu on outside click
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null)
        setShowEmojiPicker(false)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    setMediaFile(f); setMediaPreview(URL.createObjectURL(f))
  }
  const removeMedia = () => { setMediaFile(null); setMediaPreview(null); if (fileRef.current) fileRef.current.value = '' }

  const sendMessage = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if ((!text.trim() && !mediaFile) || !selected) return
    if (mediaFile) {
      try {
        const fd = new FormData()
        if (text.trim()) fd.append('content', text.trim())
        fd.append('media', mediaFile)
        const msg = await messagesAPI.sendWithMedia(selected.id, fd)
        setMessages(prev => [...prev, msg]); setText(''); removeMedia()
      } catch (err) { console.error(err) }
      return
    }
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type: 'message', receiver_id: selected.id, content: text.trim() }))
    } else {
      try { const msg = await messagesAPI.send(selected.id, text.trim()); setMessages(prev => [...prev, msg]) } catch (err) { console.error(err) }
    }
    setText(''); setReplyTo(null)
  }, [text, mediaFile, selected])

  const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
    setText(e.target.value)
    if (ws.current?.readyState === WebSocket.OPEN && selected)
      ws.current.send(JSON.stringify({ type: 'typing', receiver_id: selected.id }))
  }

  const openContextMenu = (e: React.MouseEvent, msg: Message) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY, message: msg })
    setShowEmojiPicker(false)
  }

  const onTouchStart = (e: React.TouchEvent, msg: Message) => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current)
    const touch = e.touches[0]
    const x = touch.clientX
    const y = touch.clientY
    longPressTimer.current = setTimeout(() => {
      setContextMenu({ x, y, message: msg })
      setShowEmojiPicker(false)
      if (navigator.vibrate) navigator.vibrate(50)
    }, 500)
  }

  const onTouchEnd = () => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current)
  }

  const getContextMenuStyle = (): React.CSSProperties => {
    if (!contextMenu) return {}
    const isMobile = window.innerWidth <= 768

    if (isMobile) {
      return {
        position: 'fixed',
        bottom: '90px',          // above bottom nav
        left: '16px',
        right: '16px',
        width: 'auto',
        maxWidth: '100%',
        transform: 'none',       // remove the translateX(-50%) centering issue
        zIndex: 9999,
      }
    }

    const { x, y } = contextMenu
    const style: React.CSSProperties = {}
    if (x > window.innerWidth - 220) style.right = `${window.innerWidth - x}px`
    else style.left = `${x}px`
    if (y > window.innerHeight - 340) style.bottom = `${window.innerHeight - y}px`
    else style.top = `${y}px`

    return style
  }

  const handleReact = async (emoji: string) => {
    if (!contextMenu) return
    const msg = contextMenu.message
    try {
      await messagesAPI.reactToMessage(msg.id, emoji)
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, my_reaction: m.my_reaction === emoji ? undefined : emoji } : m))
      showToast(`Reacted with ${emoji}`, 'info')
    } catch { }
    setContextMenu(null); setShowEmojiPicker(false)
  }

  const handleCopy = () => {
    if (!contextMenu) return
    navigator.clipboard.writeText(contextMenu.message.content || '')
    showToast('Message copied', 'success', '📋')
    setContextMenu(null)
  }

  const handleReply = () => {
    if (!contextMenu) return
    setReplyTo(contextMenu.message)
    setContextMenu(null)
  }

  const handleDeleteMsg = async (scope: 'me' | 'all') => {
    if (!contextMenu) return
    setConfirmDeleteMsg({ msg: contextMenu.message, scope })
    setContextMenu(null)
  }

  const doDeleteMsg = async () => {
    if (!confirmDeleteMsg) return
    try {
      await messagesAPI.deleteMessage(confirmDeleteMsg.msg.id, confirmDeleteMsg.scope)
      setMessages(prev => prev.filter(m => m.id !== confirmDeleteMsg.msg.id))
      showToast('Message deleted', 'info', '🗑️')
    } catch { showToast('Failed to delete message', 'error') }
    setConfirmDeleteMsg(null)
  }

  const doDeleteConversation = async () => {
    if (!selected) return
    try {
      await messagesAPI.deleteConversation(selected.id)
      setConversations(prev => prev.filter(c => c.id !== selected.id))
      setMessages([])
      showToast(`Conversation with ${selected.first_name} deleted`, 'info', '🗑️')
      setSelected(null)
      setMobileView('list')
    } catch { showToast('Failed to delete conversation', 'error') }
    setConfirmDeleteConvo(false)
  }

  const allContacts: Conversation[] = [
    ...conversations,
    ...friends.filter(f => !conversations.find(c => c.id === f.id))
  ]

  return (
    <div className={`chat-layout chat-layout--${mobileView}`}>
      {/* Confirm dialogs */}
      {confirmDeleteConvo && selected && (
        <ConfirmDialog
          title="Delete conversation"
          message={`Delete your entire conversation with ${selected.first_name} ${selected.last_name}? This cannot be undone.`}
          confirmLabel="Delete"
          danger
          onConfirm={doDeleteConversation}
          onCancel={() => setConfirmDeleteConvo(false)}
        />
      )}
      {confirmDeleteMsg && (
        <ConfirmDialog
          title={confirmDeleteMsg.scope === 'all' ? 'Delete for everyone' : 'Delete for me'}
          message={confirmDeleteMsg.scope === 'all'
            ? 'This message will be permanently deleted for everyone.'
            : 'This message will be removed from your view only.'}
          confirmLabel="Delete"
          danger
          onConfirm={doDeleteMsg}
          onCancel={() => setConfirmDeleteMsg(null)}
        />
      )}

      {/* Floating context menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="msg-context-menu"
          style={getContextMenuStyle()}
        >
          {/* Quick reactions */}
          <div className="msg-reactions-row">
            {QUICK_REACTIONS.map(e => (
              <button key={e} className="msg-reaction-btn" onClick={() => handleReact(e)}>{e}</button>
            ))}
            <button className="msg-reaction-btn msg-reaction-btn--plus" onClick={() => setShowEmojiPicker(v => !v)}>
              <Plus size={14} />
            </button>
          </div>

          {/* Full emoji picker */}
          {showEmojiPicker && (
            <div className="msg-emoji-picker">
              {ALL_EMOJI_ROWS.map((row, i) => (
                <div key={i} className="msg-emoji-row">
                  {row.map(e => (
                    <button key={e} className="msg-reaction-btn" onClick={() => handleReact(e)}>{e}</button>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Actions */}
          <div className="msg-context-actions">
            <button className="msg-ctx-item" onClick={handleReply}><Reply size={15} /> Reply</button>
            <button className="msg-ctx-item" onClick={handleCopy}><Copy size={15} /> Copy</button>
            <button className="msg-ctx-item msg-ctx-item--danger" onClick={() => handleDeleteMsg('me')}>
              <Trash2 size={15} /> Delete for me
            </button>
            {contextMenu.message.sender_id === me?.id && (
              <button className="msg-ctx-item msg-ctx-item--danger" onClick={() => handleDeleteMsg('all')}>
                <Trash2 size={15} /> Delete for everyone
              </button>
            )}
          </div>
        </div>
      )}

      {/* Conversations sidebar */}
      <div className="chat-sidebar">
        <div className="chat-sidebar-header">
          <h1>Messages</h1>
          <span className={`ws-dot ${connected ? 'ws-dot--on' : ''}`} title={connected ? 'Live' : 'Offline'} />
        </div>
        <div className="chat-list">
          {allContacts.length === 0 && (
            <div className="chat-empty-side"><MessageCircle size={32} /><p>Add friends to start chatting</p></div>
          )}
          {allContacts.map(c => (
            <button key={c.id} className={`chat-contact ${selected?.id === c.id ? 'chat-contact--active' : ''}`}
              onClick={() => { setSelected(c); setMobileView('thread') }}>
              <img src={avatarUrl(c)} alt="" className="chat-contact-avatar" />
              <div className="chat-contact-info">
                <p className="chat-contact-name">{c.first_name} {c.last_name}</p>
                {c.last_message && <p className="chat-contact-last">{c.last_message}</p>}
              </div>
              {(c.unread_count ?? 0) > 0 && <span className="chat-unread">{c.unread_count}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Thread panel */}
      <div className="chat-thread">
        {!selected ? (
          <div className="chat-empty">
            <MessageCircle size={48} />
            <h2>Select a conversation</h2>
            <p>Choose a friend from the list to start chatting</p>
          </div>
        ) : (
          <>
            <div className="chat-thread-header">
              <button className="chat-back-btn" onClick={() => setMobileView('list')} aria-label="Back">
                <ArrowLeft size={20} />
              </button>
              <img src={avatarUrl(selected)} alt="" className="chat-thread-avatar" />
              <div style={{ flex: 1 }}>
                <p className="chat-thread-name">{selected.first_name} {selected.last_name}</p>
                <p className="chat-thread-handle">@{selected.username}</p>
              </div>
              <button className="chat-delete-convo-btn" title="Delete conversation"
                onClick={() => setConfirmDeleteConvo(true)}>
                <Trash2 size={17} />
              </button>
            </div>

            <div className="chat-messages">
              {messages.map(m => {
                const isMine = m.sender_id === me?.id
                const isVideo = m.image_url && (m.image_url.endsWith('.mp4') || m.image_url.endsWith('.mov'))
                const hasSharedPost = !!m.shared_post_id
                return (
                  <div
                    key={m.id}
                    className={`chat-msg ${isMine ? 'chat-msg--mine' : 'chat-msg--theirs'}`}
                    onContextMenu={e => openContextMenu(e, m)}
                    onTouchStart={e => onTouchStart(e, m)}
                    onTouchEnd={onTouchEnd}
                    onTouchMove={onTouchEnd}
                  >
                    {!isMine && <img src={avatarUrl(m)} alt="" className="chat-msg-avatar" />}
                    <div className="chat-msg-body">
                      <div className={`chat-msg-bubble ${m.image_url ? 'chat-msg-bubble--media' : ''} ${hasSharedPost ? 'chat-msg-bubble--shared' : ''}`}>
                        {m.reply_to && (
                          <div className="chat-reply-preview">
                            <span className="chat-reply-bar" />
                            <p>{m.reply_to}</p>
                          </div>
                        )}
                        {hasSharedPost && (
                          <div className="chat-shared-post">
                            {m.shared_post_image && <img src={mediaUrl(m.shared_post_image)!} alt="" className="chat-shared-post-img" />}
                            <div className="chat-shared-post-body">
                              <p className="chat-shared-post-author">@{m.shared_post_author_username}</p>
                              <p className="chat-shared-post-content">
                                {m.shared_post_content && m.shared_post_content.length > 100
                                  ? m.shared_post_content.slice(0, 100) + '…' : m.shared_post_content}
                              </p>
                            </div>
                          </div>
                        )}
                        {m.image_url && (isVideo
                          ? <video src={mediaUrl(m.image_url)!} controls className="chat-msg-media" />
                          : <img src={mediaUrl(m.image_url)!} alt="" className="chat-msg-media" />)}
                        {m.content && <p>{m.content}</p>}
                        <span className="chat-msg-time">{timeAgo(m.created_at)}</span>
                      </div>
                      {m.my_reaction && (
                        <div className={`chat-msg-reaction ${isMine ? 'chat-msg-reaction--mine' : ''}`}>
                          {m.my_reaction}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
              {isTyping && (
                <div className="chat-msg chat-msg--theirs">
                  <div className="chat-msg-bubble chat-typing"><span /><span /><span /></div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Reply preview */}
            {replyTo && (
              <div className="chat-reply-bar-preview">
                <Reply size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <p className="chat-reply-bar-text">Replying to: <em>{replyTo.content?.slice(0, 60)}</em></p>
                <button className="chat-reply-clear" onClick={() => setReplyTo(null)}><X size={14} /></button>
              </div>
            )}

            {mediaPreview && (
              <div className="chat-media-preview">
                <img src={mediaPreview} alt="" className="chat-media-thumb" />
                <button className="chat-media-remove" onClick={removeMedia}><X size={14} /></button>
                <span className="chat-media-label">{mediaFile?.name}</span>
              </div>
            )}

            <input ref={fileRef} type="file" accept="image/*,video/mp4" style={{ display: 'none' }} onChange={handleMediaChange} />

            <form className="chat-input-bar" onSubmit={sendMessage}>
              <button type="button" className="chat-attach-btn" onClick={() => fileRef.current?.click()} title="Send image">
                <ImageIcon size={18} />
              </button>
              <input
                type="text"
                value={text}
                onChange={handleTyping}
                placeholder={`Message ${selected.first_name}...`}
              />
              <button type="submit" disabled={!text.trim() && !mediaFile}><Send size={18} /></button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
