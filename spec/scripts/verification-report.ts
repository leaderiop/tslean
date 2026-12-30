/**
 * DoD 15 — verification reports (DP-M08): regenerate every leg report and
 * validate P4 completeness + freshness. Thin wrapper over src/report.ts.
 */
import { runForAllLegs, validateReport as validate } from "../../src/report.ts"
import "../../scripts/lib/handed-over.mjs"

const results = runForAllLegs()
let ok = true
for (const { fixture, report } of results) ok = validate(report, fixture) && ok
console.log(`verification-reports: ${results.length} reports generated and validated — ${ok ? "OK" : "VIOLATIONS"}`)
if (!ok) process.exit(2)
