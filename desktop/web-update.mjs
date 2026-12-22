/**
 * Keeps a copy of the live website on this computer, so changes to the site reach the app without
 * installing anything, and the app still opens offline. The site lists its files in app-files.json.
 * Only HTTPS from the one site below is accepted, and every file has to match its listed hash.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const SITE = 'https://purple-spider513.github.io/Before11/'
const LIST = 'app-files.json'
const NAME = /^(?!\/)(?!.*\.\.)[\w./-]+$/

async function readList(dir) {
  try {
    const list = JSON.parse(await readFile(path.join(dir, LIST), 'utf8'))
    return Number.isSafeInteger(list.builtAt) ? list : null
  } catch {
    return null
  }
}

/** The newer of the copy that came with the app and the downloaded ones. Older downloads are removed. */
export async function newestWeb(bundled, cache) {
  let best = bundled
  let builtAt = (await readList(bundled))?.builtAt ?? 0
  const saved = (await readdir(cache).catch(() => [])).filter((name) => /^\d+$/.test(name))
  for (const name of saved) {
    if (Number(name) > builtAt && (await readList(path.join(cache, name)))) {
      best = path.join(cache, name)
      builtAt = Number(name)
    }
  }
  await Promise.all(
    saved.map((name) => path.join(cache, name)).filter((dir) => dir !== best).map((dir) => rm(dir, { recursive: true, force: true })),
  )
  return best
}

/** Downloads the site if it is newer than `have`. A copy only appears once it is complete. */
export async function updateWeb({ bundled, cache, fetch, site = SITE }) {
  const get = async (file) => {
    const response = await fetch(new URL(file, site).href, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) throw new Error(`${file}: ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
  }

  const listed = await get(LIST)
  const { builtAt, files } = JSON.parse(listed.toString())
  const have = await readList(await newestWeb(bundled, cache))
  if (!Number.isSafeInteger(builtAt) || builtAt <= (have?.builtAt ?? 0)) return false
  if (!files?.['index.html']) throw new Error('no index.html in the list')

  const staging = path.join(cache, 'staging')
  await rm(staging, { recursive: true, force: true })
  for (const [file, hash] of Object.entries(files)) {
    if (!NAME.test(file)) throw new Error(`bad file name: ${file}`)
    const data = await get(file)
    if (createHash('sha256').update(data).digest('hex') !== hash) throw new Error(`${file} does not match`)
    await mkdir(path.dirname(path.join(staging, file)), { recursive: true })
    await writeFile(path.join(staging, file), data)
  }
  await writeFile(path.join(staging, LIST), listed)
  await rename(staging, path.join(cache, String(builtAt)))
  return true
}
