import { appendFileSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll } from "vitest"
import { RECORDED_DIR, RECORD_COMMAND, REPO, asked, askedKey, below, decodeRecording, exists, programRequest, recordingFile, recordingName, requestsFile, unpackRecording } from "./recorded-program.ts"
import type { Asked, ProgramOptions, ProjectError, RecordedExtract } from "./recorded-program.ts"

/** The TSIR of a test's programs, read from committed recordings (D-33): the front end does not run.
 *
 *     const recorded = recordings(import.meta.url)
 *     const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
 *
 * It answers as `extractTypeValid(tsconfig, { repoRoot })` does, each time with a fresh value: a project the front end
 * refuses is a rejection with {@link ProjectErrors}. A program a test writes to a directory of its own is
 * `recorded(tsconfig, { root: dir })`.
 *
 * There is no way back to the front end: a program without a recording fails the test and names the command that makes
 * it. Each test file also has the list of what it asks for, so that a recording nobody asks for is found: a request that
 * is not on it fails (but see {@link ReadOptions.walked}), and so does an entry that a whole green run of the file did not
 * ask for. */

/** The front end's `ProjectErrors`, for a refusal that was recorded. */
export class ProjectErrors extends Error {
  readonly errors: readonly ProjectError[]

  constructor(errors: readonly ProjectError[]) {
    super(`project refused: ${errors.map((e) => `${e.span.file}:${e.span.line}:${e.span.column}: ${e.code} ${e.message}`).join("; ")}`)
    this.name = "ProjectErrors"
    this.errors = errors
  }
}

export interface ReadOptions extends ProgramOptions {
  readonly root?: string
  /** For a test that walks the programs of all the others: one that has a recording need not be on the list of this test,
   * so a program that comes with its own test needs no edit here. When no test lists it any more, its recording is dropped
   * and it is missing here. */
  readonly walked?: true
}
export type Recorded = (tsconfig: string, options?: ReadOptions) => Promise<RecordedExtract>

export interface RecordingPlace {
  /** The directory of the recordings and the lists. */
  readonly directory: string
  /** Where `scripts/record-tsir.mjs` collects what a run asks for; undefined in every other run. */
  readonly collect: string | undefined
}
/** The script may work on another directory; a run that is not the script's reads the committed one, whatever is set. */
const here = (): RecordingPlace => {
  const collect = process.env["TSL_RECORD_TSIR"]
  return { directory: (collect === undefined ? undefined : process.env["TSL_RECORD_TSIR_DIRECTORY"]) ?? join(REPO, RECORDED_DIR), collect }
}

/** The reader for one test file, without its check at the end. `place` is for the test of this module. */
export function reader(test: string, place: RecordingPlace = here()): { readonly recorded: Recorded; readonly unasked: () => readonly string[] } {
  const list = join(place.directory, requestsFile(test))
  const command = `${RECORD_COMMAND} ${test}`
  const listed = new Set(exists(list) ? (JSON.parse(readFileSync(list, "utf8")) as readonly Asked[]).map(askedKey) : [])
  const seen = new Set<string>()
  const recorded: Recorded = async (tsconfig, options = {}) => {
    const request = programRequest(tsconfig, options)
    const name = recordingName(request)
    const entry = asked(request, name)
    const key = askedKey(entry)
    seen.add(key)
    const file = join(place.directory, recordingFile(name))
    const missing = !exists(file)
    if (place.collect !== undefined) {
      if (missing) writeFileSync(join(place.collect, `${name}.request.json`), JSON.stringify(request))
      appendFileSync(join(place.collect, "asked.jsonl"), `${JSON.stringify({ test, entry })}\n`)
    }
    if (missing) throw new Error(`no recorded TSIR for ${request.tsconfig} as ${test} asks for it (the program is new or was edited). Make it with\n  ${command}`)
    if (!listed.has(key) && place.collect === undefined && options.walked !== true) throw new Error(`${test} asks for ${request.tsconfig}, which is not on its list ${RECORDED_DIR}/${requestsFile(test)}. Bring it up to date with\n  ${command}`)
    const { recording } = decodeRecording(unpackRecording(readFileSync(file)), { root: resolve(options.root ?? REPO), repository: REPO })
    if ("refused" in recording) throw new ProjectErrors(recording.refused)
    return recording.result
  }
  return { recorded, unasked: () => [...listed].filter((key) => !seen.has(key)) }
}

/** What vitest hands to `afterAll`, as far as it is read here. */
interface Task {
  readonly mode?: string
  readonly result?: { readonly state?: string }
  readonly tasks?: readonly Task[]
}
/** Did every test of the file run and pass? With `-t`, a skipped or a red test, a request may be missing for that reason. */
export const wholeAndGreen = (task: Task): boolean => (task.tasks === undefined ? task.mode === "run" && task.result?.state === "pass" : task.tasks.every(wholeAndGreen))

/** Throws when the finished `suite` of `test` asked for less than its list names. */
export function checkAsked(test: string, suite: Task, unasked: readonly string[]): void {
  if (unasked.length > 0 && wholeAndGreen(suite)) throw new Error(`${test} no longer asks for ${unasked.join(", ")}, which its list of recordings names. Bring the list up to date with\n  ${RECORD_COMMAND} ${test}`)
}

/** The recordings of the test file `url` (`import.meta.url`). Call it once, at the top level of the file. `place` is for the
 * test of this module. */
export function recordings(url: string, place: RecordingPlace = here()): Recorded {
  const test = below(REPO, fileURLToPath(url)) ?? url
  const { recorded, unasked } = reader(test, place)
  afterAll(({}, suite: unknown) => {
    if (place.collect === undefined) checkAsked(test, suite as Task, unasked())
  })
  return recorded
}
