// Regenerates the committed tsl-value/0 golden corpus (EL-COMP-009):
//   packages/tsir/test/value.golden.json  — the shared canonical cases
//   lean/TsLean/Tests/Value.lean          — the Lean mirror guards
// Run explicitly after changing the corpus:
//   node --experimental-strip-types packages/tsir/test/update-value-golden.mjs
import { writeFileSync } from "node:fs"

const { GOLDEN_DOCUMENT, GOLDEN_PATH, LEAN_MIRROR_DOCUMENT, LEAN_MIRROR_PATH } =
  await import("./value-cases.ts")

writeFileSync(GOLDEN_PATH, GOLDEN_DOCUMENT, "utf8")
writeFileSync(LEAN_MIRROR_PATH, LEAN_MIRROR_DOCUMENT, "utf8")
console.log("update-value-golden: wrote value.golden.json and TsLean/Tests/Value.lean")
