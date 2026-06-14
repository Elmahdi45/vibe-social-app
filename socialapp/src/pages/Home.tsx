import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MessageCircle, Share2, Bookmark, MoreHorizontal,
  Image as ImageIcon, Send, X, ChevronDown, Edit2, Trash2, CornerDownRight
} from 'lucide-react'
import { postsAPI, usersAPI, friendsAPI, avatarUrl, mediaUrl, getUser, REACTION_EMOJIS } from '../api'
import AIAssistant from '../components/AIAssistant'
import ShareModal from '../components/ShareModal'
import StoriesBar from '../components/Stories'
import './Home.css'

interface Post {
  id: number; content: string; image_url?: string; edited: number; created_at: string
  user_id: number; first_name: string; last_name: string; username: string
  avatar_seed: string; avatar_url?: string; is_online?: number
  reactions_count: number; comments_count: number
  my_reaction: string | null; bookmarked: number
  reaction_summary: { emoji: string; count: number }[] | null
}
interface Comment {
  id: number; content: string; created_at: string; parent_id: number | null
  user_id: number; first_name: string; last_name: string; username: string
  avatar_seed: string; avatar_url?: string
  replies: Comment[]
}

function timeAgo(d: string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

// ── Reaction Picker ─────────────────────────────────────────────────────────
function ReactionPicker({ current, onPick }: { current: string | null; onPick: (e: string) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div className="reaction-wrap" ref={ref}>
      <button
        className={`action-btn ${current ? 'action-btn--reacted' : ''}`}
        onClick={() => setOpen(o => !o)}
        title="React"
      >
        {current ? REACTION_EMOJIS[current] : '🤍'}
      </button>
      {open && (
        <div className="reaction-picker">
          {Object.entries(REACTION_EMOJIS).map(([key, emoji]) => (
            <button
              key={key}
              className={`reaction-btn ${current === key ? 'reaction-btn--active' : ''}`}
              onClick={() => { onPick(key); setOpen(false) }}
              title={key}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Single Comment with replies ─────────────────────────────────────────────
function CommentItem({ comment, onReply }: { comment: Comment; onReply: (c: Comment) => void }) {
  const [showReplies, setShowReplies] = useState(false)
  return (
    <div className="comment">
      <img src={avatarUrl(comment)} alt="" className="comment-avatar" />
      <div className="comment-right">
        <div className="comment-body">
          <span className="comment-name">{comment.first_name} {comment.last_name}</span>
          <span className="comment-text"> {comment.content}</span>
        </div>
        <div className="comment-meta">
          <span className="comment-time">{timeAgo(comment.created_at)}</span>
          <button className="comment-reply-btn" onClick={() => onReply(comment)}>
            <CornerDownRight size={12} /> Reply
          </button>
          {comment.replies.length > 0 && (
            <button className="comment-reply-btn" onClick={() => setShowReplies(s => !s)}>
              {showReplies ? 'Hide' : `View ${comment.replies.length} repl${comment.replies.length > 1 ? 'ies' : 'y'}`}
            </button>
          )}
        </div>
        {showReplies && comment.replies.map(r => (
          <div key={r.id} className="comment comment--reply">
            <img src={avatarUrl(r)} alt="" className="comment-avatar comment-avatar--sm" />
            <div className="comment-right">
              <div className="comment-body">
                <span className="comment-name">{r.first_name} {r.last_name}</span>
                <span className="comment-text"> {r.content}</span>
              </div>
              <div className="comment-meta">
                <span className="comment-time">{timeAgo(r.created_at)}</span>
                <button className="comment-reply-btn" onClick={() => onReply(comment)}>
                  <CornerDownRight size={12} /> Reply
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Comment Section ─────────────────────────────────────────────────────────
function CommentSection({ postId }: { postId: number }) {
  const me = getUser()
  const [comments, setComments] = useState<Comment[]>([])
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<Comment | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    postsAPI.comments(postId).then(setComments).catch(console.error).finally(() => setLoading(false))
  }, [postId])

  const handleReply = (c: Comment) => {
    setReplyTo(c)
    setText(`@${c.username} `)
    inputRef.current?.focus()
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    setSubmitting(true)
    try {
      const c = await postsAPI.addComment(postId, text, replyTo?.id)
      if (replyTo) {
        setComments(prev => prev.map(p =>
          p.id === replyTo.id ? { ...p, replies: [...p.replies, c] } : p
        ))
      } else {
        setComments(prev => [...prev, c])
      }
      setText('')
      setReplyTo(null)
    } catch (err) { console.error(err) }
    finally { setSubmitting(false) }
  }

  return (
    <div className="comments-section">
      {loading ? <p className="comments-loading">Loading...</p> :
        comments.map(c => (
          <CommentItem key={c.id} comment={c} onReply={handleReply} />
        ))
      }
      {replyTo && (
        <div className="reply-indicator">
          <CornerDownRight size={13} />
          <span>Replying to <strong>@{replyTo.username}</strong></span>
          <button onClick={() => { setReplyTo(null); setText('') }}><X size={12} /></button>
        </div>
      )}
      <form className="comment-form" onSubmit={submit}>
        <img src={avatarUrl(me || {})} alt="" className="comment-avatar comment-avatar--sm" />
        <input
          ref={inputRef}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={replyTo ? `Reply to ${replyTo.first_name}...` : 'Write a comment...'}
          disabled={submitting}
        />
        <button type="submit" disabled={!text.trim() || submitting}><Send size={14} /></button>
      </form>
    </div>
  )
}

// ── Post Card ───────────────────────────────────────────────────────────────
function PostCard({ post, onDelete, onUpdate }: {
  post: Post
  onDelete: (id: number) => void
  onUpdate: (id: number, content: string) => void
}) {
  const me = getUser()
  const navigate = useNavigate()
  const [myReaction, setMyReaction] = useState<string | null>(post.my_reaction)
  const [reactCount, setReactCount] = useState(post.reactions_count)
  const [reactionSummary, setReactionSummary] = useState<{ emoji: string; count: number }[]>(post.reaction_summary || [])
  const [bookmarked, setBookmarked] = useState(!!post.bookmarked)
  const [showComments, setShowComments] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(post.content)
  const [commentsCount] = useState(post.comments_count)
  const [shareOpen, setShareOpen] = useState(false)
  const isVideo = post.image_url && (post.image_url.endsWith('.mp4') || post.image_url.endsWith('.mov'))
  const isMe = me?.id === post.user_id

  const handleReact = async (emoji: string) => {
    try {
      const res = await postsAPI.react(post.id, emoji)
      if (res.reacted) {
        if (!myReaction) setReactCount(n => n + 1)
        setMyReaction(emoji)
        setReactionSummary(prev => {
          const updated = [...prev]
          const existing = updated.find(r => r.emoji === emoji)
          if (existing) existing.count++
          else updated.push({ emoji, count: 1 })
          return updated
        })
      } else {
        setMyReaction(null)
        setReactCount(n => Math.max(0, n - 1))
        setReactionSummary(prev =>
          prev.map(r => r.emoji === emoji ? { ...r, count: Math.max(0, r.count - 1) } : r)
              .filter(r => r.count > 0)
        )
      }
    } catch {}
  }

  const handleBookmark = async () => {
    try {
      const res = await postsAPI.bookmark(post.id)
      setBookmarked(res.bookmarked)
    } catch {}
  }

  const saveEdit = async () => {
    if (!editText.trim()) return
    try {
      await postsAPI.update(post.id, editText)
      onUpdate(post.id, editText)
      setEditing(false)
    } catch {}
  }

  return (
    <article className="post-card animate-in">
      <div className="post-header">
        <div className="post-avatar-wrap" style={{ cursor: 'pointer' }} onClick={() => navigate(`/profile/${post.user_id}`)}>
          <img src={avatarUrl(post)} alt="" className="post-avatar" />
          {post.is_online === 1 && <span className="post-online-dot" />}
        </div>
        <div className="post-meta" style={{ cursor: 'pointer' }} onClick={() => navigate(`/profile/${post.user_id}`)}>
          <p className="post-name">{post.first_name} {post.last_name}</p>
          <p className="post-sub">@{post.username} · {timeAgo(post.created_at)}{post.edited ? ' · edited' : ''}</p>
        </div>
        {isMe && (
          <div className="post-menu-wrap">
            <button className="icon-btn ml-auto" onClick={() => setShowMenu(m => !m)}>
              <MoreHorizontal size={18} />
            </button>
            {showMenu && (
              <div className="post-menu">
                <button onClick={() => { setEditing(true); setShowMenu(false) }}>
                  <Edit2 size={14} /> Edit post
                </button>
                <button className="post-menu-delete" onClick={() => { onDelete(post.id); setShowMenu(false) }}>
                  <Trash2 size={14} /> Delete post
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {editing ? (
        <div className="edit-box">
          <textarea value={editText} onChange={e => setEditText(e.target.value)} rows={3} />
          <div className="edit-actions">
            <button className="edit-save" onClick={saveEdit}>Save</button>
            <button className="edit-cancel" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <p className="post-content">{post.content}</p>
      )}

      {post.image_url && (
        <div className="post-image-wrap">
          {isVideo
            ? <video src={mediaUrl(post.image_url)!} controls className="post-image" />
            : <img src={mediaUrl(post.image_url)!} alt="" className="post-image" loading="lazy" />
          }
        </div>
      )}

      {reactionSummary.filter(r => r.count > 0).length > 0 && (
        <div className="reaction-summary">
          {reactionSummary.filter(r => r.count > 0).map(r => (
            <span key={r.emoji} className="reaction-summary-item">
              {REACTION_EMOJIS[r.emoji]} {r.count}
            </span>
          ))}
        </div>
      )}

      <div className="post-actions">
        <ReactionPicker current={myReaction} onPick={handleReact} />
        <span className="action-count">{reactCount > 0 ? reactCount : ''}</span>
        <button className="action-btn" onClick={() => setShowComments(s => !s)}>
          <MessageCircle size={18} />
          <span>{commentsCount}</span>
          <ChevronDown size={13} style={{ transform: showComments ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
        </button>
        <button className="action-btn" onClick={() => setShareOpen(true)}><Share2 size={18} /></button>
        <button className={`action-btn ml-auto ${bookmarked ? 'action-btn--saved' : ''}`} onClick={handleBookmark}>
          <Bookmark size={18} fill={bookmarked ? 'currentColor' : 'none'} />
        </button>
      </div>

      {showComments && <CommentSection postId={post.id} />}
      {shareOpen && (
        <ShareModal
          postId={post.id}
          postContent={post.content}
          onClose={() => setShareOpen(false)}
        />
      )}
    </article>
  )
}

// ── Home Page ───────────────────────────────────────────────────────────────
// ✅ ONLY SHOWING MODIFIED Home() PART — everything else stays SAME

export default function Home() {
  const me = getUser()

  const [posts, setPosts] = useState<Post[]>([])
  const [suggestions, setSuggestions] = useState<any[]>([])
  const [friends, setFriends] = useState<any[]>([])

  const [postText, setPostText] = useState('')
  const [mediaFile, setMediaFile] = useState<File | null>(null)
  const [mediaPreview, setMediaPreview] = useState<string | null>(null)

  const [loadingPosts, setLoadingPosts] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [sentRequests, setSentRequests] = useState<number[]>([])
  const [showAI, setShowAI] = useState(false)

  // ✅ MENTION STATES
  const [mentionQuery, setMentionQuery] = useState('')
  const [showMentionBox, setShowMentionBox] = useState(false)
  const [mentionStart, setMentionStart] = useState<number | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    postsAPI.feed().then(setPosts).catch(console.error).finally(() => setLoadingPosts(false))
    usersAPI.suggestions().then(setSuggestions).catch(console.error)

    // ✅ GET FRIENDS FOR MENTION
    friendsAPI.list().then(setFriends).catch(console.error)
  }, [])

  // ✅ HANDLE TYPING + DETECT @
  const handlePostChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value
    const cursor = e.target.selectionStart

    setPostText(value)

    const textBefore = value.slice(0, cursor)
    const match = textBefore.match(/(^|\s)@([a-zA-Z0-9_.-]*)$/)

    if (match) {
      const query = match[2].toLowerCase()
      setMentionQuery(query)
      setMentionStart(cursor - query.length - 1)
      setShowMentionBox(true)
    } else {
      setShowMentionBox(false)
      setMentionQuery('')
      setMentionStart(null)
    }
  }

  // ✅ FILTER FRIENDS
  const filteredFriends = friends
    .filter(f => {
      if (!mentionQuery) return true

      const full = `${f.first_name} ${f.last_name}`.toLowerCase()
      const first = f.first_name.toLowerCase()
      const last = f.last_name.toLowerCase()
      const username = f.username.toLowerCase()

      return (
        first.startsWith(mentionQuery) ||
        last.startsWith(mentionQuery) ||
        full.startsWith(mentionQuery) ||
        username.startsWith(mentionQuery)
      )
    })
    .slice(0, 6)

  // ✅ INSERT MENTION
  const insertMention = (f: any) => {
    if (mentionStart === null) return

    const cursor = textareaRef.current?.selectionStart ?? postText.length

    const before = postText.slice(0, mentionStart)
    const after = postText.slice(cursor)

    const text = `@${f.first_name} ${f.last_name}`

    const newText = `${before}${text} ${after}`

    setPostText(newText)

    setShowMentionBox(false)
    setMentionQuery('')
    setMentionStart(null)

    setTimeout(() => {
      textareaRef.current?.focus()
      const pos = before.length + text.length + 1
      textareaRef.current?.setSelectionRange(pos, pos)
    }, 0)
  }

  const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setMediaFile(f)
    setMediaPreview(URL.createObjectURL(f))
  }

  const removeMedia = () => {
    setMediaFile(null)
    setMediaPreview(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!postText.trim()) return

    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('content', postText)
      if (mediaFile) fd.append('media', mediaFile)

      const newPost = await postsAPI.create(fd)

      setPosts(p => [newPost, ...p])
      setPostText('')
      setShowAI(false)
      removeMedia()
    } catch (err) {
      console.error(err)
    }
    finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="home-layout">
      <div className="feed-column">
        <StoriesBar />

        {/* ✅ COMPOSER */}
        <form className="composer animate-in" onSubmit={handlePost}>
          <img src={avatarUrl(me || {})} className="composer-avatar" />

          <div className="composer-body" style={{ position: 'relative' }}>
            
            <textarea
              ref={textareaRef}
              placeholder="What's on your mind?"
              value={postText}
              onChange={handlePostChange}
              rows={showAI ? 3 : 2}
            />

            {/* ✅ MENTION DROPDOWN */}
            {showMentionBox && filteredFriends.length > 0 && (
              <div className="mention-box">
                {filteredFriends.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    className="mention-item"
                    onClick={() => insertMention(f)}
                  >
                    <img src={avatarUrl(f)} className="mention-avatar" />
                    <div className="mention-info">
                      <p>{f.first_name} {f.last_name}</p>
                      <span>@{f.username}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* MEDIA */}
            {mediaPreview && (
              <div className="media-preview">
                {mediaFile?.type.startsWith('video')
                  ? <video src={mediaPreview} className="media-preview-img" controls />
                  : <img src={mediaPreview} className="media-preview-img" />
                }
                <button type="button" className="media-remove" onClick={removeMedia}>
                  <X size={14} />
                </button>
              </div>
            )}

            {showAI && <AIAssistant currentText={postText} onApply={setPostText} />}

            <div className="composer-actions">
              <div className="composer-tools">
                <button type="button" className="icon-btn" onClick={() => fileRef.current?.click()}>
                  <ImageIcon size={18} />
                </button>

                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,video/mp4,video/quicktime"
                  style={{ display: 'none' }}
                  onChange={handleMediaChange}
                />

                <button
                  type="button"
                  className={`ai-trigger-btn ${showAI ? 'ai-trigger-btn--active' : ''}`}
                  onClick={() => setShowAI(s => !s)}
                >
                  ✨ <span>AI</span>
                </button>
              </div>

              <button className="post-btn" type="submit" disabled={!postText.trim() || submitting}>
                {submitting ? '...' : <><Send size={15} /> Post</>}
              </button>
            </div>
          </div>
        </form>

        {/* POSTS */}
        {posts.map(p => (
          <PostCard key={p.id} post={p} onDelete={() => {}} onUpdate={() => {}} />
        ))}
      </div>
    </div>
  )
}