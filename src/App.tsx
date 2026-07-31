import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './ui/components/Layout'
import Dashboard from './ui/pages/Dashboard'
import Conversations from './ui/pages/Conversations'
import ConversationDetail from './ui/pages/ConversationDetail'
import Transfer from './ui/pages/Transfer'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="conversations" element={<Conversations />} />
        <Route path="conversations/:id" element={<ConversationDetail />} />
        <Route path="transfer" element={<Transfer />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
