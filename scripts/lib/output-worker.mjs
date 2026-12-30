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
import { endWith } from "./end-of-output.mjs"
import { readBlob, sha256, writeBlob } from "./output-store.mjs"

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

/** A value this file has no complete spelling for. Its comparison would miss a change, so there is none. */
class Unknown extends Error {}

/** A nested value with a longer text than this is written once, below the text that it is in. */
const WHOLE = 4000

/**
 * The words of one text: two values with the same text are the same. Plain data is written as JSON; what JSON has no word for gets one
 * without quotes, which no string can look like. The stack of an error is left out: it names lines of code that did not decide it.
 *
 * A value can be used in many places: a chain of 30 pairs has 2^30 ways to its end. So a long nested value stands as `#` and the hash
 * of its text, and `below()` has that text, once. The name comes from what the value holds, never from what is shared: a copy of a part
 * reads as the part itself.
 */
function words() {
  const known = new Map()
  const texts = new Map()
  const open = new Set()

  function nested(value) {
    if (typeof value !== "object" || value === null) return whole(value)
    const before = known.get(value)
    if (before !== undefined) return before
    const text = whole(value)
    const name = text.length > WHOLE ? `#${sha256(text)}` : text
    if (name !== text) texts.set(name, text)
    known.set(value, name)
    return name
  }

  /** The value itself in full; what is nested in it may be a name. */
  function whole(value) {
    // The root goes before a name is made: a name must be the same in every checkout.
    if (typeof value === "string") return neutral(JSON.stringify(value))
    if (typeof value === "bigint") return `${value}n`
    if (typeof value === "number") return Object.is(value, -0) ? "-0" : String(value)
    if (value === null || value === undefined || typeof value === "boolean") return String(value)
    if (typeof value !== "object") throw new Unknown(`its result holds a ${typeof value}`)
    if (open.has(value)) throw new Unknown("its result holds a value that holds itself")
    open.add(value)
    const text = ofObject(value)
    open.delete(value)
    return text
  }

  const list = (items) => `[${items.map(nested).join(",")}]`
  const inBraces = (value, keys) => `{${keys.map((key) => `${neutral(JSON.stringify(key))}:${nested(value[key])}`).join(",")}}`

  function ofObject(value) {
    const own = Reflect.ownKeys(value)
    if (own.some((key) => typeof key === "symbol")) throw new Unknown("its result holds a field named by a symbol")
    const type = Object.getPrototypeOf(value)
    if (type === Object.prototype || type === null) return inBraces(value, own)
    // An array without holes and with no field of its own has its items and its length.
    if (type === Array.prototype && own.length === value.length + 1) return list(value)
    if (type === Map.prototype && own.length === 0) return `Map${list([...value])}`
    if (type === Set.prototype && own.length === 0) return `Set${list([...value])}`
    if (type === Date.prototype && own.length === 0) return `Date(${value.getTime()})`
    if (type === RegExp.prototype && own.length === 1) return `RegExp(${JSON.stringify(String(value))},${value.lastIndex})`
    if (value instanceof Error) return `${type.constructor.name} ${inBraces(value, [...new Set(["name", "message", ...own])].filter((key) => key !== "stack"))}`
    throw new Unknown(`its result holds a value of the class ${type.constructor?.name}`)
  }

  return { whole, below: () => [...texts].map(([name, text]) => `${name} = ${text}`) }
}

const spell = (value) => {
  const { whole, below } = words()
  return [whole(value), ...below()].join("\n")
}

/** Every field of a result, one line for each item of a list or a map, and below them the long values that they name. */
function lines(result) {
  const { whole, below } = words()
  const fields = Object.entries(result).flatMap(([field, value]) => {
    // What a list or a map has besides its items is refused with the whole of it, whose own names are not needed.
    words().whole(value)
    if (Array.isArray(value) && value.length > 0) return value.map((item) => `${field}[] ${whole(item)}`)
    if (value instanceof Map && value.size > 0) return [...value].map((entry) => `${field} Map ${whole(entry)}`)
    return [`${field} ${whole(value)}`]
  })
  return [...fields, ...below()]
}

const keep = (text) => writeBlob(store, text)

/** What this file does with a result, once the program has given it. An error in here is no answer of the program: the result it had would
 * not be looked at, and the same error on both sides would read as the same answer. */
function writing(work) {
  try {
    return work()
  } catch (error) {
    throw error instanceof Unknown ? error : new Unknown(`writing its result ends with ${error instanceof Error ? `${error.name}: ${error.message}` : typeof error}`)
  }
}

/** An error the translator kept beside the rest of its result, which nobody looks at then. */
class Defect {
  constructor(error) {
    this.error = error
  }
}

const stages = {
  async front({ program: tsconfig }) {
    const { extractProgram } = await import(path.join(root, "packages/front/src/extract.ts"))
    const { toCanonicalJson, withContentHash } = await import(path.join(root, "packages/tsir/src/index.ts"))
    let opened = { errors: [], sourceFiles: [] }
    const { program, ...rest } = await extractProgram(tsconfig, { repoRoot: root, onLoaded: (project) => void (opened = project) })
    return writing(() => {
      const text = toCanonicalJson(program)
      const tsir = text.includes(escapedRoot) ? toCanonicalJson(withContentHash(JSON.parse(neutral(text)))) : text
      return {
        text: keep(tsir),
        outcome: keep(neutral(lines({ projectErrors: opened.errors, ...rest }).join("\n"))),
        read: opened.sourceFiles.map((file) => path.relative(root, file.fileName)),
      }
    })
  },
  async translate({ tsir }) {
    const { translate } = await import(path.join(root, "packages/translate/src/index.ts"))
    const { decodeTsirProgram } = await import(path.join(root, "packages/tsir/src/index.ts"))
    const { files, defects = [], ...rest } = translate(decodeTsirProgram(JSON.parse(readBlob(store, tsir))).modules)
    // An error of the translator itself is no answer to keep: it can depend on the stack that is left (T-P6-464).
    if (defects.length > 0) throw new Defect(defects[0].error)
    return writing(() => ({ text: keep(spell(files)), outcome: keep(lines(rest).join("\n")) }))
  },
}

/** Anything can be thrown. */
function failure(error) {
  if (error instanceof Defect) return { ...failure(error.error), defect: true }
  if (error instanceof Unknown) return { unknown: error.message }
  try {
    return { threw: writing(() => neutral(spell(error))) }
  } catch (unknown) {
    return { unknown: unknown.message }
  }
}

process.on("message", async (job) => {
  stage = job.stage
  let answer
  try {
    answer = await stages[stage](job)
  } catch (error) {
    // No answer of the program, and the same words each time: with this process ended the job is asked once more, and never stored (T-P6-578).
    if (error?.name === "CheckerEndedError") {
      console.error(error.message)
      return endWith(1)
    }
    answer = failure(error)
  }
  process.send({ ...answer, code: [...loaded[stage]] })
})
process.send({ ready: true })
