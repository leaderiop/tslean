import { parentPort, Worker, workerData } from "node:worker_threads"
import type { TsirModule } from "@ts-lean/tsir"
import { translate, type DeclarationOutcome } from "../../src/index.ts"

/** The outcomes of the declarations of `modules`, translated on a stack of one megabyte, as a program has it: a test has four. */
export const translatedOnOneMegabyte = (modules: readonly TsirModule[]): Promise<readonly DeclarationOutcome[]> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url) as unknown as string, { workerData: { translate: modules }, resourceLimits: { stackSizeMb: 1 } })
    worker.on("message", (outcomes) => resolve(outcomes as readonly DeclarationOutcome[]))
    worker.on("error", reject)
  })

const asked = workerData as { readonly translate?: readonly TsirModule[] } | null
if (asked?.translate !== undefined) parentPort?.postMessage([...translate(asked.translate).declarations.values()])
