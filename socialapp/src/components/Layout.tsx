import { Outlet, NavLink, useNavigate, Navigate } from 'react-router-dom'
import { Home, Users, Search, MessageCircle, Bell, Settings, LogOut, Zap, Bookmark, Sun, Moon, MoreHorizontal } from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import { getToken, getUser, clearAuth, avatarUrl, notificationsAPI } from '../api'
import { useTheme } from '../ThemeContext'
import './Layout.css'

const navItems = [
  { to: '/home',    icon: Home,          label: 'Home'     },
  { to: '/friends', icon: Users,         label: 'Friends'  },
  { to: '/search',  icon: Search,        label: 'Search'   },
  { to: '/chat',    icon: MessageCircle, label: 'Messages' },
  { to: '/saved',   icon: Bookmark,      label: 'Saved'    },
]

export default function Layout() {
  const navigate = useNavigate()
  const { theme, toggle } = useTheme()
  const token = getToken()
  const user  = getUser()
  const [unread, setUnread] = useState(0)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!token) return
    const load = () => notificationsAPI.unread().then(d => setUnread(d.count)).catch(() => {})
    load()
    const interval = setInterval(load, 30000) // poll every 30s
    return () => clearInterval(interval)
  }, [token])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  if (!token || !user) return <Navigate to="/login" replace />

  const logout = () => { clearAuth(); navigate('/login') }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-icon"><Zap size={20} fill="currentColor" /></div>
          <span className="logo-text sidebar-label">Vibe</span>
        </div>

        <nav className="sidebar-nav">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to}
              className={({ isActive }) => 'nav-item ' + (isActive ? 'nav-item--active' : '')}>
              <Icon size={20} /><span className="sidebar-label">{label}</span>
            </NavLink>
          ))}

          <NavLink to="/notifications"
            className={({ isActive }) => 'nav-item ' + (isActive ? 'nav-item--active' : '')}
            onClick={() => setUnread(0)}>
            <div style={{ position: 'relative' }}>
              <Bell size={20} />
              {unread > 0 && (
                <span className="nav-badge">{unread > 99 ? '99+' : unread}</span>
              )}
            </div>
            <span className="sidebar-label">Notifications</span>
          </NavLink>
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item nav-item--btn" onClick={toggle} title="Toggle theme">
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            <span className="sidebar-label">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>

          <NavLink to="/settings"
            className={({ isActive }) => 'nav-item ' + (isActive ? 'nav-item--active' : '')}>
            <Settings size={20} /><span className="sidebar-label">Settings</span>
          </NavLink>

          <div className="sidebar-user" style={{ cursor: 'pointer' }}
            onClick={() => navigate(`/profile/${user.id}`)}>
            <div style={{ position: 'relative' }}>
              <img src={avatarUrl(user)} alt="avatar" className="user-avatar" />
              <span className="user-online-dot" />
            </div>
            <div className="user-info sidebar-label">
              <p className="user-name">{user.first_name} {user.last_name}</p>
              <p className="user-handle">@{user.username}</p>
            </div>
            <button className="logout-btn sidebar-label" title="Logout"
              onClick={e => { e.stopPropagation(); logout() }}>
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        {/* Mobile top bar */}
        <header className="mobile-topbar">
          <NavLink to="/home" className="mobile-topbar-logo">
            <div className="logo-icon" style={{width:28, height:28}}><Zap size={16} fill="currentColor" /></div>
            <span className="logo-text" style={{fontSize:18}}>Vibe</span>
          </NavLink>
        </header>
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav">
        <NavLink to="/home" className={({ isActive }) => 'mobile-nav-item ' + (isActive ? 'active' : '')}>
          <Home size={22} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/friends" className={({ isActive }) => 'mobile-nav-item ' + (isActive ? 'active' : '')}>
          <Users size={22} />
          <span>Friends</span>
        </NavLink>
        <NavLink to="/search" className={({ isActive }) => 'mobile-nav-item ' + (isActive ? 'active' : '')}>
          <Search size={22} />
          <span>Search</span>
        </NavLink>
        <NavLink to="/chat" className={({ isActive }) => 'mobile-nav-item ' + (isActive ? 'active' : '')}>
          <MessageCircle size={22} />
          <span>Chat</span>
        </NavLink>

        <div className="mobile-more-container" ref={menuRef}>
          <button className="mobile-nav-item" onClick={() => setShowMoreMenu(!showMoreMenu)}>
            <MoreHorizontal size={22} />
            <span>More</span>
          </button>

          {showMoreMenu && (
            <div className="mobile-more-menu">
              <button className="nav-item nav-item--btn" onClick={() => { setShowMoreMenu(false); navigate(`/profile/${user.id}`) }}>
                <img src={avatarUrl(user)} alt="avatar" className="user-avatar" style={{width: 20, height: 20}} />
                <span>Profile</span>
              </button>
              <button className="nav-item nav-item--btn" onClick={() => { setShowMoreMenu(false); navigate('/settings') }}>
                <Settings size={20} />
                <span>Settings</span>
              </button>
              <button className="nav-item nav-item--btn" onClick={() => { setShowMoreMenu(false); toggle() }}>
                {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
                <span>Theme</span>
              </button>
              <button className="nav-item nav-item--btn" style={{color: '#ef4444'}} onClick={logout}>
                <LogOut size={20} />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </nav>
    </div>
  )
}
