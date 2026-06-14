import { useState, useEffect, useRef, useCallback } from 'react'
import { Plus, X, ChevronLeft, ChevronRight, Eye, Trash2 } from 'lucide-react'
import { storiesAPI, avatarUrl, mediaUrl, getUser } from '../api'
import './Stories.css'

// ── Types ──────────────────────────────────────────────────────────────────
interface Story {
  id: number
  media_url: string
  media_type: 'image' | 'video'
  caption: string | null
  expires_at: string
  created_at: string
  view_count: number
  viewed_by_me: boolean
}

interface StoryGroup {
  user_id: number
  first_name: string
  last_name: string
  username: string
  avatar_seed: string
  avatar_url?: string
  has_unviewed: boolean
  stories: Story[]
}

// ── Story Viewer (full-screen modal) ───────────────────────────────────────
function StoryViewer({
  groups,
  startGroupIndex,
  onClose,
  onDelete,
}: {
  groups: StoryGroup[]
  startGroupIndex: number
  onClose: () => void
  onDelete: (storyId: number, userId: number) => void
}) {
  const me = getUser()
  const [groupIdx, setGroupIdx] = useState(startGroupIndex)
  const [storyIdx, setStoryIdx] = useState(0)
  const [progress, setProgress] = useState(0)
  const [viewers, setViewers] = useState<any[]>([])
  const [showViewers, setShowViewers] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const DURATION = 5000 // 5 seconds per story

  const group = groups[groupIdx]
  const story = group?.stories[storyIdx]
  const isMe = group?.user_id === me?.id

  // Mark as viewed & load viewers when story changes
  useEffect(() => {
    if (!story) return
    setProgress(0)
    setShowViewers(false)

    if (!story.viewed_by_me) {
      storiesAPI.view(story.id).catch(() => {})
    }

    if (isMe) {
      storiesAPI.viewers(story.id).then(setViewers).catch(() => {})
    }
  }, [story?.id, isMe])

  // Progress bar
  useEffect(() => {
    if (!story || story.media_type === 'video') return
    if (timerRef.current) clearInterval(timerRef.current)

    const tick = 100
    timerRef.current = setInterval(() => {
      setProgress(p => {
        if (p >= 100) {
          advance()
          return 0
        }
        return p + (tick / DURATION) * 100
      })
    }, tick)

    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [story?.id])

  const advance = useCallback(() => {
    const currentGroup = groups[groupIdx]
    if (!currentGroup) return
    if (storyIdx < currentGroup.stories.length - 1) {
      setStoryIdx(i => i + 1)
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx(g => g + 1)
      setStoryIdx(0)
    } else {
      onClose()
    }
  }, [groupIdx, storyIdx, groups, onClose])

  const goBack = useCallback(() => {
    if (storyIdx > 0) {
      setStoryIdx(i => i - 1)
    } else if (groupIdx > 0) {
      setGroupIdx(g => g - 1)
      setStoryIdx(groups[groupIdx - 1].stories.length - 1)
    }
  }, [groupIdx, storyIdx, groups])

  const handleDelete = async () => {
    if (!story) return
    try {
      await storiesAPI.delete(story.id)
      onDelete(story.id, group.user_id)
      advance()
    } catch {}
  }

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') advance()
      if (e.key === 'ArrowLeft')  goBack()
      if (e.key === 'Escape')     onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [advance, goBack, onClose])

  if (!group || !story) return null

  return (
    <div className="story-viewer-overlay" onClick={onClose}>
      <div className="story-viewer" onClick={e => e.stopPropagation()}>

        {/* Progress bars */}
        <div className="story-progress-bars">
          {group.stories.map((s, i) => (
            <div key={s.id} className="story-progress-track">
              <div
                className="story-progress-fill"
                style={{
                  width: i < storyIdx ? '100%'
                       : i === storyIdx ? `${progress}%`
                       : '0%'
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="story-viewer-header">
          <img src={avatarUrl(group)} alt="" className="story-viewer-avatar" />
          <div className="story-viewer-meta">
            <p className="story-viewer-name">{group.first_name} {group.last_name}</p>
            <p className="story-viewer-time">
              {new Date(story.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>

          {isMe && (
            <>
              <button className="story-icon-btn" onClick={() => setShowViewers(s => !s)} title="Viewers">
                <Eye size={18} />
                <span>{story.view_count}</span>
              </button>
              <button className="story-icon-btn story-icon-btn--danger" onClick={handleDelete} title="Delete story">
                <Trash2 size={18} />
              </button>
            </>
          )}
          <button className="story-icon-btn" onClick={onClose}><X size={20} /></button>
        </div>

        {/* Media */}
        <div className="story-media-wrap">
          {story.media_type === 'video' ? (
            <video
              key={story.id}
              src={mediaUrl(story.media_url)!}
              className="story-media"
              autoPlay
              playsInline
              onEnded={advance}
            />
          ) : (
            <img
              key={story.id}
              src={mediaUrl(story.media_url)!}
              alt=""
              className="story-media"
            />
          )}
          {story.caption && <p className="story-caption">{story.caption}</p>}
        </div>

        {/* Side click zones */}
        <button className="story-nav story-nav--left"  onClick={goBack}><ChevronLeft  size={28} /></button>
        <button className="story-nav story-nav--right" onClick={advance}><ChevronRight size={28} /></button>

        {/* Viewers panel */}
        {showViewers && isMe && (
          <div className="story-viewers-panel">
            <p className="story-viewers-title">
              <Eye size={14} /> {viewers.length} viewer{viewers.length !== 1 ? 's' : ''}
            </p>
            {viewers.length === 0 ? (
              <p className="story-viewers-empty">No one has viewed this story yet</p>
            ) : (
              viewers.map(v => (
                <div key={v.id} className="story-viewer-row">
                  <img src={avatarUrl(v)} alt="" className="story-viewer-row-avatar" />
                  <div>
                    <p className="story-viewer-row-name">{v.first_name} {v.last_name}</p>
                    <p className="story-viewer-row-time">
                      {new Date(v.viewed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Story Upload Modal ─────────────────────────────────────────────────────
function StoryUploadModal({ onClose, onUploaded }: { onClose: () => void; onUploaded: (group: StoryGroup) => void }) {
  const me = getUser()
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
    setPreview(URL.createObjectURL(f))
    setError('')
  }

  const handleUpload = async () => {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('media', file)
      if (caption.trim()) fd.append('caption', caption.trim())
      await storiesAPI.create(fd)
      // Re-fetch stories so the new one appears
      const updated = await storiesAPI.feed()
      const myGroup = updated.find((g: StoryGroup) => g.user_id === me?.id)
      if (myGroup) onUploaded(myGroup)
      onClose()
    } catch (err: any) {
      setError(err.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const isVideo = file?.type.startsWith('video')

  return (
    <div className="story-upload-overlay" onClick={onClose}>
      <div className="story-upload-modal" onClick={e => e.stopPropagation()}>
        <div className="story-upload-header">
          <h2>Add your story</h2>
          <button className="story-icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        {!preview ? (
          <div className="story-drop-zone" onClick={() => fileRef.current?.click()}>
            <Plus size={36} />
            <p>Click to choose a photo or video</p>
            <span>Max 50 MB · disappears in 24 hours</span>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/mp4,video/quicktime"
              style={{ display: 'none' }}
              onChange={handleFile}
            />
          </div>
        ) : (
          <div className="story-preview-wrap">
            {isVideo
              ? <video src={preview} className="story-preview-media" controls />
              : <img    src={preview} className="story-preview-media" alt="" />
            }
            <button className="story-preview-remove" onClick={() => { setFile(null); setPreview(null) }}>
              <X size={14} />
            </button>
          </div>
        )}

        <input
          className="story-caption-input"
          type="text"
          placeholder="Add a caption... (optional)"
          value={caption}
          onChange={e => setCaption(e.target.value)}
          maxLength={300}
        />
        {error && <p className="story-upload-error">{error}</p>}

        <button
          className="story-upload-btn"
          onClick={handleUpload}
          disabled={!file || uploading}
        >
          {uploading ? <span className="spinner" style={{ width: 16, height: 16 }} /> : 'Share Story'}
        </button>
      </div>
    </div>
  )
}

// ── Stories Bar (exported — used in Home) ──────────────────────────────────
export default function StoriesBar() {
  const me = getUser()
  const [groups, setGroups] = useState<StoryGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [viewerGroupIdx, setViewerGroupIdx] = useState(0)
  const [uploadOpen, setUploadOpen] = useState(false)

  const load = useCallback(() => {
    storiesAPI.feed()
      .then(setGroups)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const openViewer = (idx: number) => {
    setViewerGroupIdx(idx)
    setViewerOpen(true)
  }

  const handleDelete = (storyId: number, userId: number) => {
    setGroups(prev => {
      const updated = prev.map(g => {
        if (g.user_id !== userId) return g
        const newStories = g.stories.filter(s => s.id !== storyId)
        return { ...g, stories: newStories }
      }).filter(g => g.stories.length > 0)
      return updated
    })
  }

  const handleUploaded = (group: StoryGroup) => {
    setGroups(prev => {
      const without = prev.filter(g => g.user_id !== group.user_id)
      return [group, ...without]
    })
  }

  const myGroup = groups.find(g => g.user_id === me?.id)
  const hasMyStory = !!myGroup

  return (
    <>
      <div className="stories-bar">
        {/* My story ring — always first */}
        <div className="story-ring-wrap">
          <button
            className={`story-ring ${hasMyStory ? 'story-ring--active' : 'story-ring--empty'}`}
            onClick={() => hasMyStory ? openViewer(groups.findIndex(g => g.user_id === me?.id)) : setUploadOpen(true)}
            title={hasMyStory ? 'View your story' : 'Add story'}
          >
            <img
              src={avatarUrl(me || {})}
              alt="me"
              className="story-avatar"
            />
            {!hasMyStory && (
              <span className="story-add-btn">
                <Plus size={12} />
              </span>
            )}
          </button>
          <span className="story-name">{hasMyStory ? 'Your story' : 'Add story'}</span>
          {hasMyStory && (
            <button className="story-add-overlay" onClick={() => setUploadOpen(true)} title="Add more">
              <Plus size={11} />
            </button>
          )}
        </div>

        {/* Friends' stories */}
        {loading
          ? [1, 2, 3].map(i => <div key={i} className="story-ring-skeleton" />)
          : groups
              .filter(g => g.user_id !== me?.id)
              .map((g) => {
                const realIdx = groups.findIndex(gr => gr.user_id === g.user_id)
                return (
                  <div key={g.user_id} className="story-ring-wrap">
                    <button
                      className={`story-ring ${g.has_unviewed ? 'story-ring--active' : 'story-ring--seen'}`}
                      onClick={() => openViewer(realIdx)}
                    >
                      <img src={avatarUrl(g)} alt="" className="story-avatar" />
                    </button>
                    <span className="story-name">{g.first_name}</span>
                  </div>
                )
              })
        }
      </div>

      {viewerOpen && (
        <StoryViewer
          groups={groups}
          startGroupIndex={viewerGroupIdx}
          onClose={() => setViewerOpen(false)}
          onDelete={handleDelete}
        />
      )}

      {uploadOpen && (
        <StoryUploadModal
          onClose={() => setUploadOpen(false)}
          onUploaded={handleUploaded}
        />
      )}
    </>
  )
}
