// ── Ports de sortie (secondaires) ────────────────────────────────────────────
// Interfaces que le domaine utilise mais dont il ne connaît pas l'implémentation.
// Les adapters out/ implémenteront ces contrats.

import type { Conversation, Message, Chunk, RetrievedChunk } from '../domain/entities.js'

// ── Persistence conversations ─────────────────────────────────────────────────
export interface ConversationRepository {
  create(title: string): Conversation
  list(): Conversation[]
  findById(id: number): Conversation | undefined
  delete(id: number): boolean
  updateTitle(id: number, title: string): void
}

// ── Persistence messages ──────────────────────────────────────────────────────
export interface MessageRepository {
  findByConversationId(conversationId: number): Message[]
  add(conversationId: number, role: Message['role'], content: string): Message
}

// ── Persistence chunks RAG ────────────────────────────────────────────────────
export interface ChunkRepository {
  insertMany(chunks: Array<Chunk & { embedding: number[] }>): void
  findAll(): Array<Chunk & { id: number, embedding: string }>
  count(): number
  clear(): void
}

// ── LLM (Ollama) ──────────────────────────────────────────────────────────────
export interface LLMMessage {
  role: string
  content: string
  tool_calls?: unknown[]
}

export interface LLMStreamChunk {
  type: 'token' | 'tool_calls' | 'done'
  token?: string
  toolCalls?: Array<{ function: { name: string; arguments: unknown } }>
}

export interface LLMPort {
  chatStream(
    messages: LLMMessage[],
    options?: { tools?: unknown[] }
  ): AsyncIterable<LLMStreamChunk>

  chatComplete(messages: LLMMessage[]): Promise<string>
}

// ── Embeddings ────────────────────────────────────────────────────────────────
export interface EmbeddingPort {
  embed(text: string): Promise<number[]>
}

// ── Retriever RAG ─────────────────────────────────────────────────────────────
export interface RetrieverPort {
  retrieve(query: string, k?: number): Promise<RetrievedChunk[]>
}

// ── Filesystem docs ───────────────────────────────────────────────────────────
export interface DocsFilesystemPort {
  listMarkdownFiles(): Promise<string[]>
  readFile(filename: string): Promise<string>
}
