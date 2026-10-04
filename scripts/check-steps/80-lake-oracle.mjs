import { spawnSync } from "node:child_process"
import path from "node:path"
import { resolveLake } from "../../packages/cli/src/lean/index.ts"

export const title = "lake build tsl-oracle (the DRT Lean oracle) + oracle axiom audit + protocol smoke"

/** T-P4-02 (EL-COMP-009 §7). The oracle executable must build from the
 * generated corpus (the generated files themselves are pinned by step 74/77
 * and the determinism gate 78), every oracle declaration must be free of
 * `axiom`/`sorry`/`admit`/`native_decide` and non-allowlisted axioms (the
 * `TsLeanCorpus` token scan of step 75 covers the per-module files; this
 * audit covers the declarations of the `TsLeanCorpus.Oracle` library), and
 * one request must round-trip through the process. Runs after step 75, so
 * the corpus is already built: the incremental cost is the native compile of
 * the oracle modules and the link (measured ≈10 s cold, ≈1 s warm). */
export function run() {
  const build = spawnSync(resolveLake().path, ["build", "tsl-oracle"], { stdio: "inherit" })
  if (build.error !== undefined) throw build.error
  if ((build.status ?? 1) !== 0) {
    console.error("lake build tsl-oracle failed")
    return build.status ?? 1
  }
  const audit = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLeanCorpus.Oracle"], { stdio: "inherit" })
  if (audit.error !== undefined) throw audit.error
  if ((audit.status ?? 1) !== 0) return audit.status ?? 1
  const request = '{"fn":"v:apps/predicate-tree.ts#evalTree","args":[{"rec":[["tag","compare"],["op","Gte"],["bound",{"int":"3"}],["children",{"arr":[]}]]},{"int":"5"}]}\n'
  const smoke = spawnSync(path.join(".lake", "build", "bin", "tsl-oracle"), [], { input: request, encoding: "utf8", timeout: 60000 })
  if (smoke.error !== undefined) throw smoke.error
  if (smoke.stdout !== '{"ok":true}\n') {
    console.error(`tsl-oracle smoke: expected {"ok":true}, got ${JSON.stringify(smoke.stdout)} (exit ${smoke.status})`)
    return 1
  }
  console.log("tsl-oracle: built, audited, answered the smoke request")
  return 0
}
