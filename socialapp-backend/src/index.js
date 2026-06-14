require('dotenv').config()
const express = require('express')
const cors    = require('cors')
const http    = require('http')
const path    = require('path')
const fs      = require('fs')
const { initDB }        = require('./db/database')
const { setupWebSocket } = require('./websocket')

const UPLOADS_DIR = path.join(__dirname, '../uploads')
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

const app    = express()
const server = http.createServer(app)

app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','OPTIONS','PATCH'],
  allowedHeaders: ['Content-Type','Authorization','Accept'],
}))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))
app.use('/uploads', express.static(UPLOADS_DIR))

app.use('/api/auth',          require('./routes/auth'))
app.use('/api/users',         require('./routes/users'))
app.use('/api/friends',       require('./routes/friends'))
app.use('/api/posts',         require('./routes/posts'))
app.use('/api/messages',      require('./routes/messages'))
app.use('/api/profile',       require('./routes/profile'))
app.use('/api/ai',            require('./routes/ai'))
app.use('/api/notifications', require('./routes/notifications'))
app.use('/api/stories',       require('./routes/stories'))

app.get('/api/health', (_, res) => res.json({ status: 'ok' }))

// Global error handler
app.use((err, req, res, _next) => {
  console.error('Server error:', err.message)
  res.status(400).json({ error: err.message || 'Something went wrong' })
})

const PORT = process.env.PORT || 5000

initDB().then(() => {
  setupWebSocket(server)
  server.listen(PORT, () => {
    console.log(`🚀  Server  → http://localhost:${PORT}`)
    console.log(`🔌  WS      → ws://localhost:${PORT}/ws`)
  })
}).catch(err => { console.error('DB error:', err.message); process.exit(1) })
