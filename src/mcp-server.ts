// Point d'entrée standalone pour le serveur MCP (lancé par Claude Desktop)
import { OllamaAdapter } from './adapters/out/ollama/OllamaAdapter.js'
import { DocsFilesystemAdapter } from './adapters/out/filesystem/DocsFilesystemAdapter.js'
import { ToolRegistry } from './adapters/out/tools/ToolRegistry.js'
import { SqliteRetriever } from './adapters/out/sqlite/SqliteRetriever.js'
import { SqliteChunkRepository } from './adapters/out/sqlite/SqliteRepositories.js'
import { buildStmts } from './adapters/out/sqlite/SqliteRepositories.js'
import { startMcpServer } from './adapters/in/mcp/McpServer.js'
import Database from 'better-sqlite3'
import { join } from 'node:path'

const DB_PATH = process.env.DB_PATH ?? join(process.cwd(), 'data.db')
const db = new Database(DB_PATH)
const stmts = buildStmts(db)

const ollama = new OllamaAdapter()
const chunkRepo = new SqliteChunkRepository(stmts)
const retriever = new SqliteRetriever(chunkRepo, ollama)
const docs = new DocsFilesystemAdapter()
const tools = new ToolRegistry()

await startMcpServer(tools, retriever, docs)
