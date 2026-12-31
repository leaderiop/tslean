#!/usr/bin/env node
/**
 * Every refusal of the front end and of the translator for qadi core (the pinned commit) and the vendored libraries, with its message.
 *
 *   node --experimental-strip-types .plan/reports/P6-open-task-uses/refusals.mjs [<text or code>]
 *
 * One line a refused declaration: program, declaration, whether every refusal that is reported for it matches the text ("alone"), the
 * first code and message. The front end often reports only the first cause in a declaration, so "alone" is an upper bound. A program
 * that is refused as a whole is named and left out.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { extractTypeValid } from "../../../packages/front/src/extract.ts"
import { translate } from "../../../packages/translate/src/translation.ts"
import { openQadi } from "../../../scripts/lib/qadi-snapshot.mjs"

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
const wanted = process.argv[2] ?? ""
const generality = path.join(REPO, "fixtures/generality")
const qadi = openQadi({ repoRoot: REPO })
try {
  const projects = [["qadi", qadi.root, "packages/core/tsconfig.src.json"], ...fs.readdirSync(generality).sort().map((name) => [name.split("@")[0], path.join(generality, name), "tsconfig.ts-lean.json"])]
  for (const [name, root, tsconfig] of projects) {
    let result
    try {
      result = await extractTypeValid(path.join(root, tsconfig), { repoRoot: root })
    } catch (error) {
      console.log(`${name}: refused as a whole: ${String(error).replace(/\s+/g, " ").slice(0, 160)}`)
      continue
    }
    const refused = result.outcomes.filter((o) => o.status === "refused")
    const causes = new Map(refused.map((o) => [o.decl, []]))
    for (const { code, message, span } of result.program.diagnostics) {
      const around = refused.filter((o) => span && o.span.file === span.file && o.span.start <= span.start && span.start <= o.span.end)
      const inner = around.sort((a, b) => a.span.end - a.span.start - (b.span.end - b.span.start))[0]
      if (inner !== undefined) causes.get(inner.decl).push(`${code} ${message.replace(/\s+/g, " ")}`)
    }
    for (const [id, d] of translate(result.program.modules).declarations) if (d.status !== "emitted") causes.set(id, [`${d.code} ${d.detail}`])
    let matched = 0
    let alone = 0
    for (const [decl, all] of causes) {
      const hits = all.filter((cause) => cause.includes(wanted))
      if (hits.length === 0) continue
      matched += 1
      if (hits.length === all.length) alone += 1
      console.log(`${name} ${decl} ${hits.length === all.length ? "alone" : "with others"} ${hits[0].slice(0, 260)}`)
    }
    console.log(`${name}: ${refused.length} refused by the front end, ${matched} match, ${alone} alone`)
  }
} finally {
  qadi.dispose()
}
