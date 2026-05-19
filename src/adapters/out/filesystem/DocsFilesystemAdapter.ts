// ── Adapter Filesystem Docs ───────────────────────────────────────────────────
// Lit les fichiers markdown du dossier ./docs.

import { readFile, readdir } from 'node:fs/promises'
import { join, extname } from 'node:path'
import type { DocsFilesystemPort } from '../../core/ports/out/index.js'

const DOCS_DIR = join(process.cwd(), 'docs')

export class DocsFilesystemAdapter implements DocsFilesystemPort {
  async listMarkdownFiles(): Promise<string[]> {
    const files = await readdir(DOCS_DIR, { recursive: true })
    return (files as string[]).filter(f => extname(f) === '.md')
  }

  async readFile(filename: string): Promise<string> {
    return readFile(join(DOCS_DIR, filename), 'utf8')
  }
}
