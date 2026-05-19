import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import type { ChatUseCase } from '../../../core/ports/in/index.js'

interface ChatBody { message: string }

const chatBodySchema = {
  type: 'object', required: ['message'],
  properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
  additionalProperties: false
} as const

export function chatRoute(chatService: ChatUseCase) {
  return async (app: FastifyInstance): Promise<void> => {
    // POST /chat — réponse complète
    app.post('/chat', {
      schema: {
        body: chatBodySchema,
        response: { 200: { type: 'object', properties: { response: { type: 'string' } } } }
      }
    }, async (request: FastifyRequest<{ Body: ChatBody }>, reply: FastifyReply) => {
      try {
        const response = await chatService.chatComplete(request.body.message)
        return { response }
      } catch (err) {
        request.log.error(err, 'Chat error')
        return reply.status(502).send({ error: 'LLM request failed' })
      }
    })

    // POST /chat/stream — SSE streaming
    app.post('/chat/stream', {
      schema: { body: chatBodySchema }
    }, async (request: FastifyRequest<{ Body: ChatBody }>, reply: FastifyReply) => {
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      })

      const send = (payload: object): void => { reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`) }

      try {
        for await (const event of chatService.chatStream(request.body.message)) {
          if (event.type === 'token') send({ type: 'token', value: event.value })
          if (event.type === 'done') send({ type: 'done' })
          if (event.type === 'error') send({ type: 'error', message: event.message })
        }
      } catch (err) {
        send({ type: 'error', message: (err as Error).message })
      } finally {
        reply.raw.end()
      }
    })
  }
}
