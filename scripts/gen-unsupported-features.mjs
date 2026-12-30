#!/usr/bin/env node
/**
 * Writes `docs/unsupported-features.md` from the samples of the construct coverage (EL-COMP-016, T-P6-329):
 *
 *   node --experimental-strip-types scripts/gen-unsupported-features.mjs
 *
 * What stands below the heading of the legacy dialect stays as it is. `packages/front/test/construct-coverage.test.ts` compares the page.
 */
import "./lib/memory-limit.mjs"
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { PARTS, REPO, samplesOf } from "../packages/front/test/support/construct-samples.ts"
import { LEGACY, PAGE, pageOf } from "../packages/front/test/support/unsupported-page.ts"

const page = path.join(REPO, PAGE)
const text = readFileSync(page, "utf8")
if (!text.includes(`\n${LEGACY}\n`)) throw new Error(`${PAGE} has no heading "${LEGACY}"`)
const samples = []
for (const part of PARTS) samples.push(...(await samplesOf(part)))
writeFileSync(page, pageOf(samples, text.slice(text.indexOf(`\n${LEGACY}\n`) + 1)))
console.log(`gen-unsupported-features: ${PAGE} written`)
