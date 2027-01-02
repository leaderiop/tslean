import { Session } from "node:inspector"
import * as v8 from "node:v8"
import { join } from "node:path"
import { extractProgram } from "../../src/extract.ts"

/** T-P6-878: what the front end does for each of the projects that the command line names, as JSON: the blocks of code that it enters, and the bytes that it allocates. Both are
 * counts of the engine, so they say the same on each machine, which no time does. It runs in a Node of its own, started with `COUNTS_ALL`: code that the optimiser has made, or
 * that the engine has thrown away in between, is not counted. What the engine does itself enters no block, but a copy or a round trip through JSON allocates. */

interface Coverage {
  readonly result: ReadonlyArray<{ readonly url: string; readonly functions: ReadonlyArray<{ readonly ranges: ReadonlyArray<{ readonly count: number }> }> }>
}

const session = new Session()
session.connect()
const ask = (method: string, options: object = {}): unknown => {
  let answer: unknown
  session.post(method, options, (error, result) => {
    if (error !== null) throw new Error(`${method}: ${error.message}`)
    answer = result
  })
  return answer
}
/** The blocks entered since the last question. */
const taken = (): number =>
  (ask("Profiler.takePreciseCoverage") as Coverage).result
    .filter(({ url }) => /\/packages\/[^/]+\/src\//.test(url))
    .reduce((sum, { functions }) => functions.reduce((all, { ranges }) => ranges.reduce((some, { count }) => some + count, all), sum), 0)

ask("Profiler.enable")
ask("Profiler.startPreciseCoverage", { callCount: true, detailed: true })

interface Heap { readonly heapStatistics: { readonly usedHeapSize: number } }
/** `node:v8` as this file uses it (the packages declare node's modules by hand). */
const { GCProfiler, getHeapStatistics } = v8 as unknown as {
  readonly GCProfiler: new () => { start(): void; stop(): { readonly statistics: ReadonlyArray<{ readonly beforeGC: Heap; readonly afterGC: Heap }> } }
  readonly getHeapStatistics: () => { readonly used_heap_size: number }
}
/** The bytes allocated while `work` runs: by how much the heap grew, and what each collection took from it. */
async function allocated(work: () => Promise<void>): Promise<number> {
  const collections = new GCProfiler()
  collections.start()
  const before = getHeapStatistics().used_heap_size
  await work()
  const grown = getHeapStatistics().used_heap_size - before
  return collections.stop().statistics.reduce((sum, { beforeGC, afterGC }) => sum + beforeGC.heapStatistics.usedHeapSize - afterGC.heapStatistics.usedHeapSize, grown)
}

const counts: Array<{ readonly blocks: number; readonly bytes: number }> = []
for (const root of process.argv.slice(2)) {
  taken()
  const bytes = await allocated(async () => {
    const { outcomes } = await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })
    if (outcomes.some(({ status }) => status !== "extracted" && status !== "typeOnly")) throw new Error(`${root}: not everything is extracted`)
  })
  counts.push({ blocks: taken(), bytes })
}
console.log(JSON.stringify(counts))
