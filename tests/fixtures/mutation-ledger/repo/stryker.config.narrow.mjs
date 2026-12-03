// The fixture repository's narrowed Stryker config (tests/mutation-ledger.test.ts): stryker.config.mjs with `mutate`
// taken from DEMO_MUTATE (comma-separated), to produce the narrowed runs the verifier must refuse or drop: a line-range
// shard, and a narrowed incremental run that carries stale out-of-scope results over.
import base from "./stryker.config.mjs"

export default { ...base, mutate: (process.env.DEMO_MUTATE ?? "").split(",").filter((entry) => entry !== "") }
