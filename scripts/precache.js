import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

/** @param {Map<string, Uint8Array>} files */
export function buildPrecache(files) {
  const integrity = Object.create(null)
  const hash = createHash('sha256')
  for (const name of [...files.keys()].sort()) {
    const digest = createHash('sha256').update(files.get(name)).digest('base64')
    hash.update(JSON.stringify([name, digest]))
    if (name !== 'sw.js') integrity[name] = 'sha256-' + digest
  }
  return { version: hash.digest('hex'), integrity }
}

/** @param {string} directory */
export async function publishWorker(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true })
  const files = new Map()
  for (const entry of entries.filter((entry) => entry.isFile())) {
    const path = join(entry.parentPath, entry.name)
    files.set(relative(directory, path).split(sep).join('/'), await readFile(path))
  }
  const build = buildPrecache(files)
  const template = files.get('sw.js').toString('utf8')
  await writeFile(join(directory, 'sw.js'), 'const build = ' + JSON.stringify(build) + '\n' + template)
}
