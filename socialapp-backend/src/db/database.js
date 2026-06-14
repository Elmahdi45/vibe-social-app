const mysql = require('mysql2/promise')
require('dotenv').config()

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'socialapp',
  waitForConnections: true,
  connectionLimit: 10,
})

async function initDB() {
  const conn = await pool.getConnection()
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS users (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        first_name  VARCHAR(50)  NOT NULL,
        last_name   VARCHAR(50)  NOT NULL,
        username    VARCHAR(50)  UNIQUE NOT NULL,
        email       VARCHAR(100) UNIQUE NOT NULL,
        password    VARCHAR(255) NOT NULL,
        bio         TEXT,
        avatar_url  VARCHAR(500),
        avatar_seed VARCHAR(50),
        is_online   TINYINT(1) DEFAULT 0,
        last_seen   TIMESTAMP NULL,
        created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS friendships (
        id           INT AUTO_INCREMENT PRIMARY KEY,
        requester_id INT NOT NULL,
        receiver_id  INT NOT NULL,
        status       ENUM('pending','accepted','declined') DEFAULT 'pending',
        created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (receiver_id)  REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE KEY unique_friendship (requester_id, receiver_id)
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS posts (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        user_id    INT NOT NULL,
        content    TEXT NOT NULL,
        image_url  VARCHAR(500),
        edited     TINYINT(1) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS reactions (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        user_id    INT NOT NULL,
        post_id    INT NOT NULL,
        emoji      VARCHAR(10) NOT NULL DEFAULT 'heart',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (post_id) REFERENCES posts(id)  ON DELETE CASCADE,
        UNIQUE KEY unique_reaction (user_id, post_id)
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS comments (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        user_id    INT NOT NULL,
        post_id    INT NOT NULL,
        parent_id  INT NULL,
        content    TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id)   REFERENCES users(id)    ON DELETE CASCADE,
        FOREIGN KEY (post_id)   REFERENCES posts(id)    ON DELETE CASCADE,
        FOREIGN KEY (parent_id) REFERENCES comments(id) ON DELETE CASCADE
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS bookmarks (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        user_id    INT NOT NULL,
        post_id    INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
        UNIQUE KEY unique_bookmark (user_id, post_id)
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        user_id    INT NOT NULL,
        actor_id   INT NOT NULL,
        type       ENUM('like','comment','friend_request','friend_accept','reply','reaction','message','story') NOT NULL,
        post_id    INT NULL,
        comment_id INT NULL,
        read_at    TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id)  REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (post_id)  REFERENCES posts(id) ON DELETE CASCADE
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        sender_id   INT NOT NULL,
        receiver_id INT NOT NULL,
        content     TEXT NOT NULL,
        image_url   VARCHAR(500) NULL,
        read_at     TIMESTAMP NULL,
        created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sender_id)   REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS stories (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        user_id    INT NOT NULL,
        media_url  VARCHAR(500) NOT NULL,
        media_type ENUM('image','video') DEFAULT 'image',
        caption    VARCHAR(300) NULL,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`)

    await conn.query(`
      CREATE TABLE IF NOT EXISTS story_views (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        story_id   INT NOT NULL,
        viewer_id  INT NOT NULL,
        viewed_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (story_id)  REFERENCES stories(id) ON DELETE CASCADE,
        FOREIGN KEY (viewer_id) REFERENCES users(id)   ON DELETE CASCADE,
        UNIQUE KEY unique_view (story_id, viewer_id)
      )`)

    const alters = [
      `ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500) AFTER bio`,
      `ALTER TABLE users ADD COLUMN is_online TINYINT(1) DEFAULT 0`,
      `ALTER TABLE users ADD COLUMN last_seen TIMESTAMP NULL`,
      `ALTER TABLE posts ADD COLUMN edited TINYINT(1) DEFAULT 0`,
      `ALTER TABLE comments ADD COLUMN parent_id INT NULL`,
      `ALTER TABLE messages ADD COLUMN image_url VARCHAR(500) NULL`,
    ]
    for (const sql of alters) {
      try { await conn.query(sql) } catch {}
    }

  
    try {
      const tables = [
        { table: 'posts',    col: 'image_url' },
        { table: 'users',    col: 'avatar_url' },
        { table: 'messages', col: 'image_url' },
        { table: 'stories',  col: 'media_url' },
      ]
      let total = 0
      for (const { table, col } of tables) {
        try {
          const [rows] = await conn.query(
            `SELECT id, ${col} FROM ${table}
             WHERE ${col} IS NOT NULL AND ${col} != ''
               AND ${col} NOT LIKE '/uploads/%'`
          )
          for (const row of rows) {
            const filename = row[col].replace(/\\/g, '/').split('/').pop()
            if (filename) {
              await conn.query(
                `UPDATE ${table} SET ${col} = ? WHERE id = ?`,
                [`/uploads/${filename}`, row.id]
              )
              total++
            }
          }
        } catch {}
      }
      if (total > 0) {
        console.log(` Auto-fixed ${total} broken image path(s) in the database`)
      }
    } catch (fixErr) {
      console.warn('Image path fix warning:', fixErr.message)
    }

    console.log(' Database tables ready')
  } finally {
    conn.release()
  }
}

module.exports = { pool, initDB }
