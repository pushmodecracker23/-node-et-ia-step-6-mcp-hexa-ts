// ── Service Conversations ─────────────────────────────────────────────────────
// Gère l'historique des conversations et l'envoi de messages avec contexte.

import type { ConversationUseCase } from '../ports/in/index.js'
import type { ConversationRepository, MessageRepository, LLMPort } from '../ports/out/index.js'
import type { Conversation, Message } from './entities.js'

export class ConversationService implements ConversationUseCase {
  constructor(
    private readonly convRepo: ConversationRepository,
    private readonly msgRepo: MessageRepository,
    private readonly llm: LLMPort
  ) {}

  create(): Conversation {
    return this.convRepo.create('Nouvelle conversation')
  }

  list(): Conversation[] {
    return this.convRepo.list()
  }

  getWithMessages(id: number): (Conversation & { messages: Message[] }) | null {
    const conv = this.convRepo.findById(id)
    if (!conv) return null
    const messages = this.msgRepo.findByConversationId(id)
    return { ...conv, messages }
  }

  delete(id: number): boolean {
    return this.convRepo.delete(id)
  }

  async *sendMessage(conversationId: number, message: string) {
    const conv = this.convRepo.findById(conversationId)
    if (!conv) throw new Error(`Conversation ${conversationId} introuvable`)

    const history = this.msgRepo.findByConversationId(conversationId)

    // Auto-titre sur le premier message
    if (history.length === 0) {
      this.convRepo.updateTitle(conversationId, message.slice(0, 60))
    }

    this.msgRepo.add(conversationId, 'user', message)
    const updated = this.msgRepo.findByConversationId(conversationId)
    const ollamaMessages = updated.map(m => ({ role: m.role, content: m.content }))

    let fullResponse = ''

    for await (const chunk of this.llm.chatStream(ollamaMessages)) {
      if (chunk.type === 'token' && chunk.token) {
        fullResponse += chunk.token
        yield { type: 'token' as const, value: chunk.token }
      }
      if (chunk.type === 'done') {
        this.msgRepo.add(conversationId, 'assistant', fullResponse)
        yield { type: 'done' as const }
      }
    }
  }
}
