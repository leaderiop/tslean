import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { chainOfFunctions, interfaces, literals, writeScaleProject } from "./support/scale-projects.ts"

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

/** What the front end does for one declaration more, in counts of the engine (support/work-count.ts): the blocks of code that it enters, and the bytes that it allocates.
 *
 * Measured at 200, 400 and 600 declarations, four times with Node 22.22.0 and with 26 at loads of 75 to 165, below two temporary folders. The growth is what the last 200 add
 * against what the 200 before them add. `walk`, `slower`, `copy` and `twice` are the planted regressions of scale-sweep.test.ts. `json` is a round trip through JSON for each
 * literal, of 300 times its fields. `old` is the search for a form as it was before T-P6-878, which began at the start of the file for each statement:
 *
 *   |          | chain                          | interfaces               | literals                          | red                    |
 *   | now      | 26,207 to 26,223 blocks, 1.004 | 3,240 blocks, 1.003      | 21,579 blocks, 1.001              |                        |
 *   |          | 1,443,229 to 1,448,981 bytes   | 218,890 to 220,584 bytes | 1,226,691 to 1,230,692 bytes      |                        |
 *   | `old`    | growth 1.096                   |                          | growth 1.052                      | chain, literals        |
 *   | `walk`   |                                |                          | growth 1.096                      | literals               |
 *   | `slower` | 44,218 blocks                  | 5,525 blocks             | 32,363 blocks                     | all three              |
 *   | `copy`   |                                | 566,809 bytes            | 2,220,286 bytes                   | interfaces, literals   |
 *   | `twice`  | 1,586,199 bytes                | 262,394 bytes            | 1,368,647 bytes                   | all three              |
 *   | `json`   |                                |                          | 1,335,575 bytes                   | literals               |
 *
 * A wait by the clock (`slower`) enters fewer blocks on a slower processor. What neither count sees is work of the engine that
 * allocates nothing, a sort of a list in place or a search in a long text: for that the chain and the interfaces have `cpu`, and the literals have nothing. Their time
 * against that of the interfaces, in one process, was no measure: 4.6 to 5.0 as it is and 5.4 to 5.7 with a round trip through JSON that made it a sixth slower, here alone.
 * A change of front that does more on purpose raises a limit here, with its reason. */
const WORK = [
  ["chain", chainOfFunctions, { blocks: 28_800, bytes: 1_530_000 }],
  ["interfaces", interfaces, { blocks: 3_500, bytes: 233_000 }],
  ["literals", literals, { blocks: 23_700, bytes: 1_300_000 }],
] as const
/** Of the blocks, against 1, which a linear front end has; a search in a sorted list makes it a little more. */
const WORK_GROWTH = 1.02
/** The optimiser's code is not counted, and neither is code that the engine has thrown away. */
const COUNTS_ALL = ["--no-opt", "--no-maglev", "--no-flush-bytecode", "--no-warnings", "--experimental-strip-types"]
/** The path of a project is in the questions and the answers: 110 characters more were 3 % more bytes. So all have the same length, wherever the temporary folder is, and a
 * `package.json` of their own, which is otherwise looked for in every folder above. */
const PATH_LENGTH = 200

function countedProject(source: string): string {
  const above = mkdtempSync(join(tmpdir(), "tslean-scale-"))
  dirs.push(above)
  expect(above.length, `${above}: the temporary folder has too long a path for this count`).toBeLessThan(PATH_LENGTH - 1)
  const dir = join(above, "p".repeat(PATH_LENGTH - above.length - 1))
  mkdirSync(dir)
  writeFileSync(join(dir, "package.json"), '{ "type": "module" }')
  writeScaleProject(dir, source)
  return dir
}

describe.skipIf("__stryker__" in globalThis)("the work for a declaration is counted (T-P6-878)", () => {
  it.each(WORK)("%s: as much for the last 200 as for the 200 before them, and no more than that", (name, source, most) => {
    // The first project pays for what is made once.
    const roots = [50, 200, 400, 600].map((n) => countedProject(source(n)))
    const { code, stdout, stderr } = runCommand(process.execPath, [...COUNTS_ALL, join(import.meta.dirname, "support/work-count.ts"), ...roots])
    expect(code, stderr).toBe(0)
    const [, a, b, c] = JSON.parse(stdout) as ReadonlyArray<{ readonly blocks: number; readonly bytes: number }>
    const measured = `${name}: ${stdout}`
    expect((c!.blocks - b!.blocks) / (b!.blocks - a!.blocks), measured).toBeLessThan(WORK_GROWTH)
    expect((c!.blocks - a!.blocks) / 400, measured).toBeLessThan(most.blocks)
    expect((c!.bytes - a!.bytes) / 400, measured).toBeLessThan(most.bytes)
  })
})
