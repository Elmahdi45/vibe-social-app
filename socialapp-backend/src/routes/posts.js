const express = require('express')
const { pool } = require('../db/database')
const auth = require('../middleware/auth')
const upload = require('../middleware/upload')

const router = express.Router()

const POST_SELECT = (myId) => `
  SELECT p.id, p.content, p.image_url, p.edited, p.created_at,
         u.id AS user_id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url, u.is_online,
         COUNT(DISTINCT c.id) AS comments_count,
         (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id) AS reactions_count,
         (SELECT emoji FROM reactions r WHERE r.post_id = p.id AND r.user_id = ${myId} LIMIT 1) AS my_reaction,
         (SELECT COUNT(*) > 0 FROM bookmarks b WHERE b.post_id = p.id AND b.user_id = ${myId}) AS bookmarked,
         (SELECT CONCAT('[', IFNULL(GROUP_CONCAT(JSON_OBJECT('emoji', r2.emoji, 'count', r2.cnt)), ''), ']')
          FROM (SELECT post_id, emoji, COUNT(*) as cnt FROM reactions GROUP BY post_id, emoji) r2
          WHERE r2.post_id = p.id
         ) AS reaction_summary
`

const parsePosts = (rows) => rows.map(r => {
  if (typeof r.reaction_summary === 'string') {
    try { r.reaction_summary = JSON.parse(r.reaction_summary) } catch(e) { r.reaction_summary = [] }
  }
  return r
})


// FEED
router.get('/feed', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${POST_SELECT(req.user.id)}
       FROM posts p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN comments c ON c.post_id = p.id
       WHERE p.user_id = ? OR p.user_id IN (
         SELECT CASE WHEN requester_id = ? THEN receiver_id ELSE requester_id END
         FROM friendships WHERE (requester_id = ? OR receiver_id = ?) AND status = 'accepted'
       )
       GROUP BY p.id, u.id
       ORDER BY p.created_at DESC LIMIT 40`,
      [req.user.id, req.user.id, req.user.id, req.user.id]
    )
    res.json(parsePosts(rows))
  } catch (err) { console.error(err); res.status(500).json({ error: err.message, stack: err.stack }) }
})

// USER POSTS
router.get('/user/:userId', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${POST_SELECT(req.user.id)}
       FROM posts p JOIN users u ON u.id = p.user_id
       LEFT JOIN comments c ON c.post_id = p.id
       WHERE p.user_id = ?
       GROUP BY p.id, u.id ORDER BY p.created_at DESC`,
      [req.params.userId]
    )
    res.json(parsePosts(rows))
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// BOOKMARKED POSTS
router.get('/bookmarks', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${POST_SELECT(req.user.id)}
       FROM bookmarks bk
       JOIN posts p ON p.id = bk.post_id
       JOIN users u ON u.id = p.user_id
       LEFT JOIN comments c ON c.post_id = p.id
       WHERE bk.user_id = ?
       GROUP BY p.id, u.id ORDER BY bk.created_at DESC`,
      [req.user.id]
    )
    res.json(parsePosts(rows))
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// SEARCH POSTS
router.get('/search', auth, async (req, res) => {
  const q = `%${req.query.q || ''}%`
  try {
    const [rows] = await pool.query(
      `${POST_SELECT(req.user.id)}
       FROM posts p JOIN users u ON u.id = p.user_id
       LEFT JOIN comments c ON c.post_id = p.id
       WHERE p.content LIKE ?
       GROUP BY p.id, u.id ORDER BY p.created_at DESC LIMIT 20`,
      [q]
    )
    res.json(parsePosts(rows))
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// CREATE POST
router.post('/', auth, (req, res, next) => {
  upload.single('media')(req, res, err => { if (err) return res.status(400).json({ error: err.message }); next() })
}, async (req, res) => {
  const { content } = req.body
  if (!content?.trim()) return res.status(400).json({ error: 'Content is required' })
  const image_url = req.file ? `/uploads/${req.file.filename}` : null
  try {
    const [result] = await pool.query(
      'INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)',
      [req.user.id, content.trim(), image_url]
    )
    const [rows] = await pool.query(
      `${POST_SELECT(req.user.id)} FROM posts p JOIN users u ON u.id = p.user_id
       LEFT JOIN comments c ON c.post_id = p.id
       WHERE p.id = ? GROUP BY p.id, u.id`,
      [result.insertId]
    )
    res.status(201).json(parsePosts(rows)[0])
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// EDIT POST
router.put('/:id', auth, async (req, res) => {
  const { content } = req.body
  if (!content?.trim()) return res.status(400).json({ error: 'Content is required' })
  try {
    const [check] = await pool.query('SELECT user_id FROM posts WHERE id = ?', [req.params.id])
    if (!check.length) return res.status(404).json({ error: 'Post not found' })
    if (check[0].user_id !== req.user.id) return res.status(403).json({ error: 'Not your post' })
    await pool.query('UPDATE posts SET content = ?, edited = 1 WHERE id = ?', [content.trim(), req.params.id])
    res.json({ message: 'Post updated' })
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// DELETE POST
router.delete('/:id', auth, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT user_id FROM posts WHERE id = ?', [req.params.id])
    if (!rows.length) return res.status(404).json({ error: 'Post not found' })
    if (rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'Not your post' })
    await pool.query('DELETE FROM posts WHERE id = ?', [req.params.id])
    res.json({ message: 'Post deleted' })
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// REACT TO POST (emoji)
router.post('/:id/react', auth, async (req, res) => {
  const { emoji } = req.body
  const validEmojis = ['heart','haha','wow','sad','clap']
  if (!validEmojis.includes(emoji)) return res.status(400).json({ error: 'Invalid emoji' })
  try {
    const [existing] = await pool.query(
      'SELECT id, emoji FROM reactions WHERE user_id = ? AND post_id = ?',
      [req.user.id, req.params.id]
    )
    if (existing.length > 0) {
      if (existing[0].emoji === emoji) {
        await pool.query('DELETE FROM reactions WHERE user_id = ? AND post_id = ?', [req.user.id, req.params.id])
        return res.json({ reacted: false, emoji: null })
      }
      await pool.query('UPDATE reactions SET emoji = ? WHERE user_id = ? AND post_id = ?', [emoji, req.user.id, req.params.id])
    } else {
      await pool.query('INSERT INTO reactions (user_id, post_id, emoji) VALUES (?, ?, ?)', [req.user.id, req.params.id, emoji])
      // Create notification for post owner
      const [post] = await pool.query('SELECT user_id FROM posts WHERE id = ?', [req.params.id])
      if (post.length && post[0].user_id !== req.user.id) {
        await pool.query(
          'INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (?, ?, ?, ?)',
          [post[0].user_id, req.user.id, 'reaction', req.params.id]
        )
      }
    }
    res.json({ reacted: true, emoji })
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// TOGGLE BOOKMARK
router.post('/:id/bookmark', auth, async (req, res) => {
  try {
    const [existing] = await pool.query(
      'SELECT id FROM bookmarks WHERE user_id = ? AND post_id = ?',
      [req.user.id, req.params.id]
    )
    if (existing.length) {
      await pool.query('DELETE FROM bookmarks WHERE user_id = ? AND post_id = ?', [req.user.id, req.params.id])
      res.json({ bookmarked: false })
    } else {
      await pool.query('INSERT INTO bookmarks (user_id, post_id) VALUES (?, ?)', [req.user.id, req.params.id])
      res.json({ bookmarked: true })
    }
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// GET COMMENTS (with replies nested)
router.get('/:id/comments', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.content, c.created_at, c.parent_id,
              u.id AS user_id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url
       FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ? ORDER BY c.created_at ASC`,
      [req.params.id]
    )
    // Nest replies under their parent
    const map = {}
    const roots = []
    rows.forEach(c => { map[c.id] = { ...c, replies: [] } })
    rows.forEach(c => {
      if (c.parent_id && map[c.parent_id]) {
        map[c.parent_id].replies.push(map[c.id])
      } else {
        roots.push(map[c.id])
      }
    })
    res.json(roots)
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

