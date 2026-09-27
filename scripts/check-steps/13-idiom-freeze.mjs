// Idiom-freeze ratchet (ADR-EL-001): the legacy pipeline must not grow past
// the frozen baseline. Three measures, defined in
// `scripts/idiom-freeze-baseline.json` (frozen at commit abe2d6f per H-2):
//   1. the SUB-R rule count in the supported-subset spec,
//   2. the line count of `src/extract.ts`,
//   3. the set of legacy `E0NN` diagnostic codes used under `src/`.
// Growth fails this gate. Soundness fixes (T-M0-06/07/08) that legitimately
// change a number update the baseline file in the same commit, with a reason
// in the commit message.

import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"

const BASELINE_PATH = "scripts/idiom-freeze-baseline.json"

function walkTsFiles(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkTsFiles(full, acc)
    else if (entry.name.endsWith(".ts")) acc.push(full)
  }
  return acc
}

export const title = "idiom freeze: legacy pipeline cannot grow past the ADR-EL-001 baseline"

export function run() {
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"))
  const failures = []

  const subsetSpec = readFileSync(baseline.measures.subsetRuleCount.file, "utf8")
  const ruleCount = subsetSpec.split("\n").filter((line) => line.startsWith("| SUB-R-")).length
  const ruleMax = baseline.measures.subsetRuleCount.max
  if (ruleCount > ruleMax) {
    failures.push(
      `SUB-R rule count grew: ${ruleCount} > ${ruleMax} (ADR-EL-001 freezes idiom rounds; ` +
        "a soundness fix updates scripts/idiom-freeze-baseline.json in the same commit)",
    )
  }

  const extractText = readFileSync(baseline.measures.extractLines.file, "utf8")
  const lineCount = extractText.split("\n").filter((line, index, all) => index < all.length - 1 || line !== "").length
  const lineMax = baseline.measures.extractLines.max
  if (lineCount > lineMax) {
    failures.push(
      `src/extract.ts grew: ${lineCount} lines > ${lineMax} ` +
        "(update scripts/idiom-freeze-baseline.json in the same commit with a reason)",
    )
  }

  const allowed = new Set(baseline.measures.diagnosticCodes.allowed)
  const seen = new Set()
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith(".ts")) {
        for (const match of readFileSync(full, "utf8").matchAll(/(?<!U\+)E0[0-9]{2}\b/g)) {
          seen.add(match[0])
        }
      }
    }
  }
  walk("src")
  const unknown = [...seen].filter((code) => !allowed.has(code)).sort()
  if (unknown.length > 0) {
    failures.push(`new legacy diagnostic code(s) appeared: ${unknown.join(", ")}`)
  }

  if (failures.length > 0) {
    console.error(`idiom-freeze: baseline exceeded (${BASELINE_PATH}, frozen at ${baseline.frozenAtCommit})`)
    for (const failure of failures) console.error(`idiom-freeze: ${failure}`)
    return 1
  }
  console.log(
    `idiom-freeze: within baseline (SUB-R rules ${ruleCount}/${ruleMax}, extract.ts ${lineCount}/${lineMax} lines, codes ${seen.size}/${allowed.size})`,
  )
  return 0
}

// Direct invocation for standalone verification (`node scripts/check-steps/
// 13-idiom-freeze.mjs`); the check runner imports { title, run } instead.
import { pathToFileURL } from "node:url"
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = run()
}
