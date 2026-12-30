/**
 * What a test takes of the front end beside its extractions (T-P6-520). Noted extractions that give what they gave stand for a test only when it saw nothing
 * else of the front end. This is read from the texts of the modules on the list of its record, by the reader of imports that makes the list.
 */
import path from "node:path"
import { withoutComments } from "../check-extract-callers.mjs"
import { importsOf, resolveImport, staticImports } from "./test-record.mjs"

export const FRONT = "packages/front/src/"
/** The part of the list of a record that is no source of the front end. A folder of its sources that the test lists stays in it. */
export const besidesFront = ({ file, looks, lists }) => ({ file, looks: looks.filter((name) => !name.startsWith(FRONT)), lists })

/** The modules whose extractions make a note, and the names that give no more than one: `extract.ts` notes what goes through them. The two errors tell how one ended. */
const DOORS = new Set([`${FRONT}extract.ts`, `${FRONT}index.ts`])
const NOTED = new Set(["extractTypeValid", "extractProgram", "ProjectErrors", "CheckerEndedError"])

/**
 * The modules that may start a thread. The tracer tells processes apart and not threads, so one that lost the option of `noteInto` would extract without a note
 * and nobody would see it. Each has the reason why its threads extract nothing.
 */
export const THREADS = new Map([["packages/drt/src/tsrunner.ts", "its threads load the module of the program under test and call its functions"]])
/**
 * What a test may take beside the doors: it runs when a change reaches such a module, and else its extractions stand for it. Any other module makes it run
 * after every change of the front end, since what imports do not show (a module that loads others by a computed path, or keeps a table that others fill)
 * was not looked at there. `write.ts` writes a result to a folder; it takes no other module of the front end, and a row holds that.
 */
export const BESIDE = new Set([`${FRONT}write.ts`])

/**
 * What a test can see of an extraction beside its result, by the words it needs for it: the time it takes, the memory, that it can be ended, and what it asks of a function that
 * the test has replaced, a module, the clock and the environment too. Looked for in the modules of the tests alone; the command line measures its own time, and no test holds a record of that.
 */
