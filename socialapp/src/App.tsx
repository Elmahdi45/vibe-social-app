import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login        from './pages/Login'
import Register     from './pages/Register'
import Home         from './pages/Home'
import Friends      from './pages/Friends'
import Search       from './pages/Search'
import Chat         from './pages/Chat'
import ProfileView  from './pages/ProfileView'
import Settings     from './pages/Settings'
import Notifications from './pages/Notifications'
import Saved        from './pages/Saved'
import Layout       from './components/Layout'
import { ToastProvider } from './components/Toast'

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login"    element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<Layout />}>
            <Route path="/home"              element={<Home />} />
            <Route path="/friends"           element={<Friends />} />
            <Route path="/search"            element={<Search />} />
            <Route path="/chat"              element={<Chat />} />
            <Route path="/profile/:userId"   element={<ProfileView />} />
            <Route path="/settings"          element={<Settings />} />
            <Route path="/notifications"     element={<Notifications />} />
            <Route path="/saved"             element={<Saved />} />
          </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  )
}

export default App
