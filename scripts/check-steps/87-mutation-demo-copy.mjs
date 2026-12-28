// T-TRK-09 (D-01, finding T10; merge-gate 55, CCR-EL-352): the whole-demo poller of T-TRK-08 runs in
// `pnpm check`. It runs `scripts/mutation-demo.mjs` end to end (the real Lean gate and the real differential
// test, against a mutated COPY under the temp root) while it reads `fixtures/apps/permission-key.ts` every 2 ms,
// and fails on any read whose sha256 differs from the pre-run one, a non-zero demo exit, a report under the temp
// root that does not record the fixture as unchanged, or a scratch directory left behind. A regression of the
// demo to an in-place edit of the fixture therefore fails the gate, not only a hand run.
//
// In-process: the poller's `run()` is imported; `node scripts/check-mutation-demo-copy.mjs` stays the hand-run
// entry. It writes no tracked file (the demo's report goes to a temporary directory it removes).
export { run, title } from "../check-mutation-demo-copy.mjs"
export const lane = "beside-builds"
