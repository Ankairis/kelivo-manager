export interface ChatConversation {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  messageIds: string[]
  isPinned: boolean
  mcpServerIds: string[]
  assistantId: string
  truncateIndex: number
  versionSelections: Record<string, number> | null
  summary: string | null
  lastSummarizedMessageCount: number
  chatSuggestions: unknown[]
  [k: string]: unknown
}

export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  timestamp: string
  modelId: string | null
  providerId: string | null
  totalTokens: number | null
  conversationId: string
  isStreaming: boolean
  reasoningText: string | null
  reasoningStartAt: string | null
  reasoningFinishedAt: string | null
  translation: string | null
  reasoningSegmentsJson: string | null
  groupId: string | null
  version: number
  promptTokens: number | null
  completionTokens: number | null
  cachedTokens: number | null
  durationMs: number | null
  [k: string]: unknown
}

export interface ChatsJson {
  version: number
  conversations: ChatConversation[]
  messages: ChatMessage[]
  toolEvents: Record<string, unknown>
  geminiThoughtSigs: Record<string, unknown>
}

export interface ParsedAsset {
  key: string   // 'upload/13801.jpg' 等
  type: string
  name: string  // 文件名
  bytes: Uint8Array
}

export interface ParsedBackup {
  chats: ChatsJson
  settings: unknown
  assets: ParsedAsset[]
}
