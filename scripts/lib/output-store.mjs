/**
 * The store of `scripts/lib/output-baseline.mjs` (T-P6-390): texts, each named by its hash, and records, each a result under
 * a key. A text is read against its name and a record against its checksum, so a damaged file is as good as none.
 */
import { createHash, randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { gunzipSync, gzipSync } from "node:zlib"
import { timeOfFiles } from "./file-time.mjs"
import { counts, mark, unmark } from "./marks.mjs"

/** A text or record nobody asked for this long is dropped. */
export const MAX_AGE_MS = 7 * 24 * 3_600_000

export const sha256 = (data) => createHash("sha256").update(data).digest("hex")

export function storeDirectory(env = process.env) {
  const xdg = env.XDG_CACHE_HOME ?? ""
  return path.join(path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), ".cache"), "tslean", "output-baseline")
}

function writeWhole(file, data) {
  mkdirSync(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}-${randomBytes(4).toString("hex")}`
  writeFileSync(temporary, data)
  renameSync(temporary, file)
}

/**
 * The content of a file of the store, or null; reading it keeps it from being dropped. The time it gets is that of the files, as `prune` asks for it: one of a clock
 * that is ahead would keep it for as long as that. Our own clock only says whether to ask, so that not every read writes a file.
 */
function readUsed(file) {
  try {
    const data = readFileSync(file)
    if (Date.now() - statSync(file).mtimeMs > MAX_AGE_MS / 7) {
      const now = timeOfFiles(path.dirname(file)) / 1000
      utimesSync(file, now, now)
    }
    return data
  } catch {
    return null
  }
}

const blobFile = (store, id) => path.join(store, "texts", id.slice(0, 2), `${id}.gz`)

/** Keeps a text and gives its name. A file that is there is read: a damaged one is written again. */
export function writeBlob(store, text) {
  const id = sha256(text)
  if (readBlob(store, id) === null) writeWhole(blobFile(store, id), gzipSync(text, { level: 1 }))
  return id
}

/** The text named `id`, or null when it is missing or damaged. */
export function readBlob(store, id) {
  try {
    const text = gunzipSync(readUsed(blobFile(store, id))).toString("utf8")
    return sha256(text) === id ? text : null
  } catch {
    return null
  }
}

const recordFile = (store, key) => path.join(store, "records", key.slice(0, 2), `${key}.json`)

const marksOf = (store) => path.join(store, "marks")

/** Says that no result under `key` counts that was asked for until now. `run` takes that back with `unmarkResult`. */
export const markResult = (store, key, run) => mark(marksOf(store), key, run)
export const unmarkResult = (store, key, run) => unmark(marksOf(store), key, run)

const checksum = (key, result, startedAt) => sha256(JSON.stringify([key, result, startedAt]))

/** The result stored under `key`, or null: none, a marked one (`marks.mjs`), a damaged one, or one that lost a text. */
export function readResult(store, key, intact = (id) => readBlob(store, id) !== null) {
  try {
    const { result, startedAt, sum } = JSON.parse(readUsed(recordFile(store, key)).toString("utf8"))
    return sum === checksum(key, result, startedAt) && counts(marksOf(store), key, startedAt) && [result.text, result.outcome].every((id) => id === null || intact(id)) ? result : null
  } catch {
    return null
  }
}

/** Keeps the result of a run that began at `startedAt`. */
export const writeResult = (store, key, result, startedAt) => writeWhole(recordFile(store, key), JSON.stringify({ result, startedAt, sum: checksum(key, result, startedAt) }))

/** Drops what nobody asked for in MAX_AGE_MS, at most once a day. */
export function prune(store, now = timeOfFiles(store)) {
  if (now === null) return
  const mark = path.join(store, "pruned")
  if (now - (statSync(mark, { throwIfNoEntry: false })?.mtimeMs ?? 0) < MAX_AGE_MS / 7) return
  writeWhole(mark, "")
  for (const area of ["texts", "records", "locks"]) {
    const top = path.join(store, area)
    if (!existsSync(top)) continue
    for (const dir of readdirSync(top)) {
      const at = path.join(top, dir)
      const entries = area === "texts" || area === "records" ? readdirSync(at).map((name) => path.join(at, name)) : [at]
      for (const file of entries) if (now - (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? now) > MAX_AGE_MS) rmSync(file, { recursive: true, force: true })
    }
  }
}
