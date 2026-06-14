const express = require('express')
const { pool } = require('../db/database')
const auth = require('../middleware/auth')
const upload = require('../middleware/upload')

const router = express.Router()

router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         s.id, s.media_url, s.media_type, s.caption, s.expires_at, s.created_at,
         u.id AS user_id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url,
         COUNT(DISTINCT sv.id) AS view_count,
         MAX(CASE WHEN sv.viewer_id = ? THEN 1 ELSE 0 END) AS viewed_by_me
       FROM stories s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN story_views sv ON sv.story_id = s.id
       WHERE s.expires_at > NOW()
         AND (
           s.user_id = ?
           OR s.user_id IN (
             SELECT CASE WHEN requester_id = ? THEN receiver_id ELSE requester_id END
             FROM friendships
             WHERE (requester_id = ? OR receiver_id = ?) AND status = 'accepted'
           )
         )
       GROUP BY s.id, u.id
       ORDER BY
         u.id = ? DESC,
         MAX(CASE WHEN sv.viewer_id = ? THEN 1 ELSE 0 END) ASC,
         s.created_at DESC`,
      [req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id]
    )

    const usersMap = new Map()
    for (const story of rows) {
      if (!usersMap.has(story.user_id)) {
        usersMap.set(story.user_id, {
          user_id: story.user_id,
          first_name: story.first_name,
          last_name: story.last_name,
          username: story.username,
          avatar_seed: story.avatar_seed,
          avatar_url: story.avatar_url,
          has_unviewed: false,
          stories: [],
        })
      }
      const userEntry = usersMap.get(story.user_id)
      userEntry.stories.push({
        id: story.id,
        media_url: story.media_url,
        media_type: story.media_type,
        caption: story.caption,
        expires_at: story.expires_at,
        created_at: story.created_at,
        view_count: story.view_count,
        viewed_by_me: story.viewed_by_me === 1,
      })
      if (!story.viewed_by_me) userEntry.has_unviewed = true
    }

    const result = Array.from(usersMap.values())
    result.sort((a, b) => {
      if (a.user_id === req.user.id) return -1
      if (b.user_id === req.user.id) return 1
      return b.has_unviewed - a.has_unviewed
    })

    res.json(result)
  } catch (err) {
    console.error('Stories GET error:', err)
    res.status(500).json({ error: 'Server error' })
  }
})

router.post('/', auth, (req, res, next) => {
  upload.single('media')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message })
    next()
  })
}, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No media file uploaded' })

  const { caption } = req.body
  const media_url = `/uploads/${req.file.filename}`
  const media_type = req.file.mimetype.startsWith('video') ? 'video' : 'image'

  const expires_at = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ')

  try {
    const [result] = await pool.query(
      'INSERT INTO stories (user_id, media_url, media_type, caption, expires_at) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, media_url, media_type, caption?.trim() || null, expires_at]
    )

    const [rows] = await pool.query(
      `SELECT s.id, s.media_url, s.media_type, s.caption, s.expires_at, s.created_at,
              u.id AS user_id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url
       FROM stories s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
      [result.insertId]
    )

    res.status(201).json(rows[0])
  } catch (err) {
    console.error('Story POST error:', err)
    res.status(500).json({ error: 'Server error' })
  }
})

router.post('/:storyId/view', auth, async (req, res) => {
  try {
    await pool.query(
      'INSERT IGNORE INTO story_views (story_id, viewer_id) VALUES (?, ?)',
      [req.params.storyId, req.user.id]
    )
    res.json({ ok: true })
  } catch (err) {
    console.error('Story view error:', err)
    res.status(500).json({ error: 'Server error' })
  }
})

router.get('/:storyId/viewers', auth, async (req, res) => {
  try {
    const [storyCheck] = await pool.query(
      'SELECT user_id FROM stories WHERE id = ?',
      [req.params.storyId]
    )
    if (!storyCheck.length) return res.status(404).json({ error: 'Story not found' })
    if (storyCheck[0].user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' })

    const [rows] = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url, sv.viewed_at
       FROM story_views sv JOIN users u ON u.id = sv.viewer_id
       WHERE sv.story_id = ?
       ORDER BY sv.viewed_at DESC`,
      [req.params.storyId]
    )
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

router.delete('/:storyId', auth, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT user_id FROM stories WHERE id = ?', [req.params.storyId])
    if (!rows.length) return res.status(404).json({ error: 'Story not found' })
    if (rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' })
    await pool.query('DELETE FROM stories WHERE id = ?', [req.params.storyId])
    res.json({ message: 'Story deleted' })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
