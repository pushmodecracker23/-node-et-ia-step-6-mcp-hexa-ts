// ── Infrastructure : plugin DB ────────────────────────────────────────────────
// Bootstrap SQLite + auto-indexation au démarrage.
// Decorate Fastify avec les repos, pas avec la DB brute.

import fp from 'fastify-plugin'
import Database from 'better-sqlite3'
import { join } from 'node:path'
import { FastifyInstance } from 'fastify'
import {
  buildStmts,
  SqliteConversationRepository,
  SqliteMessageRepository,
  SqliteChunkRepository
} from '../adapters/out/sqlite/SqliteRepositories.js'
import { SqliteRetriever } from '../adapters/out/sqlite/SqliteRetriever.js'
import { OllamaAdapter } from '../adapters/out/ollama/OllamaAdapter.js'
import { DocsFilesystemAdapter } from '../adapters/out/filesystem/DocsFilesystemAdapter.js'
import { ToolRegistry } from '../adapters/out/tools/ToolRegistry.js'
import { ChatService } from '../core/domain/ChatService.js'
import { ConversationService } from '../core/domain/ConversationService.js'
import { AgentService } from '../core/domain/AgentService.js'
import { RagService } from '../core/domain/RagService.js'
import type { ChatUseCase, ConversationUseCase, AgentUseCase, RagUseCase } from '../core/ports/in/index.js'

const DB_PATH = process.env.DB_PATH ?? join(process.cwd(), 'data.db')

declare module 'fastify' {
  interface FastifyInstance {
    chatService: ChatUseCase
    conversationService: ConversationUseCase
    agentService: AgentUseCase
    ragService: RagUseCase
  }
}

async function containerPlugin(app: FastifyInstance): Promise<void> {
  // ── SQLite ────────────────────────────────────────────────────────────────
  const db = new Database(DB_PATH)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      title     TEXT    NOT NULL,
      createdAt TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );
    CREATE TABLE IF NOT EXISTS messages (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      conversationId INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role           TEXT    NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
      content        TEXT    NOT NULL,
      createdAt      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );
    CREATE TABLE IF NOT EXISTS chunks (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      source    TEXT    NOT NULL,
      section   TEXT    NOT NULL,
      position  INTEGER NOT NULL,
      content   TEXT    NOT NULL,
      embedding TEXT    NOT NULL
    );
  `)

  app.addHook('onClose', () => db.close())

  // ── Adapters out ──────────────────────────────────────────────────────────
  const stmts = buildStmts(db)
  const convRepo = new SqliteConversationRepository(stmts)
  const msgRepo = new SqliteMessageRepository(stmts)
  const chunkRepo = new SqliteChunkRepository(stmts)
  const ollama = new OllamaAdapter()
  const docs = new DocsFilesystemAdapter()
  const retriever = new SqliteRetriever(chunkRepo, ollama)
  const tools = new ToolRegistry()

  // ── Services (domaine) ────────────────────────────────────────────────────
  const chatService = new ChatService(ollama)
  const conversationService = new ConversationService(convRepo, msgRepo, ollama)
  const agentService = new AgentService(ollama, tools)
  const ragService = new RagService(retriever, chunkRepo, ollama, docs, ollama)

  // ── Decorate Fastify avec les use cases ───────────────────────────────────
  app.decorate('chatService', chatService)
  app.decorate('conversationService', conversationService)
  app.decorate('agentService', agentService)
  app.decorate('ragService', ragService)

  // ── Auto-indexation RAG au démarrage ──────────────────────────────────────
  app.addHook('onReady', async () => {
    if (chunkRepo.count() === 0) {
      app.log.info('RAG: aucun chunk, indexation des documents...')
      try {
        const { files, chunks } = await ragService.reindex()
        app.log.info(`RAG: ${chunks} chunks indexés depuis ${files} fichiers`)
      } catch (err) {
        app.log.warn({ err: (err as Error).message }, 'RAG: indexation échouée')
      }
    } else {
      app.log.info(`RAG: ${chunkRepo.count()} chunks déjà indexés`)
    }
  })
}

export default fp(containerPlugin, { name: 'container' })