// ADD COMMENT or REPLY
router.post('/:id/comments', auth, async (req, res) => {
  const { content, parent_id } = req.body
  if (!content?.trim()) return res.status(400).json({ error: 'Comment cannot be empty' })
  try {
    const [result] = await pool.query(
      'INSERT INTO comments (user_id, post_id, parent_id, content) VALUES (?, ?, ?, ?)',
      [req.user.id, req.params.id, parent_id || null, content.trim()]
    )
    const [rows] = await pool.query(
      `SELECT c.id, c.content, c.created_at, c.parent_id,
              u.id AS user_id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url
       FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`,
      [result.insertId]
    )
    const comment = { ...rows[0], replies: [] }

    // Notifications
    const [post] = await pool.query('SELECT user_id FROM posts WHERE id = ?', [req.params.id])
    if (parent_id) {
      // Notify parent comment author
      const [parent] = await pool.query('SELECT user_id FROM comments WHERE id = ?', [parent_id])
      if (parent.length && parent[0].user_id !== req.user.id) {
        await pool.query(
          'INSERT INTO notifications (user_id, actor_id, type, post_id, comment_id) VALUES (?, ?, ?, ?, ?)',
          [parent[0].user_id, req.user.id, 'reply', req.params.id, result.insertId]
        )
      }
    } else if (post.length && post[0].user_id !== req.user.id) {
      await pool.query(
        'INSERT INTO notifications (user_id, actor_id, type, post_id, comment_id) VALUES (?, ?, ?, ?, ?)',
        [post[0].user_id, req.user.id, 'comment', req.params.id, result.insertId]
      )
    }
    res.status(201).json(comment)
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }) }
})

module.exports = router

// ── FIX broken image paths (run once) ─────────────────────────────────────
// Cleans Windows absolute paths stored in old versions
router.post('/fix-image-paths', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, image_url FROM posts WHERE image_url IS NOT NULL AND image_url != ''"
    )
    let fixed = 0
    for (const row of rows) {
      let url = row.image_url
      // Already correct
      if (url.startsWith('/uploads/')) continue
      // Extract just the filename from any absolute path (Windows or Unix)
      const filename = url.replace(/\\/g, '/').split('/').pop()
      if (filename) {
        await pool.query('UPDATE posts SET image_url = ? WHERE id = ?', [`/uploads/${filename}`, row.id])
        fixed++
      }
    }
    // Also fix avatar_url in users table
    const [users] = await pool.query(
      "SELECT id, avatar_url FROM users WHERE avatar_url IS NOT NULL AND avatar_url != '' AND avatar_url NOT LIKE '/uploads/%'"
    )
    let fixedAvatars = 0
    for (const u of users) {
      const filename = u.avatar_url.replace(/\\/g, '/').split('/').pop()
      if (filename) {
        await pool.query('UPDATE users SET avatar_url = ? WHERE id = ?', [`/uploads/${filename}`, u.id])
        fixedAvatars++
      }
    }
    res.json({ message: `Fixed ${fixed} post images and ${fixedAvatars} avatars` })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})
