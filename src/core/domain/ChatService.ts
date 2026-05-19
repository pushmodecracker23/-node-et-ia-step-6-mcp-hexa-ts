// ── Service Chat ──────────────────────────────────────────────────────────────
// Logique métier pure : orchestre le LLM pour un chat simple (sans historique).

import type { ChatUseCase } from '../ports/in/index.js'
import type { LLMPort } from '../ports/out/index.js'

export class ChatService implements ChatUseCase {
  constructor(private readonly llm: LLMPort) {}

  async *chatStream(message: string) {
    yield* this.llm.chatStream([{ role: 'user', content: message }])
  }

  async chatComplete(message: string): Promise<string> {
    return this.llm.chatComplete([{ role: 'user', content: message }])
  }
}
