// ── Adapter Ollama ────────────────────────────────────────────────────────────
// Implémente LLMPort et EmbeddingPort via l'API HTTP d'Ollama.

import type { LLMPort, LLMMessage, LLMStreamChunk, EmbeddingPort } from '../../core/ports/out/index.js'

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434'
const MODEL = process.env.OLLAMA_MODEL ?? 'llama3.2'
const EMBED_MODEL = process.env.EMBED_MODEL ?? 'nomic-embed-text'

export class OllamaAdapter implements LLMPort, EmbeddingPort {
  async chatComplete(messages: LLMMessage[]): Promise<string> {
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, messages, stream: false })
    })
    if (!res.ok) throw new Error(`Ollama error: ${res.status}`)
    const data = await res.json() as { message: { content: string } }
    return data.message.content
  }

  async *chatStream(
    messages: LLMMessage[],
    options: { tools?: unknown[] } = {}
  ): AsyncIterable<LLMStreamChunk> {
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL, messages, stream: true,
        ...(options.tools ? { tools: options.tools } : {})
      })
    })
    if (!res.ok) throw new Error(`Ollama stream error: ${res.status}`)

    for await (const raw of res.body as AsyncIterable<Uint8Array>) {
      const lines = Buffer.from(raw).toString('utf8').split('\n').filter(Boolean)
      for (const line of lines) {
        const parsed = JSON.parse(line) as {
          message?: {
            content?: string
            tool_calls?: Array<{ function: { name: string; arguments: unknown } }>
          }
          done?: boolean
        }
        if (parsed.message?.content) yield { type: 'token', token: parsed.message.content }
        if (parsed.message?.tool_calls?.length) {
          yield { type: 'tool_calls', toolCalls: parsed.message.tool_calls }
        }
        if (parsed.done) yield { type: 'done' }
      }
    }
  }

  async embed(text: string): Promise<number[]> {
    const res = await fetch(`${OLLAMA_URL}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: EMBED_MODEL, prompt: text })
    })
    if (!res.ok) throw new Error(`Ollama embeddings error: ${res.status}`)
    const data = await res.json() as { embedding: number[] }
    return data.embedding
  }
}
