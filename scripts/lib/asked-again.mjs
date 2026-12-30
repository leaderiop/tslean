/** Asks a request again that `noted-extractions.mjs` holds. A module of its own: it loads the front end, and what only reads notes does not (T-P6-720). */
import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { HOOK, noting } from "./extraction-recorder.mjs"

let last
/** Makes a noted request again with the front end as it is, and gives its new answer (`{ name, hash }` or `{ none }`). For a process of its own. */
export async function askAgain(request) {
  // Also in the place of the notes of a recorder above: this process then opens the front end without notes there, and its record says so.
  globalThis[HOOK] = () => noting((event) => (last = event))
  const doors = await import("../../packages/front/src/extract.ts")
  const { REPO } = await import("../../packages/translate/test/support/recorded-program.ts")
  const scratch = request.program === undefined ? undefined : mkdtempSync(path.join(os.tmpdir(), "tsl-ask-"))
  const root = scratch === undefined ? path.join(REPO, request.in) : path.join(scratch, "program")
  try {
    if (scratch !== undefined) (await import("./written-program.mjs")).writeProgram(request.program, root)
    const tsconfig = request.program?.tsconfig ?? request.tsconfig
    await (request.door === "extractProgram" ? doors.extractProgram : doors.extractTypeValid)(request.whole ? path.join(root, tsconfig) : tsconfig, { repoRoot: root, ...request.options }).catch(() => {})
    return last
  } finally {
    if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true })
  }
}
