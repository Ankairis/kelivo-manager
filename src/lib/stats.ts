import { db } from './db'

export interface DailyPoint { date: string; count: number }

export interface Stats {
  conversationCount: number
  messageCount: number
  totalTokens: number
  activeDays: number
  topModels: { model: string; count: number }[]
  topProviders: { provider: string; count: number }[]
  daily30: DailyPoint[]
}

export async function computeStats(): Promise<Stats> {
  const [convs, msgs] = await Promise.all([db.conversations.toArray(), db.messages.toArray()])

  const perModel = new Map<string, number>()
  const perProvider = new Map<string, number>()
  const perDay = new Map<string, number>()
  let totalTokens = 0

  for (const m of msgs) {
    totalTokens += m.totalTokens ?? 0
    if (m.modelId) perModel.set(m.modelId, (perModel.get(m.modelId) ?? 0) + 1)
    if (m.providerId) perProvider.set(m.providerId, (perProvider.get(m.providerId) ?? 0) + 1)
    const day = m.timestamp?.slice(0, 10) ?? ''
    perDay.set(day, (perDay.get(day) ?? 0) + 1)
  }

  const topModels = [...perModel.entries()]
    .map(([model, count]) => ({ model, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
  const topProviders = [...perProvider.entries()]
    .map(([provider, count]) => ({ provider, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  const daily30: DailyPoint[] = []
  const today = new Date()
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    daily30.push({ date: key, count: perDay.get(key) ?? 0 })
  }

  return {
    conversationCount: convs.length,
    messageCount: msgs.length,
    totalTokens,
    activeDays: perDay.size,
    topModels,
    topProviders,
    daily30,
  }
}
