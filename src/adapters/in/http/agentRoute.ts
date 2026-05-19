import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import type { AgentUseCase } from '../../../core/ports/in/index.js'

interface AgentBody { message: string }

export function agentRoute(service: AgentUseCase) {
  return async (app: FastifyInstance): Promise<void> => {
    app.post('/chat/agent', {
      schema: {
        body: {
          type: 'object', required: ['message'],
          properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
          additionalProperties: false
        }
      }
    }, async (request: FastifyRequest<{ Body: AgentBody }>, reply: FastifyReply) => {
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache',
        'Connection': 'keep-alive', 'X-Accel-Buffering': 'no'
      })

      const send = (payload: object): void => { reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`) }

      try {
        for await (const event of service.run(request.body.message)) {
          send(event)
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          request.log.error(err, 'Agent error')
          send({ type: 'error', message: (err as Error).message })
        }
      } finally {
        reply.raw.end()
      }
    })
  }
}
