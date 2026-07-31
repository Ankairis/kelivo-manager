import { NavLink, Outlet } from 'react-router-dom'

const nav = [
  { to: '/', label: '统计', end: true },
  { to: '/conversations', label: '会话' },
  { to: '/transfer', label: '导入导出' },
]

export default function Layout() {
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">Kelivo<span>聊天记录管理</span></div>
        <nav>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">数据仅存本机浏览器</div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  )
}
