// ── Adapter SQLite ────────────────────────────────────────────────────────────
// Implémente ConversationRepository, MessageRepository, ChunkRepository.

import type Database from 'better-sqlite3'
import type { Statement } from 'better-sqlite3'
import type {
  ConversationRepository, MessageRepository, ChunkRepository
} from '../../core/ports/out/index.js'
import type { Conversation, Message, Chunk } from '../../core/domain/entities.js'

// ── Types raw SQLite ──────────────────────────────────────────────────────────
interface RawConversation { id: number; title: string; createdAt: string; messageCount?: number }
interface RawMessage { id: number; conversationId: number; role: string; content: string; createdAt: string }

export interface SqliteStmts {
  createConv: Statement
  listConvs: Statement
  getConv: Statement
  deleteConv: Statement
  updateTitle: Statement
  getMessages: Statement
  addMessage: Statement
  insertChunk: Statement
  getAllChunks: Statement
  countChunks: Statement
  clearChunks: Statement
}

export function buildStmts(db: Database.Database): SqliteStmts {
  return {
    createConv: db.prepare('INSERT INTO conversations (title) VALUES (?) RETURNING *'),
    listConvs: db.prepare(`
      SELECT c.id, c.title, c.createdAt, COUNT(m.id) AS messageCount
      FROM conversations c
      LEFT JOIN messages m ON m.conversationId = c.id
      GROUP BY c.id ORDER BY c.createdAt DESC
    `),
    getConv: db.prepare('SELECT * FROM conversations WHERE id = ?'),
    deleteConv: db.prepare('DELETE FROM conversations WHERE id = ?'),
    updateTitle: db.prepare('UPDATE conversations SET title = ? WHERE id = ?'),
    getMessages: db.prepare('SELECT * FROM messages WHERE conversationId = ? ORDER BY id'),
    addMessage: db.prepare('INSERT INTO messages (conversationId, role, content) VALUES (?, ?, ?) RETURNING *'),
    insertChunk: db.prepare('INSERT INTO chunks (source, section, position, content, embedding) VALUES (?, ?, ?, ?, ?)'),
    getAllChunks: db.prepare('SELECT id, source, section, position, content, embedding FROM chunks'),
    countChunks: db.prepare('SELECT COUNT(*) as count FROM chunks'),
    clearChunks: db.prepare('DELETE FROM chunks'),
  }
}

// ── Conversations ─────────────────────────────────────────────────────────────
export class SqliteConversationRepository implements ConversationRepository {
  constructor(private readonly stmts: SqliteStmts) {}

  create(title: string): Conversation {
    return this.stmts.createConv.get(title) as Conversation
  }

  list(): Conversation[] {
    return this.stmts.listConvs.all() as RawConversation[]
  }

  findById(id: number): Conversation | undefined {
    return this.stmts.getConv.get(id) as RawConversation | undefined
  }

  delete(id: number): boolean {
    const result = this.stmts.deleteConv.run(id)
    return result.changes > 0
  }

  updateTitle(id: number, title: string): void {
    this.stmts.updateTitle.run(title, id)
  }
}

// ── Messages ──────────────────────────────────────────────────────────────────
export class SqliteMessageRepository implements MessageRepository {
  constructor(private readonly stmts: SqliteStmts) {}

  findByConversationId(conversationId: number): Message[] {
    return this.stmts.getMessages.all(conversationId) as RawMessage[] as Message[]
  }

  add(conversationId: number, role: Message['role'], content: string): Message {
    return this.stmts.addMessage.get(conversationId, role, content) as RawMessage as Message
  }
}

// ── Chunks ────────────────────────────────────────────────────────────────────
export class SqliteChunkRepository implements ChunkRepository {
  constructor(private readonly stmts: SqliteStmts) {}

  insertMany(chunks: Array<Chunk & { embedding: number[] }>): void {
    for (const chunk of chunks) {
      this.stmts.insertChunk.run(
        chunk.source, chunk.section, chunk.position, chunk.content, JSON.stringify(chunk.embedding)
      )
    }
  }

  findAll(): Array<Chunk & { id: number; embedding: string }> {
    return this.stmts.getAllChunks.all() as Array<Chunk & { id: number; embedding: string }>
  }

  count(): number {
    const row = this.stmts.countChunks.get() as { count: number }
    return row.count
  }

  clear(): void {
    this.stmts.clearChunks.run()
  }
}
