// The main-line mutation policy (T-P2-108, D-15 decisions 11 and 12, as D-16 amends them for front), over the
// attestations on `mutation-ledger`: (a) the red-package admission rule for the merge base..HEAD (for front, scoped to
// front-core), (b) the staleness bound set from the committed audit-cycle projection (or, when it does not fit, the
// H-16 escalation and no bound), (c) on a phase exit of T-P2-EXIT or later (the branch or a commit names it) or a
// release (TSL_MUTATION_RELEASE=1), a green audit attestation of tsir, translate and front-core (a scoped front
// attestation over `.plan/mutation-scope.json#front-core`) at HEAD's input hash, plus a complete front refusal-guard
// census (T-P2-155; reported missing until it lands), and (d) the scope file covering every front source file once.
// front-rest is advisory and gates nothing. The rules and their reasons are in scripts/mutation-policy.mjs. Nothing is
// written: a re-attestation filing request is printed for the orchestrator (PROTOCOL §5).
//
// TSL_MUTATION_BASE names the base of the merge (default `main`, as in check-step 65); TSL_MUTATION_PR_EVIDENCE names
// a cold PR-mode result (T-P2-66, `tsl-mutation-pr/1`) that can admit a merge into a red package.
import { readFileSync } from "node:fs"
import { evaluate } from "../mutation-policy.mjs"

export const title = "mutation policy (red admission, staleness, exits, front scope; D-15, D-16)"
export const lane = "beside-builds"

/** Reads the PR-mode result TSL_MUTATION_PR_EVIDENCE names; an unreadable one is an error, never ignored. */
export function prEvidenceOf(env = process.env) {
  const file = env.TSL_MUTATION_PR_EVIDENCE
  if (file === undefined || file === "") return undefined
  return JSON.parse(readFileSync(file, "utf8"))
}

/** The step. `root` is the repository (tests pass a throwaway one); `options` reach evaluate().
 * @param {{ root?: string, log?: (line: string) => unknown, error?: (line: string) => unknown, env?: NodeJS.ProcessEnv, [option: string]: unknown }} [given] */
export function run({ root = process.cwd(), log = console.log, error = console.error, env = process.env, ...options } = {}) {
  let prEvidence
  try {
    prEvidence = prEvidenceOf(env)
  } catch (cause) {
    error(`mutation policy: TSL_MUTATION_PR_EVIDENCE ${env.TSL_MUTATION_PR_EVIDENCE} does not read as JSON (${cause.message})`)
    return 1
  }
  const result = evaluate(root, { prEvidence, release: env.TSL_MUTATION_RELEASE === "1", base: env.TSL_MUTATION_BASE, ...options })
  for (const line of result.lines) log(line)
  for (const line of result.errors) error(line)
  return result.status
}
