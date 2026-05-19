// ── Ports d'entrée (primaires) ────────────────────────────────────────────────
// Use cases que le domaine expose aux adapters in/ (HTTP, MCP…)

import type { Conversation, Message, RetrievedChunk } from '../domain/entities.js'

// ── Chat simple ───────────────────────────────────────────────────────────────
export interface ChatUseCase {
  chatStream(message: string): AsyncIterable<{ type: 'token' | 'done' | 'error'; value?: string; message?: string }>
  chatComplete(message: string): Promise<string>
}

// ── Conversations ─────────────────────────────────────────────────────────────
export interface ConversationUseCase {
  create(): Conversation
  list(): Conversation[]
  getWithMessages(id: number): (Conversation & { messages: Message[] }) | null
  delete(id: number): boolean
  sendMessage(
    conversationId: number,
    message: string
  ): AsyncIterable<{ type: 'token' | 'done' | 'error'; value?: string; message?: string }>
}

// ── Agent ─────────────────────────────────────────────────────────────────────
export type AgentEvent =
  | { type: 'token'; value: string }
  | { type: 'tool_call'; name: string; args: unknown }
  | { type: 'tool_result'; name: string; result: string }
  | { type: 'done' }
  | { type: 'error'; message: string }

export interface AgentUseCase {
  run(message: string): AsyncIterable<AgentEvent>
}

// ── RAG ───────────────────────────────────────────────────────────────────────
export interface RagUseCase {
  search(query: string, k?: number): Promise<RetrievedChunk[]>
  chatRag(
    message: string
  ): AsyncIterable<{ type: 'sources' | 'token' | 'done' | 'error'; sources?: RetrievedChunk[]; value?: string; message?: string }>
  reindex(): Promise<{ files: number; chunks: number }>
}
