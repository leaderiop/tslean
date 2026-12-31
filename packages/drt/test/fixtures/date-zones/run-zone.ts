// T-P6-54: one DRT run in ONE zone, in a process of its own (realm.8: the zone is the process's, and `TZ` is never
// reassigned during a run). Started by `packages/drt/test/date-zones.test.ts` with `TZ` = the zone's name and
// `TSL_ZONE` = its offset table (inherited by the oracle). argv: the run's JSON (functions, types, modules, oracle,
// seed, cases, timeout, zone). Writes the report JSON on stdout.
import { readFileSync } from "node:fs"
import { programTypeTable, valueCodec } from "@ts-lean/tsir"
import { runDrt } from "../../../src/run.ts"
import { literalPools } from "../../../src/pools.ts"

const input = JSON.parse(readFileSync(process.argv[2]!, "utf8"))
const codec = valueCodec(programTypeTable(input.tsir))
const literals = new Map(input.tsir.map((m: { path: string }) => [m.path, literalPools(m as never)] as const))
const report = await runDrt({
  functions: input.functions,
  codec,
  literals,
  oracle: input.oracle,
  modules: input.modules,
  seed: input.seed,
  casesPerFunction: input.cases,
  timeoutMs: input.timeoutMs,
  profile: "test",
  maxShrinks: 40,
  ...(input.zone === null ? {} : { zone: input.zone }),
})
process.stdout.write(JSON.stringify(report))
