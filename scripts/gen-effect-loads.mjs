#!/usr/bin/env node
/**
 * Writes `packages/front/src/lower/effect-loads.json`, what each file of the installed release of Effect loads (T-P6-876):
 *
 *   node --experimental-strip-types scripts/gen-effect-loads.mjs
 *
 * `packages/front/test/effect-loads.test.ts` makes it again and compares.
 */
import "./lib/memory-limit.mjs"
import { writeFileSync } from "node:fs"
import path from "node:path"
import { REPO } from "../packages/front/test/support/construct-samples.ts"
import { TABLE, tableOfEffect } from "../packages/front/test/support/effect-loads.ts"

const table = path.join(REPO, TABLE)
writeFileSync(table, tableOfEffect())
console.log(`gen-effect-loads: ${TABLE} written`)
