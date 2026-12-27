import { parentPort, Worker, workerData } from "node:worker_threads"
import { translate, type DeclarationOutcome } from "../../../translate/src/index.ts"
import { extractProgram } from "../../src/extract.ts"

/** The outcomes of the declarations of the program in `dir`, extracted and translated on a stack of one megabyte, as a program has it: a test has
 * four. */
export const outcomesOnOneMegabyte = (dir: string): Promise<readonly DeclarationOutcome[]> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url) as unknown as string, { workerData: { program: dir }, resourceLimits: { stackSizeMb: 1 } })
    worker.on("message", (outcomes) => resolve(outcomes as readonly DeclarationOutcome[]))
    worker.on("error", reject)
  })

const asked = workerData as { readonly program?: string } | null
if (asked?.program !== undefined) {
  const { program } = await extractProgram(`${asked.program}/tsconfig.json`, { repoRoot: asked.program })
  parentPort?.postMessage([...translate(program.modules).declarations.values()])
}
