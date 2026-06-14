const express = require('express')
const { pool } = require('../db/database')
const auth = require('../middleware/auth')

const router = express.Router()

// GET my notifications
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT n.id, n.type, n.read_at, n.created_at, n.post_id, n.comment_id,
              u.id AS actor_id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url,
              p.content AS post_preview
       FROM notifications n
       JOIN users u ON u.id = n.actor_id
       LEFT JOIN posts p ON p.id = n.post_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [req.user.id]
    )
    res.json(rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// GET unread count
router.get('/unread', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL',
      [req.user.id]
    )
    res.json({ count: rows[0].count })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// MARK all as read
router.put('/read-all', auth, async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL',
      [req.user.id]
    )
    res.json({ message: 'All notifications marked as read' })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

// MARK one as read
router.put('/:id/read', auth, async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    )
    res.json({ message: 'Notification marked as read' })
  } catch (err) {
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
