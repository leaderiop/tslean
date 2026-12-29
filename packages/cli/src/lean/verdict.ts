import { cleanAudits } from "./audit.ts"
import type { LeanAudit } from "./audit.ts"
import { askedLean, parseIntrospection, reachedLean } from "./introspect.ts"
import type { Introspection, IntrospectionRequest } from "./introspect.ts"
import { JUDGE } from "./judge-library.ts"
import { parseAudits } from "./kernel-audit.ts"
import type { LeanToolchain } from "./toolchain.ts"

/** The audit of the libraries of one `verify` and the introspection, in one Lean program (T-P6-424): one environment, and one
 * replay of each declaration outside the toolchain. Alone, the audit of each library and the introspection load the same
 * modules again, and give the kernel nearly the same declarations again.
 *
 * One process can do both because the libraries take no part in it (`inspect.ts`): the audit is over before the introspection
 * begins, both read the constants of the one environment, and the report counts only when it is whole.
 *
 * The program ends at a finding of the audit, and nothing is used of a run that found something or did not complete. */

const lit = (s: string): string => JSON.stringify(s)

/** The libraries that a `verify` audits: the generated one, then the proof library. */
export const auditedLibraries = (request: Pick<IntrospectionRequest, "root" | "proofs">): readonly string[] => [request.root, ...(request.proofs === null ? [] : [request.proofs])]

export function verdictProgram(request: Omit<IntrospectionRequest, "imports">): string {
  return `#eval TslInspect.reporting fun report => do
  let libs := #[${auditedLibraries(request).map((l) => `${lit(l)}.toName`).join(", ")}]
  let env ← TslInspect.libraries libs
  ${askedLean(request.proofs, request.corpusNames, request.root, request.refused)}
  if let some accepted ← TslKernelAudit.audit env libs true report then
    TslVerifyIntrospect.run env (some accepted) report
${request.followed === undefined || request.followed.length === 0 ? "" : `${reachedLean(request.followed, "    ")}\n`}`
}

export interface Verdict {
  /** What `auditLibrary` says of each library, in the order of {@link auditedLibraries}: no finding. */
  readonly audits: readonly LeanAudit[]
  readonly introspection: Introspection
}

/** Audit the BUILT libraries of `workspace` and read their theorems in one run. `null` unless every library is clean and the report
 * is whole: then `auditLibrary` and `introspect` have to be asked one by one, and they say which library is to blame, and for what.
 * Throws `LeanToolchainError` when Lean did not run to its end. */
export function auditAndIntrospect(tc: LeanToolchain, workspace: string, request: Omit<IntrospectionRequest, "imports">): Verdict | null {
  const run = tc.inspect(workspace, { name: "verdict", file: "Verdict.lean", text: verdictProgram(request), library: JUDGE })
  if (run.exit !== 0 || run.report === null) return null
  const ofAudit = (line: string): boolean => /^TSL_AUDIT(?:_SUMMARY)? /.test(line)
  const { findings, summaries } = parseAudits(run.report.filter(ofAudit))
  if (findings.length > 0) return null
  const introspection = parseIntrospection(run.report.filter((line) => !ofAudit(line)))
  if (!introspection.kernel.ok) return null
  const audits = cleanAudits(workspace, auditedLibraries(request), summaries, run.loaded === true)
  return audits === null ? null : { audits, introspection }
}
