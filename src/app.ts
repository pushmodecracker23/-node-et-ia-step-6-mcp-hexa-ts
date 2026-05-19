import Fastify, { FastifyInstance } from 'fastify'
import sensible from '@fastify/sensible'
import container from './infrastructure/container.js'
import { healthRoute } from './adapters/in/http/healthRoute.js'
import { chatRoute } from './adapters/in/http/chatRoute.js'
import { conversationsRoute } from './adapters/in/http/conversationsRoute.js'
import { agentRoute } from './adapters/in/http/agentRoute.js'
import { ragRoute } from './adapters/in/http/ragRoute.js'

export async function buildApp(opts: Record<string, unknown> = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      transport: process.env.NODE_ENV !== 'production'
        ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
        : undefined
    },
    ...opts
  })

  await app.register(sensible)
  await app.register(container)

  // Les routes reçoivent leurs use cases par injection
  await app.register(healthRoute)
  await app.register(chatRoute(app.chatService))
  await app.register(conversationsRoute(app.conversationService))
  await app.register(agentRoute(app.agentService))
  await app.register(ragRoute(app.ragService))

  return app
}