const WATCHES = [
  ["times", /\b(?:performance|hrtime|cpuUsage|uptime)\b|\bDate\.now\b|\bnew\s+Date\b(?!\s*\(\s*[^\s)])|\bconsole\s*\.\s*time/],
  ["measures the memory of", /\b(?:memoryUsage|resourceUsage|heapUsed|getHeap\w+|gc)\b|max-old-space/],
  ["may interrupt", /\.kill\(|\bAbort(?:Controller|Signal)\b|["'`]SIG(?:INT|TERM|KILL|STOP)/],
  ["replaces a function under", /\.prototype\b[^\n]*[^=!<>]=[^=>]|\bspyOn\(\s*(?!console\b|process\b)\w/],
  // By the names that such an object has everywhere here: one that got another name first is not seen.
  ["replaces a part of", /\b(?:globalThis|global|process|fs|os|path)\s*(?:\.\s*\w+\s*|\[[^\]\n]*\]\s*)+=[^=>]|\bObject\s*\.\s*(?:assign|definePropert(?:y|ies))\(\s*(?:globalThis|global|process|fs|os|path)\b/],
  ["changes", /\bvi(?:test)?\s*\.\s*(?:mock|doMock|stubGlobal|stubEnv|useFakeTimers|setSystemTime)\b/],
]
/** The modules that hold such a word and see nothing by it, each with the reason. */
export const BLIND = new Map([["tests/support/run-command.mjs", "it ends a command that hangs, and then the test is red"]])
const isTestModule = (file) => /(?:^|\/)(?:tests?|features)\//.test(file)
/** The front end writes to no stream, so a test that listens to them hears nothing of it. A change that writes there ends this. */
const SPEAKS = /\bconsole\s*[.[]|\bprocess\s*\.\s*(?:stdout|stderr|emitWarning)\b/
/** A text that is such a name and nothing else, as in a table of what Node gives, writes nothing (T-P6-521). */
const NAME_ALONE = /(["'`])process\.(?:stdout|stderr|emitWarning)\1/g

/** The folder that the front end lists itself, for the areas of its registry. */
export const LISTED = `${FRONT}registry`
/** A test that goes through one of these folders finds the sources of the front end without a name of them in its text. */
const holdsFront = (folder) => folder !== LISTED && (`${FRONT}`.startsWith(`${folder}/`) || `${folder}/`.startsWith(FRONT))

/** What makes the notes. It is no part of the test. */
const NOTES = "scripts/lib/extraction-recorder.mjs"

/** An installed package takes nothing of the front end: vitest and what it loads are on every list, with threads of their own. */
const isOurs = (file) => !path.isAbsolute(file) && !file.split("/").includes("node_modules")

/** A path of the front end, or the place of its folder, written in any other way: `join(root, "packages", "front")` too, and a pattern, whatever it finds. */
const NAMED = /import\s*\.\s*meta\s*\.\s*glob|front\/src|@ts-lean\/front|packages\/front\/?["'`]|,\s*["'`]front["'`]\s*[,)\]]/

/** What the module `file` takes: `{ none }`, a reason why nobody can say it, or `{ beside }`, the modules of the front end that it takes beside the noted extractions. */
export function takenBy(tree, file) {
  const text = withoutComments(tree.text(file) ?? "")
  const beside = new Set()
  /** The text without the imports of the front end that are read here. */
  let code = ""
  let from = 0
  for (const { specifier, types, names, start, end } of importsOf(text)) {
    const to = resolveImport(tree, file, specifier)
    if (to === null || !to.startsWith(FRONT)) continue
    if (!types && (!DOORS.has(to) || names === null || names.some((name) => !NOTED.has(name)))) beside.add(to)
    code += `${text.slice(from, start)};`
    from = Math.max(from, end)
  }
  code += text.slice(from)
  const named = NAMED.exec(code)
  if (named !== null) return { none: `${file} names the front end in another way than an import: ${named[0]}` }
  if (/\bnew\s+Worker\b/.test(code) && !THREADS.has(file)) return { none: `${file} starts threads, which the tracer does not tell apart` }
  const watch = isTestModule(file) && !BLIND.has(file) ? WATCHES.find(([, word]) => word.test(code)) : undefined
  if (watch !== undefined) return { none: `${file} ${watch[0]} what runs: ${watch[1].exec(code)[0]}` }
  return { beside }
}

/** What `seenBeside` has read of one tree: with it a run reads each module once, not once for each test file. */
export const nothingKnown = () => ({ taken: new Map(), reached: new Map(), imports: new Map() })

/**
 * May the noted extractions of a test stand for it when `changed` is all that differs from its record, whose list is `looks`, with the folders `lists`? Null, or the reason why not.
 * With an empty `allowed` it is the strict rule, by which a test takes nothing beside the doors; the shadow mode says both.
 *
 * @param {{ text(file: string): string | null }} tree @param {readonly string[]} looks @param {readonly string[]} changed
 * @param {{ allowed?: typeof BESIDE, known?: ReturnType<typeof nothingKnown>, lists?: readonly string[] }} [options]
 */
export function seenBeside(tree, looks, changed, { allowed = BESIDE, known = nothingKnown(), lists = [] } = {}) {
  const other = changed.find((file) => !file.startsWith(FRONT))
  if (other !== undefined) return `${other} is no source of the front end`
  const speaks = changed.find((file) => SPEAKS.test(withoutComments(tree.text(file) ?? "").replace(NAME_ALONE, '""')))
  if (speaks !== undefined) return `${speaks} writes to a stream, which a test may listen to`
  const through = lists.find(holdsFront)
  if (through !== undefined) return `it lists the folder ${through}, and may read the front end there`
  const once = (map, key, make) => map.get(key) ?? map.set(key, make()).get(key)
  for (const file of looks) {
    if (file.startsWith(FRONT) || file === NOTES || !isOurs(file) || !/\.(?:[mc]?[jt]s|tsx)$/.test(file)) continue
    const { none, beside } = once(known.taken, file, () => takenBy(tree, file))
    if (none !== undefined) return none
    for (const module of beside) {
      if (!allowed.has(module)) return `${file} takes ${module}`
      const seen = changed.find((each) => once(known.reached, module, () => staticImports(tree, module, known.imports)).has(each))
      if (seen !== undefined) return `${file} takes ${module}, which holds or reaches ${seen}`
    }
  }
  return null
}
