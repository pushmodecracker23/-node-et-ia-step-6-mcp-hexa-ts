import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import type { RagUseCase } from '../../../core/ports/in/index.js'

interface SearchBody { query: string; k?: number }
interface RagChatBody { message: string }

export function ragRoute(service: RagUseCase) {
  return async (app: FastifyInstance): Promise<void> => {
    app.post('/rag/reindex', async (request: FastifyRequest, _reply: FastifyReply) => {
      request.log.info('RAG: réindexation manuelle déclenchée')
      const { files, chunks } = await service.reindex()
      return { indexed: true, files, chunks }
    })

    app.post('/rag/search', {
      schema: {
        body: {
          type: 'object', required: ['query'],
          properties: {
            query: { type: 'string', minLength: 1 },
            k: { type: 'integer', minimum: 1, maximum: 10, default: 4 }
          },
          additionalProperties: false
        }
      }
    }, async (request: FastifyRequest<{ Body: SearchBody }>) => {
      const { query, k = 4 } = request.body
      const results = await service.search(query, k)
      return results.map(r => ({
        source: r.source, section: r.section, content: r.content,
        similarity: Math.round(r.similarity * 1000) / 1000
      }))
    })

    app.post('/chat/rag', {
      schema: {
        body: {
          type: 'object', required: ['message'],
          properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
          additionalProperties: false
        }
      }
    }, async (request: FastifyRequest<{ Body: RagChatBody }>, reply: FastifyReply) => {
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache',
        'Connection': 'keep-alive', 'X-Accel-Buffering': 'no'
      })

      const send = (payload: object): void => { reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`) }

      try {
        for await (const event of service.chatRag(request.body.message)) {
          if (event.type === 'sources') {
            send({
              type: 'sources',
              sources: event.sources?.map(s => ({
                source: s.source, section: s.section,
                similarity: Math.round(s.similarity * 1000) / 1000
              }))
            })
          } else if (event.type === 'token') {
            send({ type: 'token', value: event.value })
          } else {
            send({ type: event.type })
          }
        }
      } catch (err) {
        request.log.error(err, 'RAG streaming error')
        send({ type: 'error', message: (err as Error).message })
      } finally {
        reply.raw.end()
      }
    })
  }
}
