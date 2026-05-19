// ── Service RAG ───────────────────────────────────────────────────────────────
// Indexation des docs, recherche vectorielle et chat augmenté.

import type { RagUseCase } from '../ports/in/index.js'
import type {
  RetrieverPort, ChunkRepository, EmbeddingPort, DocsFilesystemPort, LLMPort
} from '../ports/out/index.js'
import type { RetrievedChunk } from './entities.js'
import { chunkMarkdown } from './chunker.js'

const MIN_SIMILARITY = 0.65

const RAG_SYSTEM_PROMPT = `Tu es un assistant qui répond UNIQUEMENT à partir du contexte ci-dessous.
Si le contexte ne contient pas la réponse, réponds exactement : "Je ne trouve pas l'information dans mes documents."
Cite tes sources entre crochets, format [fichier.md§section].`

export class RagService implements RagUseCase {
  constructor(
    private readonly retriever: RetrieverPort,
    private readonly chunkRepo: ChunkRepository,
    private readonly embeddings: EmbeddingPort,
    private readonly docs: DocsFilesystemPort,
    private readonly llm: LLMPort
  ) {}

  async search(query: string, k = 4): Promise<RetrievedChunk[]> {
    return this.retriever.retrieve(query, k)
  }

  async reindex(): Promise<{ files: number; chunks: number }> {
    const files = await this.docs.listMarkdownFiles()
    this.chunkRepo.clear()
    let totalChunks = 0

    for (const file of files) {
      const content = await this.docs.readFile(file)
      const chunks = chunkMarkdown(content, file)
      for (const chunk of chunks) {
        const embedding = await this.embeddings.embed(chunk.content)
        this.chunkRepo.insertMany([{ ...chunk, embedding }])
        totalChunks++
      }
    }

    return { files: files.length, chunks: totalChunks }
  }

  async *chatRag(message: string) {
    const chunks = await this.retriever.retrieve(message)

    if (chunks.length === 0) {
      yield { type: 'token' as const, value: "Je ne trouve pas l'information dans mes documents." }
      yield { type: 'done' as const }
      return
    }

    yield { type: 'sources' as const, sources: chunks }

    const contextBlock = chunks.map(c => `[${c.source}§${c.section}]\n${c.content}`).join('\n\n---\n\n')
    const systemMessage = `${RAG_SYSTEM_PROMPT}\n\nContexte :\n${contextBlock}`

    for await (const chunk of this.llm.chatStream([
      { role: 'system', content: systemMessage },
      { role: 'user', content: message }
    ])) {
      if (chunk.type === 'token' && chunk.token) yield { type: 'token' as const, value: chunk.token }
      if (chunk.type === 'done') yield { type: 'done' as const }
    }
  }
}
