import { useEffect, useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid, Cell, PieChart, Pie, Legend } from 'recharts'
import { computeStats, type Stats } from '../../lib/stats'
import StatCard from '../components/StatCard'

const COLORS = ['#38bdf8', '#818cf8', '#f472b6', '#4ade80', '#fbbf24', '#f87171', '#2dd4bf', '#a78bfa', '#fb923c', '#c084fc']
const tooltipStyle = { background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }

export default function Dashboard() {
  const [s, setS] = useState<Stats | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    void computeStats().then(setS).catch(() => setFailed(true))
  }, [])

  if (failed) return <div className="empty">统计加载失败，请稍后重试。</div>
  if (!s) return <div className="empty">加载中…</div>

  const pieData = s.topProviders.map((p) => ({ name: p.provider, value: p.count }))

  return (
    <div className="page">
      <h2>统计</h2>
      {s.messageCount === 0 ? (
        <div className="empty">还没有数据。去「导入导出」导入备份后查看统计。</div>
      ) : (
        <>
          <div className="stats-grid">
            <StatCard label="会话数" value={s.conversationCount} />
            <StatCard label="消息数" value={s.messageCount} />
            <StatCard label="总 Token" value={s.totalTokens} />
            <StatCard label="活跃天数" value={s.activeDays} />
          </div>

          <div className="chart-card">
            <h3>近 30 天消息量</h3>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={s.daily30}>
                <defs>
                  <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(d: string) => d.slice(5)} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="count" stroke="#38bdf8" fill="url(#g)" name="消息数" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-row">
            <div className="chart-card">
              <h3>模型用量 Top</h3>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={s.topModels} layout="vertical" margin={{ left: 40 }}>
                  <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                  <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} allowDecimals={false} />
                  <YAxis type="category" dataKey="model" width={130} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                    {s.topModels.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="chart-card">
              <h3>提供商占比</h3>
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={90}>
                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
