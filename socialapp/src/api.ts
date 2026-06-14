const BASE = 'http://localhost:5000/api'

export const getToken  = () => localStorage.getItem('token')
export const getUser   = (): any => { const u = localStorage.getItem('user'); return u ? JSON.parse(u) : null }
export const setAuth   = (token: string, user: unknown) => { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user)) }
export const clearAuth = () => { localStorage.removeItem('token'); localStorage.removeItem('user') }
export const updateStoredUser = (patch: object) => {
  const u = getUser()
  if (u) localStorage.setItem('user', JSON.stringify({ ...u, ...patch }))
}

async function api(path: string, options: RequestInit = {}) {
  const token = getToken()
  const isFormData = options.body instanceof FormData
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

export const authAPI = {
  login:    (email: string, password: string) => api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (body: object) => api('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  me:       () => api('/auth/me'),
}

export const postsAPI = {
  feed:         () => api('/posts/feed'),
  userPosts:    (userId: number) => api(`/posts/user/${userId}`),
  bookmarks:    () => api('/posts/bookmarks'),
  searchPosts:  (q: string) => api(`/posts/search?q=${encodeURIComponent(q)}`),
  create:       (formData: FormData) => api('/posts', { method: 'POST', body: formData }),
  update:       (id: number, content: string) => api(`/posts/${id}`, { method: 'PUT', body: JSON.stringify({ content }) }),
  delete:       (id: number) => api(`/posts/${id}`, { method: 'DELETE' }),
  react:        (id: number, emoji: string) => api(`/posts/${id}/react`, { method: 'POST', body: JSON.stringify({ emoji }) }),
  bookmark:     (id: number) => api(`/posts/${id}/bookmark`, { method: 'POST' }),
  comments:     (id: number) => api(`/posts/${id}/comments`),
  addComment:   (id: number, content: string, parent_id?: number) =>
    api(`/posts/${id}/comments`, { method: 'POST', body: JSON.stringify({ content, parent_id }) }),
}

export const friendsAPI = {
  list:        () => api('/friends'),
  requests:    () => api('/friends/requests'),
  sendRequest: (userId: number) => api(`/friends/request/${userId}`, { method: 'POST' }),
  accept:      (friendshipId: number) => api(`/friends/accept/${friendshipId}`, { method: 'PUT' }),
  remove:      (userId: number) => api(`/friends/${userId}`, { method: 'DELETE' }),
}

export const usersAPI = {
  search:      (q: string) => api(`/users/search?q=${encodeURIComponent(q)}`),
  suggestions: () => api('/users/suggestions'),
}

export const messagesAPI = {
  conversations:     () => api('/messages/conversations'),
  thread:            (userId: number) => api(`/messages/${userId}`),
  send:              (userId: number, content: string) => api(`/messages/${userId}`, { method: 'POST', body: JSON.stringify({ content }) }),
  sendWithMedia:     (userId: number, formData: FormData) => api(`/messages/${userId}`, { method: 'POST', body: formData }),
  sharePost:         (userId: number, postId: number, content?: string) =>
    api(`/messages/${userId}`, { method: 'POST', body: JSON.stringify({ content: content || '', shared_post_id: postId }) }),
  deleteConversation:(userId: number) => api(`/messages/conversation/${userId}`, { method: 'DELETE' }),
  deleteMessage:     (messageId: number, scope: 'me' | 'all') => api(`/messages/message/${messageId}?scope=${scope}`, { method: 'DELETE' }),
  reactToMessage:    (messageId: number, emoji: string) => api(`/messages/message/${messageId}/react`, { method: 'POST', body: JSON.stringify({ emoji }) }),
}

export const profileAPI = {
  get:            (userId: number) => api(`/profile/${userId}`),
  updateInfo:     (data: { first_name: string; last_name: string; bio: string }) => api('/profile/me/info', { method: 'PUT', body: JSON.stringify(data) }),
  updatePassword: (current_password: string, new_password: string) => api('/profile/me/password', { method: 'PUT', body: JSON.stringify({ current_password, new_password }) }),
  updateAvatar:   (formData: FormData) => api('/profile/me/avatar', { method: 'PUT', body: formData }),
}

export const notificationsAPI = {
  list:      () => api('/notifications'),
  unread:    () => api('/notifications/unread'),
  readAll:   () => api('/notifications/read-all', { method: 'PUT' }),
  readOne:   (id: number) => api(`/notifications/${id}/read`, { method: 'PUT' }),
}

export const avatarUrl = (user: { avatar_url?: string; avatar_seed?: string; username?: string }) => {
  if (user?.avatar_url) return `http://localhost:5000${user.avatar_url}`
  const seed = user?.avatar_seed || user?.username || 'default'
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}&backgroundColor=7c5cfc,fc5c9c,5cf0fc`
}

export const REACTION_EMOJIS: Record<string, string> = {
  heart: '❤️', haha: '😂', wow: '😮', sad: '😢', clap: '👏'
}

export const storiesAPI = {
  feed:    () => api('/stories'),
  create:  (formData: FormData) => api('/stories', { method: 'POST', body: formData }),
  view:    (storyId: number) => api(`/stories/${storyId}/view`, { method: 'POST' }),
  viewers: (storyId: number) => api(`/stories/${storyId}/viewers`),
  delete:  (storyId: number) => api(`/stories/${storyId}`, { method: 'DELETE' }),
}

export const MEDIA_BASE = 'http://localhost:5000'

// Safely converts any stored path to a full URL.
// Handles: /uploads/file.png, C:\Users\...\uploads\file.png, already-full URLs
export const mediaUrl = (path: string | null | undefined): string | null => {
  if (!path) return null
  // Already a full URL
  if (path.startsWith('http')) return path
  // Already a clean relative path
  if (path.startsWith('/uploads/')) return `${MEDIA_BASE}${path}`
  // Windows or Unix absolute path — extract just the filename
  const filename = path.replace(/\\/g, '/').split('/').pop()
  if (filename) return `${MEDIA_BASE}/uploads/${filename}`
  return null
}

export const adminAPI = {
  fixImagePaths: () => api('/posts/fix-image-paths', { method: 'POST' }),
}
