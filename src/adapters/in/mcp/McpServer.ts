// ── Adapter MCP Server ────────────────────────────────────────────────────────
// Expose les outils et ressources via le protocole MCP (stdio).

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema
} from '@modelcontextprotocol/sdk/types.js'
import { readFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import type { ToolExecutor } from '../../../core/domain/AgentService.js'
import type { RetrieverPort, DocsFilesystemPort } from '../../../core/ports/out/index.js'

const DOCS_DIR = join(process.cwd(), 'docs')

const MCP_TOOLS = [
  {
    name: 'get_weather',
    description: 'Retourne la météo actuelle pour une ville.',
    inputSchema: {
      type: 'object', required: ['city'],
      properties: { city: { type: 'string', description: 'Nom de la ville' } }
    }
  },
  {
    name: 'calculator',
    description: 'Évalue une expression mathématique.',
    inputSchema: {
      type: 'object', required: ['expression'],
      properties: { expression: { type: 'string', description: 'Expression à calculer' } }
    }
  },
  {
    name: 'get_datetime',
    description: "Retourne la date et l'heure actuelle.",
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'read_local_file',
    description: 'Lit un fichier dans ./docs.',
    inputSchema: {
      type: 'object', required: ['filename'],
      properties: { filename: { type: 'string', description: 'Nom du fichier dans ./docs' } }
    }
  },
  {
    name: 'search_docs',
    description: 'Recherche les passages les plus pertinents dans la documentation.',
    inputSchema: {
      type: 'object', required: ['query'],
      properties: {
        query: { type: 'string', description: 'Question ou sujet à rechercher' },
        k: { type: 'number', description: 'Nombre de résultats (défaut: 3)', default: 3 }
      }
    }
  }
]

export async function startMcpServer(
  toolExecutor: ToolExecutor,
  retriever: RetrieverPort,
  docs: DocsFilesystemPort
): Promise<void> {
  const server = new Server(
    { name: 'mongpt', version: '1.0.0' },
    { capabilities: { tools: {}, resources: {} } }
  )

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: MCP_TOOLS }))

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params
    process.stderr.write(`[MCP] tool_call: ${name} ${JSON.stringify(args)}\n`)

    try {
      let result: string
      if (name === 'search_docs') {
        const typedArgs = args as { query: string; k?: number }
        const results = await retriever.retrieve(typedArgs.query, typedArgs.k ?? 3)
        result = results.length === 0
          ? 'Aucun document pertinent trouvé.'
          : results.map(r => `[${r.source}§${r.section}] (similarité: ${r.similarity})\n${r.content}`).join('\n\n---\n\n')
      } else {
        result = await toolExecutor.execute(name, args)
      }
      process.stderr.write(`[MCP] tool_result: ${String(result).slice(0, 100)}\n`)
      return { content: [{ type: 'text', text: String(result) }], isError: false }
    } catch (err) {
      process.stderr.write(`[MCP] tool_error: ${(err as Error).message}\n`)
      return { content: [{ type: 'text', text: `Erreur: ${(err as Error).message}` }], isError: true }
    }
  })

  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    const files = await docs.listMarkdownFiles()
    const resources = files.map(f => ({
      uri: `docs://${f}`, name: f,
      description: `Document Markdown: ${f}`, mimeType: 'text/markdown'
    }))
    return { resources }
  })

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const uri = request.params.uri as string
    const filename = uri.replace('docs://', '')
    const content = await readFile(join(DOCS_DIR, filename), 'utf8')
    return { contents: [{ uri, mimeType: 'text/markdown', text: content }] }
  })

  const transport = new StdioServerTransport()
  await server.connect(transport)
  process.stderr.write('[MCP] Serveur mongpt démarré — en attente sur stdin\n')
}
