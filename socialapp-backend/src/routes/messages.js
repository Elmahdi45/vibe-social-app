const express = require('express')
const { pool } = require('../db/database')
const auth = require('../middleware/auth')
const upload = require('../middleware/upload')

const router = express.Router()

// Ensure shared_post_id column exists (for sharing posts to chat)
async function ensureColumns() {
  try {
    const conn = await pool.getConnection()
    try {
      await conn.query(`ALTER TABLE messages ADD COLUMN image_url VARCHAR(500) NULL`)
    } catch {}
    try {
      await conn.query(`ALTER TABLE messages ADD COLUMN shared_post_id INT NULL`)
    } catch {}
    conn.release()
  } catch {}
}
ensureColumns()

// GET conversations list
router.get('/conversations', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url,
              latest.content AS last_message,
              latest.created_at AS last_message_at,
              (SELECT COUNT(*) FROM messages
               WHERE sender_id = u.id AND receiver_id = ? AND read_at IS NULL) AS unread_count
       FROM (
         SELECT
           CASE WHEN sender_id = ? THEN receiver_id ELSE sender_id END AS other_id,
           MAX(id) AS max_id
         FROM messages
         WHERE sender_id = ? OR receiver_id = ?
         GROUP BY other_id
       ) AS convos
       JOIN messages latest ON latest.id = convos.max_id
       JOIN users u ON u.id = convos.other_id
       ORDER BY latest.created_at DESC`,
      [req.user.id, req.user.id, req.user.id, req.user.id]
    )
    res.json(rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// GET message thread
router.get('/:userId', auth, async (req, res) => {
  try {
    await pool.query(
      `UPDATE messages SET read_at = NOW()
       WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL`,
      [req.params.userId, req.user.id]
    )
    const [rows] = await pool.query(
      `SELECT m.id, m.content, m.image_url, m.shared_post_id, m.created_at, m.read_at,
              m.sender_id, m.receiver_id,
              u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url,
              sp.content  AS shared_post_content,
              sp.image_url AS shared_post_image,
              spu.first_name AS shared_post_author_first,
              spu.last_name  AS shared_post_author_last,
              spu.username   AS shared_post_author_username
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN posts sp  ON sp.id  = m.shared_post_id
       LEFT JOIN users spu ON spu.id = sp.user_id
       WHERE (m.sender_id = ? AND m.receiver_id = ?)
          OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.created_at ASC
       LIMIT 100`,
      [req.user.id, req.params.userId, req.params.userId, req.user.id]
    )
    res.json(rows)
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// SEND message (text / image / shared post)
router.post('/:userId', auth, (req, res, next) => {
  upload.single('media')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message })
    next()
  })
}, async (req, res) => {
  const { content, shared_post_id } = req.body
  const image_url = req.file ? `/uploads/${req.file.filename}` : null

  if (!content?.trim() && !image_url && !shared_post_id) {
    return res.status(400).json({ error: 'Message cannot be empty' })
  }

  try {
    const [result] = await pool.query(
      `INSERT INTO messages (sender_id, receiver_id, content, image_url, shared_post_id)
       VALUES (?, ?, ?, ?, ?)`,
      [
        req.user.id,
        req.params.userId,
        content?.trim() || '',
        image_url,
        shared_post_id ? parseInt(shared_post_id) : null,
      ]
    )

    const [rows] = await pool.query(
      `SELECT m.id, m.content, m.image_url, m.shared_post_id, m.created_at,
              m.sender_id, m.receiver_id,
              u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url,
              sp.content   AS shared_post_content,
              sp.image_url AS shared_post_image,
              spu.first_name AS shared_post_author_first,
              spu.last_name  AS shared_post_author_last,
              spu.username   AS shared_post_author_username
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN posts sp  ON sp.id  = m.shared_post_id
       LEFT JOIN users spu ON spu.id = sp.user_id
       WHERE m.id = ?`,
      [result.insertId]
    )
    res.status(201).json(rows[0])
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// DELETE entire conversation with a user
router.delete('/conversation/:userId', auth, async (req, res) => {
  try {
    await pool.query(
      `DELETE FROM messages
       WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)`,
      [req.user.id, req.params.userId, req.params.userId, req.user.id]
    )
    res.json({ message: 'Conversation deleted' })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

// DELETE a single message
// ?scope=me  → soft-delete only for requester (marks deleted_for_sender/receiver)
// ?scope=all → hard-delete (only allowed if sender)
router.delete('/message/:messageId', auth, async (req, res) => {
  const { scope } = req.query // 'me' | 'all'
  try {
    const [rows] = await pool.query('SELECT * FROM messages WHERE id = ?', [req.params.messageId])
    if (!rows.length) return res.status(404).json({ error: 'Message not found' })
    const msg = rows[0]

    if (scope === 'all') {
      if (msg.sender_id !== req.user.id) return res.status(403).json({ error: 'Not your message' })
      await pool.query('DELETE FROM messages WHERE id = ?', [req.params.messageId])
    } else {
      // Delete for me: mark deleted for this user using a soft-delete flag stored in content
      if (msg.sender_id === req.user.id) {
        await pool.query('UPDATE messages SET deleted_for_sender = 1 WHERE id = ?', [req.params.messageId])
      } else if (msg.receiver_id === req.user.id) {
        await pool.query('UPDATE messages SET deleted_for_receiver = 1 WHERE id = ?', [req.params.messageId])
      } else {
        return res.status(403).json({ error: 'Not your message' })
      }
    }
    res.json({ message: 'Message deleted', id: parseInt(req.params.messageId) })
  } catch (err) {
    // If column doesn't exist yet, do a hard delete as fallback
    try { await pool.query('DELETE FROM messages WHERE id = ?', [req.params.messageId]) } catch {}
    res.json({ message: 'Message deleted', id: parseInt(req.params.messageId) })
  }
})

// POST react to a message
router.post('/message/:messageId/react', auth, async (req, res) => {
  const { emoji } = req.body
  if (!emoji) return res.status(400).json({ error: 'Emoji required' })
  try {
    // Ensure table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS message_reactions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        message_id INT NOT NULL,
        user_id INT NOT NULL,
        emoji VARCHAR(10) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_msg_user (message_id, user_id)
      )
    `).catch(() => {})

    // Toggle: if same emoji already exists, remove it; if different, update; if none, insert
    const [existing] = await pool.query(
      'SELECT * FROM message_reactions WHERE message_id = ? AND user_id = ?',
      [req.params.messageId, req.user.id]
    )
    if (existing.length && existing[0].emoji === emoji) {
      await pool.query('DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?',
        [req.params.messageId, req.user.id])
      return res.json({ removed: true, emoji })
    }
    await pool.query(
      `INSERT INTO message_reactions (message_id, user_id, emoji) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE emoji = VALUES(emoji)`,
      [req.params.messageId, req.user.id, emoji]
    )
    res.json({ added: true, emoji })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router

