// ── Entités du domaine ────────────────────────────────────────────────────────
// Ces types représentent les concepts métier purs, sans aucune dépendance infra.

export interface Conversation {
  id: number
  title: string
  createdAt: string
  messageCount?: number
}

export interface Message {
  id: number
  conversationId: number
  role: 'user' | 'assistant' | 'system' | 'tool'
  content: string
  createdAt: string
}

export interface Chunk {
  source: string
  section: string
  position: number
  content: string
}

export interface ChunkWithEmbedding extends Chunk {
  embedding: number[]
}

export interface RetrievedChunk {
  source: string
  section: string
  content: string
  similarity: number
}

export interface ToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export interface ToolCall {
  function: {
    name: string
    arguments: unknown
  }
}
