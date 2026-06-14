const { pool } = require('./src/db/database');

const query = `
  SELECT p.id, p.content, p.image_url, p.edited, p.created_at,
         u.id AS user_id, u.first_name, u.last_name, u.username, u.avatar_seed, u.avatar_url, u.is_online,
         COUNT(DISTINCT c.id) AS comments_count,
         (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id) AS reactions_count,
         (SELECT emoji FROM reactions r WHERE r.post_id = p.id AND r.user_id = 3 LIMIT 1) AS my_reaction,
         (SELECT COUNT(*) > 0 FROM bookmarks b WHERE b.post_id = p.id AND b.user_id = 3) AS bookmarked,
         (SELECT CONCAT('[', IFNULL(GROUP_CONCAT(JSON_OBJECT('emoji', r2.emoji, 'count', r2.cnt)), ''), ']')
          FROM (SELECT post_id, emoji, COUNT(*) as cnt FROM reactions GROUP BY post_id, emoji) r2
          WHERE r2.post_id = p.id
         ) AS reaction_summary

       FROM posts p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN comments c ON c.post_id = p.id
       WHERE p.user_id = 3 OR p.user_id IN (
         SELECT CASE WHEN requester_id = 3 THEN receiver_id ELSE requester_id END
         FROM friendships WHERE (requester_id = 3 OR receiver_id = 3) AND status = 'accepted'
       )
       GROUP BY p.id, u.id
       ORDER BY p.created_at DESC LIMIT 40
`;

pool.query(query)
  .then(([rows]) => {
    console.log('Success:', rows.length);
    if(rows.length > 0) {
      console.log('reaction_summary typeof:', typeof rows[0].reaction_summary);
      console.log('reaction_summary:', rows[0].reaction_summary);
    }
    process.exit(0);
  })
  .catch(err => {
    console.error('DB Error:', err.message);
    process.exit(1);
  });
