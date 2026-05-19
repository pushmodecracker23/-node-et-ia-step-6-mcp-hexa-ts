// ── Adapter Retriever SQLite ──────────────────────────────────────────────────
// Recherche vectorielle par cosinus sur les chunks stockés en SQLite.

import type { RetrieverPort, EmbeddingPort, ChunkRepository } from '../../core/ports/out/index.js'
import type { RetrievedChunk } from '../../core/domain/entities.js'

const MIN_SIMILARITY = 0.4

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

export class SqliteRetriever implements RetrieverPort {
  constructor(
    private readonly chunkRepo: ChunkRepository,
    private readonly embeddings: EmbeddingPort
  ) {}

  async retrieve(query: string, k = 4): Promise<RetrievedChunk[]> {
    const queryEmbedding = await this.embeddings.embed(query)
    const chunks = this.chunkRepo.findAll()

    return chunks
      .map(chunk => ({
        source: chunk.source,
        section: chunk.section,
        content: chunk.content,
        similarity: cosineSimilarity(queryEmbedding, JSON.parse(chunk.embedding) as number[])
      }))
      .filter(c => c.similarity >= MIN_SIMILARITY)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, k)
  }
}
