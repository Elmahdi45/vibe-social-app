
Vibe — Full-Stack Social Media App
A social media application built with React, TypeScript, Node.js, Express, and MySQL. Includes real-time chat, stories, reactions, comments, notifications, and an AI-powered post assistant using Groq API.

Tech Stack
Frontend: React, TypeScript, Vite, React Router
Backend: Node.js, Express
Database: MySQL 
Real-time: WebSocket
Authentication: JWT, bcrypt
File uploads: Multer
AI: Groq API
Features
User authentication (register, login)
Posts with text, images, and videos
Emoji reactions and nested comment replies
Real-time chat with typing indicators and image sharing
Share posts directly to chat
24-hour stories with view tracking
Friend requests and friend list
User search and public profiles
Real-time notifications
Saved posts
Dark and light mode
Online status indicator
AI assistant for writing and improving posts
Project Structure
socialapp/            React frontend
socialapp-backend/     Node.js backend
Setup
Requirements
Node.js (v18+)
MySQL
Database
Create an empty database:

sql
CREATE DATABASE socialapp;
Tables are created automatically when the backend starts.

Backend
bash
cd socialapp-backend
cp .env.example .env
Edit .env with your database credentials and JWT secret. Add your Anthropic API key if you want the AI assistant to work.

bash
npm install
npm run dev
Frontend
bash
cd socialapp
npm install
npm run dev
Open http://localhost:5173 in your browser.

Authors
Elmahdi Khardi