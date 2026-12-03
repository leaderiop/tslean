// T-P2-102 measurement method (not a gate): the cost of one front extraction of a small fixture, split into its
// TypeScript part (spawning tsgo and opening the project, through front's own withApi) and the whole
// extractTypeValid call, repeated N times in one process (so module load is paid once, as in a test worker). It also
// times what project.ts does after opening: fetching every SourceFile over the pipe, split into the default-library
// files (fetched, then filtered out) and the project's own.
//
//   node .reports/tsl/mutation-cost/method/tsgo-bench.mjs <tsconfig> [N] > <out.json>
import path from "node:path"
import { performance } from "node:perf_hooks"
import { fileURLToPath } from "node:url"
import { extractTypeValid } from "../../../../packages/front/src/extract.ts"
import { withApi } from "../../../../packages/front/src/tsapi.ts"

const REPO = fileURLToPath(new URL("../../../../", import.meta.url))
const tsconfig = process.argv[2]
const n = Number(process.argv[3] ?? 10)
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

const open = []
const openOnly = []
const libFetch = []
const ownFetch = []
let libFiles = 0
let ownFiles = 0
for (let i = 0; i < n; i++) {
  const t0 = performance.now()
  withApi(path.dirname(path.resolve(REPO, tsconfig)), (session) => {
    const t1 = performance.now()
    const opened = session.openProject(path.resolve(REPO, tsconfig))
    openOnly.push(performance.now() - t1)
    let lib = 0
    let own = 0
    libFiles = 0
    ownFiles = 0
    for (const name of opened.program.getSourceFileNames()) {
      const t2 = performance.now()
      const file = opened.program.getSourceFile(name)
      const ms = performance.now() - t2
      if (file !== undefined && opened.program.isSourceFileDefaultLibrary(file)) {
        lib += ms
        libFiles++
      } else {
        own += ms
        ownFiles++
      }
    }
    libFetch.push(lib)
    ownFetch.push(own)
  })
  open.push(performance.now() - t0)
}
const extract = []
for (let i = 0; i < n; i++) {
  const t0 = performance.now()
  await extractTypeValid(tsconfig, { repoRoot: REPO })
  extract.push(performance.now() - t0)
}
const r = (value) => Math.round(value * 10) / 10
process.stdout.write(`${JSON.stringify({ tsconfig, n, spawnOpenCloseMedianMs: r(median(open)), openProjectMedianMs: r(median(openOnly)), libFiles, libSourceFileFetchMedianMs: r(median(libFetch)), ownFiles, ownSourceFileFetchMedianMs: r(median(ownFetch)), extractTypeValidMedianMs: r(median(extract)) })}\n`)
