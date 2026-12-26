/**
 * Runs the programs of one checkout for `scripts/lib/output-baseline.mjs` (T-P6-390), one job at a time, in a process of its own:
 *
 * - `front`: a tsconfig → its TSIR document, and the outcome of every declaration;
 * - `translate`: a TSIR document → its Lean text, and the outcome of every declaration.
 *
 * It is started with the checkout as its working directory and imports the packages of that checkout. The front end is asked
 * through its untyped door: a program TypeScript rejects is lowered too, because the tests of the front end read what comes
 * out of it, and its project errors stand in the outcome.
 *
 * A text is the same in every checkout: `<root>` stands where the front end wrote the path of the checkout, and the content
 * hash of such a document is made again over that text.
 */
import { registerHooks } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { Worker } from "node:worker_threads"
import { readBlob, writeBlob } from "./output-store.mjs"

const root = process.cwd()
const store = process.argv[2]

// A job can run for ever. When the parent was killed, nobody is left to end it.
new Worker(`setInterval(() => { if (process.ppid !== ${process.ppid}) process.kill(process.pid, "SIGKILL") }, 1000)`, { eval: true }).unref()

/** The files of the checkout each stage loaded as code. */
const loaded = { front: new Set(), translate: new Set() }
let stage = "front"
registerHooks({
  load(url, context, next) {
    if (url.startsWith("file:")) loaded[stage].add(path.relative(root, fileURLToPath(url)))
    return next(url, context)
  },
})

const escapedRoot = JSON.stringify(root).slice(1, -1)
const neutral = (text) => text.replaceAll(escapedRoot, "<root>")

/** JSON of any value: what JSON has no word for is spelled out, never dropped. */
const json = (value) =>
  JSON.stringify(value, (_key, item) => {
    if (item instanceof Map) return { Map: [...item] }
    if (item instanceof Set) return { Set: [...item] }
    if (typeof item === "bigint" || typeof item === "function" || (typeof item === "number" && (!Number.isFinite(item) || Object.is(item, -0)))) return `<${typeof item} ${Object.is(item, -0) ? "-0" : String(item)}>`
    return item
  })

/** Every field of a result, one line for each of its items. */
const lines = (result) =>
  Object.entries(result).flatMap(([field, value]) => {
    const items = value instanceof Map ? [...value] : Array.isArray(value) ? value : [value]
    return items.map((item) => `${field} ${json(item)}`)
  })

const keep = (text) => writeBlob(store, text)

const stages = {
  async front({ program: tsconfig }) {
    const { extractProgram } = await import(path.join(root, "packages/front/src/extract.ts"))
    const { toCanonicalJson, withContentHash } = await import(path.join(root, "packages/tsir/src/index.ts"))
    let opened = { errors: [], sourceFiles: [] }
    const { program, ...rest } = await extractProgram(tsconfig, { repoRoot: root, onLoaded: (project) => void (opened = project) })
    const text = toCanonicalJson(program)
    const tsir = text.includes(escapedRoot) ? toCanonicalJson(withContentHash(JSON.parse(neutral(text)))) : text
    return {
      text: keep(tsir),
      outcome: keep(neutral(lines({ projectErrors: opened.errors, ...rest }).join("\n"))),
      read: opened.sourceFiles.map((file) => path.relative(root, file.fileName)),
    }
  },
  async translate({ tsir }) {
    const { translate } = await import(path.join(root, "packages/translate/src/index.ts"))
    const { decodeTsirProgram } = await import(path.join(root, "packages/tsir/src/index.ts"))
    const { files, ...rest } = translate(decodeTsirProgram(JSON.parse(readBlob(store, tsir))).modules)
    return { text: keep(json(files)), outcome: keep(lines(rest).join("\n")) }
  },
}

process.on("message", async (job) => {
  stage = job.stage
  let answer
  try {
    answer = await stages[stage](job)
  } catch (error) {
    answer = { threw: neutral(`${error?.name}: ${error?.message}`) }
  }
  process.send({ ...answer, code: [...loaded[stage]] })
})
process.send({ ready: true })
