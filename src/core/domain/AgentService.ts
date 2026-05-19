// ── Service Agent ─────────────────────────────────────────────────────────────
// Boucle ReAct : LLM → tool call → résultat → LLM (max N itérations).

import type { AgentUseCase, AgentEvent } from '../ports/in/index.js'
import type { LLMPort } from '../ports/out/index.js'
import type { ToolDefinition } from './entities.js'

export interface ToolExecutor {
  definitions: ToolDefinition[]
  execute(name: string, args: unknown): Promise<string>
}

const MAX_ITERATIONS = 5

export class AgentService implements AgentUseCase {
  constructor(
    private readonly llm: LLMPort,
    private readonly tools: ToolExecutor
  ) {}

  async *run(message: string): AsyncIterable<AgentEvent> {
    const messages: Array<{ role: string; content: string; tool_calls?: unknown[] }> = [
      { role: 'user', content: message }
    ]

    for (let i = 0; i < MAX_ITERATIONS; i++) {
      let assistantContent = ''
      const toolCalls: Array<{ function: { name: string; arguments: unknown } }> = []

      for await (const chunk of this.llm.chatStream(messages, { tools: this.tools.definitions })) {
        if (chunk.type === 'token' && chunk.token) {
          assistantContent += chunk.token
          yield { type: 'token', value: chunk.token }
        }
        if (chunk.type === 'tool_calls' && chunk.toolCalls) {
          toolCalls.push(...chunk.toolCalls)
        }
      }

      messages.push({
        role: 'assistant',
        content: assistantContent,
        ...(toolCalls.length ? { tool_calls: toolCalls } : {})
      })

      if (!toolCalls.length) {
        yield { type: 'done' }
        return
      }

      for (const tc of toolCalls) {
        const name = tc.function.name
        const args = tc.function.arguments
        yield { type: 'tool_call', name, args }

        let result: string
        try {
          result = await this.tools.execute(name, args)
        } catch (err) {
          result = `Erreur: ${(err as Error).message}`
        }

        yield { type: 'tool_result', name, result }
        messages.push({ role: 'tool', content: result })
      }
    }

    yield { type: 'done' }
  }
}
