/** Makes the notes that `noted-extractions.mjs` describes and reads: loaded before a program by `noteInto(folder)`, once in each thread. */
import { createHash } from "node:crypto"
import { appendFileSync, realpathSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { threadId } from "node:worker_threads"

/** Where `packages/front/src/extract.ts` looks for the function that notes. */
export const HOOK = Symbol.for("ts-lean.noted-extractions")
const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex")

/** Only a request that cannot be asked again throws this. */
class None extends Error {}

/** The text of `value` as a program can see it: the order of its keys and of the entries of a `Map` or a `Set`, `undefined` and `-0`, and which objects are the same one. No two kinds
 * begin alike, so a map is never the text of an object with the same entries. Throws where a text cannot say it. */
export function canonicalText(value, say = (text) => text) {
  const seen = new Map()
  const text = (each) => {
    if (each === null || each === undefined || typeof each === "boolean") return String(each)
    if (typeof each === "string") return JSON.stringify(say(each))
    if (typeof each === "number") return Object.is(each, -0) ? "-0" : String(each)
    if (typeof each === "bigint") return `${each}n`
    if (typeof each !== "object") throw new None(`its result holds a ${typeof each}`)
    if (seen.has(each)) return `#${seen.get(each)}`
    seen.set(each, seen.size)
    if (Object.getOwnPropertySymbols(each).length > 0) throw new None("its result holds a key that is a symbol")
    const proto = Object.getPrototypeOf(each)
    if (proto === Map.prototype || proto === Set.prototype) {
      if (Object.getOwnPropertyNames(each).length > 0) throw new None("its result holds a collection with keys of its own")
      return proto === Map.prototype ? `Map(${[...each].map(([key, held]) => `${text(key)}=>${text(held)}`).join()})` : `Set(${[...each].map(text).join()})`
    }
    const list = Array.isArray(each)
    if (![list ? Array.prototype : Object.prototype, null].includes(proto)) throw new None(`its result holds a ${each.constructor?.name ?? "class"}`)
    const own = Object.entries(Object.getOwnPropertyDescriptors(each))
    const parts = own.map(([key, { value: held, get, enumerable }]) => {
      if (get !== undefined || (!enumerable && !(list && key === "length"))) throw new None(`its result holds the hidden key ${key}`)
      return `${JSON.stringify(say(key))}:${text(held)}`
    })
    return `${list ? "[" : proto === null ? "null{" : "{"}${parts.join()}}`
  }
  return text(value)
}

/** `text` without the places of this machine. Throws when it depends on them in another way. */
const without = (tools, places) => (text) => {
  let neutral = text
  for (const [place, name] of places) {
    if (tools.isCutAtPath(text, place)) throw new None("TypeScript cut a message that names a file by its absolute path")
    neutral = neutral.replace(tools.naming(place), name)
  }
  if (places.some(([place]) => neutral.includes(`${path.dirname(place)}/`))) throw new None("its result names a place of this machine outside the program")
  return neutral
}

/** The request as another run can make it, with its name, and what the names in its result are. */
function requestOf(tools, door, tsconfig, { repoRoot, ...options }) {
  const { REPO, below, programInputs, programRequest, recordingName } = tools
  const plain = Object.entries(options).filter(([, value]) => value !== undefined)
  const other = plain.find(([, value]) => typeof value !== "string" && typeof value !== "boolean")
  if (other !== undefined) throw new None(`it was asked with the option ${other[0]}`)
  const root = realpathSync(repoRoot)
  const config = path.relative(root, path.resolve(root, tsconfig))
  const at = below(REPO, path.join(root, config))
  // What a test writes is gone when it is over, so such a program is kept with all its files.
  const stays = at !== undefined && below(realpathSync(os.tmpdir()), path.join(root, config)) === undefined
  if (stays && root !== REPO && below(REPO, root) === undefined) throw new None("its root is above the repository")
  const program = stays ? { tsconfig: at } : programRequest(config, { root })
  // The result holds the name of the configuration as it was given.
  const whole = path.isAbsolute(tsconfig)
  const request = { door, ...(whole ? { whole } : {}), options: Object.fromEntries(plain.sort(([a], [b]) => (a < b ? -1 : 1))), ...(stays ? { in: path.relative(REPO, root), tsconfig: config } : { program }) }
  const { files, packages } = programInputs(stays ? at : config, stays ? REPO : root)
  const home = stays ? REPO : root
  const own = new Set(stays ? files.keys() : Object.keys(program.files))
  return {
    request,
    name: sha256(JSON.stringify([request, recordingName(program)])),
    say: without(tools, stays ? [[REPO, "<repository>"]] : [[root, "<root>"], [REPO, "<repository>"]]),
    /** The first file TypeScript has loaded that the name does not hold. */
    unseen: (loaded) => loaded.find((file) => !own.has(below(home, file)) && !packages.includes(tools.packageHolding(file))),
  }
}

/**
 * The content hash of a program covers the name of its configuration. When that is a whole path, the hash is another one in each folder, so it is said by what it is: the hash of the rest,
 * which the text holds. Not when it is anything else.
 */
export const withoutPlaceInHash = (say, program, contentHash) => {
  const own = program?.contentHash
  return own !== undefined && contentHash(program) === own ? (text) => say(text.replaceAll(own, "<the content hash>")) : say
}

/** Counts the requests of the thread, also when it loads the front end twice: each load notes into the same file. */
let asks = 0

/** Runs an extraction and gives `write` what the head of this file says. The caller gets what it would get without a note. */
export function noting(write) {
  return async (door, tsconfig, options, run) => {
    const ask = asks++
    write({ ask })
    const tools = await import("../../packages/translate/test/support/recorded-program.ts")
    const { contentHash } = await import("../../packages/tsir/src/canonical.ts")
    let made
    let none
    const attempt = (work) => {
      try {
        return none === undefined ? work() : undefined
      } catch (error) {
        // Whatever the reason, the extraction itself is not disturbed.
        none = error.message
      }
    }
    attempt(() => (made = requestOf(tools, door, tsconfig, options)))
    let loaded
    let ended = { failed: true }
    const startedAt = performance.now()
    try {
      const result = await run((project) => {
        loaded = project.program.getSourceFileNames().filter((name) => project.program.getSourceFileMetadata(name)?.isDefaultLibrary !== true)
      })
      ended = { result }
      return result
    } catch (error) {
      if (error?.name === "ProjectErrors" && Array.isArray(error.errors)) ended = { refused: error.errors, message: error.message }
      throw error
    } finally {
      const ms = Math.round(performance.now() - startedAt)
      const hash = attempt(() => {
        if (ended.failed) throw new None("it failed")
        if (loaded === undefined) throw new None("its project was not opened")
        const unseen = made.unseen(loaded)
        if (unseen !== undefined) throw new None(`TypeScript read ${unseen}, which its name does not hold`)
        if (requestOf(tools, door, tsconfig, options).name !== made.name) throw new None("its program changed while it ran")
        return sha256(canonicalText(ended, made.request.whole ? withoutPlaceInHash(made.say, ended.result?.program, contentHash) : made.say))
      })
      write({ answer: ask, ms, ...(none === undefined ? { request: made.request, name: made.name, hash } : { none }) })
    }
  }
}

const into = new URL(import.meta.url).searchParams.get("into")
if (into !== null) {
  const write = (event) => appendFileSync(path.join(into, `${process.pid}-${threadId}.jsonl`), `${JSON.stringify(event)}\n`)
  if (threadId === 0 && path.basename(process.argv[1] ?? "") === "test-record-run.mjs") write({ serves: true })
  globalThis[HOOK] = () => {
    write({ loaded: true })
    return noting(write)
  }
}
