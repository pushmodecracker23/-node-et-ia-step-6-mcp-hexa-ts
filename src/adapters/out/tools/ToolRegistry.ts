// ── Registry des outils agent ─────────────────────────────────────────────────
// Implémente ToolExecutor (interface définie dans le domaine).

import { z } from 'zod'
import { readFile } from 'node:fs/promises'
import { join, resolve, normalize } from 'node:path'
import type { ToolExecutor } from '../../../core/domain/AgentService.js'
import type { ToolDefinition } from '../../../core/domain/entities.js'

const DOCS_DIR = resolve(process.cwd(), 'docs')

export const toolDefinitions: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Retourne la météo actuelle pour une ville.',
      parameters: {
        type: 'object', required: ['city'],
        properties: { city: { type: 'string', description: 'Nom de la ville' } }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'calculator',
      description: 'Évalue une expression mathématique simple.',
      parameters: {
        type: 'object', required: ['expression'],
        properties: { expression: { type: 'string', description: 'Expression mathématique' } }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'get_datetime',
      description: "Retourne la date et l'heure actuelle.",
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_local_file',
      description: 'Lit un fichier dans ./docs.',
      parameters: {
        type: 'object', required: ['filename'],
        properties: { filename: { type: 'string', description: 'Nom du fichier dans ./docs' } }
      }
    }
  }
]

const argSchemas = {
  get_weather: z.object({ city: z.string().min(1) }),
  calculator: z.object({ expression: z.string().min(1) }),
  get_datetime: z.object({}).passthrough(),
  read_local_file: z.object({ filename: z.string().min(1) })
}

async function get_weather({ city }: { city: string }): Promise<string> {
  const url = `https://wttr.in/${encodeURIComponent(city)}?format=%C+%t+%h+humidité`
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!res.ok) throw new Error(`Météo indisponible pour ${city}`)
  return res.text()
}

function calculator({ expression }: { expression: string }): string {
  const safe = /^[\d\s+\-*/().^%,a-z]+$/i
  if (!safe.test(expression)) throw new Error(`Expression non autorisée: ${expression}`)
  const mathFn = new Function('Math', `"use strict"; return (${
    expression
      .replace(/\^/g, '**')
      .replace(/sqrt/g, 'Math.sqrt')
      .replace(/abs/g, 'Math.abs')
      .replace(/floor/g, 'Math.floor')
      .replace(/ceil/g, 'Math.ceil')
      .replace(/round/g, 'Math.round')
      .replace(/pi/gi, 'Math.PI')
  })`)
  const result = mathFn(Math) as unknown
  if (typeof result !== 'number' || !isFinite(result)) throw new Error('Résultat invalide')
  return String(result)
}

function get_datetime(): string {
  return new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })
}

async function read_local_file({ filename }: { filename: string }): Promise<string> {
  const target = normalize(join(DOCS_DIR, filename))
  if (!target.startsWith(DOCS_DIR + '/') && target !== DOCS_DIR) {
    throw new Error(`Accès refusé : ${filename} est en dehors de ./docs`)
  }
  const content = await readFile(target, 'utf8')
  return content.slice(0, 4000)
}

const implementations: Record<string, (args: Record<string, string>) => Promise<string> | string> = {
  get_weather, calculator, get_datetime, read_local_file
}

export class ToolRegistry implements ToolExecutor {
  readonly definitions = toolDefinitions

  async execute(name: string, rawArgs: unknown): Promise<string> {
    const schema = argSchemas[name as keyof typeof argSchemas]
    if (!schema) throw new Error(`Tool inconnu: ${name}`)
    const parsed = schema.safeParse(rawArgs)
    if (!parsed.success) throw new Error(`Arguments invalides pour ${name}: ${parsed.error.message}`)
    return implementations[name](parsed.data as Record<string, string>)
  }
}
