// T-P2-102 measurement method (not a gate): which test files extract (call tsgo) while vitest collects them, from the
// collection probe's CPU-profile summaries (README.md "Method", step 5), as canonical JSON.
//
//   node .reports/tsl/mutation-cost/method/collection-extractors.mjs > .reports/tsl/mutation-cost/raw/collection-extractors.json
//
// Run from the repository root at the measured commit. Threshold: a file counts when its collection profile has at least
// THRESHOLD_MS of `tsgo-api` time. Below it the probe shows only 0 or 1 ms: one sample of loading
// `typescript/dist/api` at import, not an extraction (those files extract inside `it`); the files that do extract show
// 89 ms and more. `asyncDescribe` says whether the file has a `describe(…, async …)` body (the regex below); a file
// without one extracts at collection some other way (for example a top-level loop awaiting a helper).
import { readFileSync } from "node:fs"

const THRESHOLD_MS = 10
const DIR = ".reports/tsl/mutation-cost/raw"
const ASYNC_DESCRIBE = /describe(\.\w+)*\(.*async/

const sorted = (value) =>
  Array.isArray(value)
    ? value.map(sorted)
    : value !== null && typeof value === "object"
      ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]))
      : value

const out = { thresholdTsgoApiMs: THRESHOLD_MS }
for (const pkg of ["front", "translate"]) {
  const { perFile, profiles } = JSON.parse(readFileSync(`${DIR}/${pkg}-collection-cpu-summary.json`, "utf8"))
  const files = Object.keys(perFile).sort()
  const extracting = files
    .filter((file) => perFile[file].tsgoApiMs >= THRESHOLD_MS)
    .map((file) => ({
      asyncDescribe: readFileSync(file, "utf8").split("\n").some((line) => ASYNC_DESCRIBE.test(line)),
      file,
      frontSrcInclusiveMs: perFile[file].frontSrcInclusiveMs,
      tsgoApiMs: perFile[file].tsgoApiMs,
    }))
    .sort((a, b) => b.tsgoApiMs - a.tsgoApiMs || a.file.localeCompare(b.file))
  const belowThreshold = files.filter((file) => perFile[file].tsgoApiMs > 0 && perFile[file].tsgoApiMs < THRESHOLD_MS)
  out[pkg] = {
    attributedFiles: files.length,
    belowThresholdNonZero: belowThreshold,
    extracting,
    extractingCount: extracting.length,
    profiles,
  }
}
process.stdout.write(`${JSON.stringify(sorted(out), null, 2)}\n`)
