import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import type { ConversationUseCase } from '../../../core/ports/in/index.js'

interface IdParams { id: number }
interface MessageBody { message: string }

const messageSchema = {
  $id: 'Message', type: 'object',
  properties: {
    id: { type: 'integer' }, conversationId: { type: 'integer' },
    role: { type: 'string' }, content: { type: 'string' }, createdAt: { type: 'string' }
  }
}

const conversationSchema = {
  $id: 'Conversation', type: 'object',
  properties: {
    id: { type: 'integer' }, title: { type: 'string' },
    createdAt: { type: 'string' }, messageCount: { type: 'integer' }
  }
}

export function conversationsRoute(service: ConversationUseCase) {
  return async (app: FastifyInstance): Promise<void> => {
    app.addSchema(messageSchema)
    app.addSchema(conversationSchema)

    app.post('/conversations', {
      schema: { response: { 201: { $ref: 'Conversation#' } } }
    }, async (_req: FastifyRequest, reply: FastifyReply) => {
      return reply.status(201).send(service.create())
    })

    app.get('/conversations', {
      schema: { response: { 200: { type: 'array', items: { $ref: 'Conversation#' } } } }
    }, async () => service.list())

    app.get('/conversations/:id', {
      schema: {
        params: { type: 'object', properties: { id: { type: 'integer' } } },
        response: {
          200: {
            type: 'object',
            properties: {
              id: { type: 'integer' }, title: { type: 'string' },
              createdAt: { type: 'string' },
              messages: { type: 'array', items: { $ref: 'Message#' } }
            }
          }
        }
      }
    }, async (request: FastifyRequest<{ Params: IdParams }>, reply: FastifyReply) => {
      const result = service.getWithMessages(request.params.id)
      if (!result) return reply.notFound(`Conversation ${request.params.id} introuvable`)
      return result
    })

    app.delete('/conversations/:id', {
      schema: { params: { type: 'object', properties: { id: { type: 'integer' } } } }
    }, async (request: FastifyRequest<{ Params: IdParams }>, reply: FastifyReply) => {
      const deleted = service.delete(request.params.id)
      if (!deleted) return reply.notFound(`Conversation ${request.params.id} introuvable`)
      return reply.status(204).send()
    })

    app.post('/conversations/:id/messages', {
      schema: {
        params: { type: 'object', properties: { id: { type: 'integer' } } },
        body: {
          type: 'object', required: ['message'],
          properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
          additionalProperties: false
        }
      }
    }, async (request: FastifyRequest<{ Params: IdParams; Body: MessageBody }>, reply: FastifyReply) => {
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache',
        'Connection': 'keep-alive', 'X-Accel-Buffering': 'no'
      })

      const send = (payload: object): void => { reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`) }

      try {
        for await (const event of service.sendMessage(request.params.id, request.body.message)) {
          if (event.type === 'token') send({ type: 'token', value: event.value })
          if (event.type === 'done') send({ type: 'done' })
          if (event.type === 'error') send({ type: 'error', message: event.message })
        }
      } catch (err) {
        const msg = (err as Error).message
        if (msg.includes('introuvable')) {
          reply.raw.write(`data: ${JSON.stringify({ type: 'error', message: msg })}\n\n`)
        }
        request.log.error(err, 'Conversation stream error')
      } finally {
        reply.raw.end()
      }
    })
  }
}
