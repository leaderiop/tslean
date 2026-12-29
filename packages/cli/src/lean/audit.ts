import { statSync } from "node:fs"
import { join, resolve } from "node:path"
import { JUDGE } from "./judge-library.ts"
import { kernelAuditProgram, parseKernelAudit } from "./kernel-audit.ts"
import type { AuditFinding, AuditSummary } from "./kernel-audit.ts"
import { auditPackages, readLakefile } from "./lakefile.ts"
import type { WorkspaceFinding } from "./lakefile.ts"
import { moduleSources, scanSources, sourceFiles } from "./source-scan.ts"
import type { SourceFinding } from "./source-scan.ts"
import type { LeanDiagnostic, LeanRun, LeanToolchain } from "./toolchain.ts"

/** The Lean audit as data (T-PIPE-02, D-07). `auditLibrary` is the whole of
 * the merge gate `scripts/check-lean-axioms.mjs` (a shell that prints these
 * findings) and of `ts-lean verify` step 4: the kernel audit (what the KERNEL
 * accepts: `kernel-audit.ts`), the lakefile check (`lakefile.ts`) and the
 * lexer-faithful source scan (`source-scan.ts`).
 *
 * `findings` is in the order the script has always printed them:
 *
 *   1. a missing library or no sources: one `incomplete` finding, nothing else;
 *   2. the workspace findings (`auditPackages`, in recursion order);
 *   3. kernel audit complete: its findings in audit order, the
 *      `module-source-missing` findings, then the source-scan findings over the
 *      sorted union of the library's files and its modules' sources;
 *   4. kernel audit incomplete: the source-scan findings over the library's
 *      own files, then one `incomplete` finding. */

export type LeanAuditFinding =
  /** `file`: the source of `module`, when the finding has a line. */
  | (AuditFinding & { readonly file?: string })
  | SourceFinding
  | WorkspaceFinding
  | { readonly kind: "incomplete"; readonly detail: string }

export interface LeanAudit {
  readonly library: string
  /** No finding, and the kernel audit reported its summary. */
  readonly clean: boolean
  readonly findings: readonly LeanAuditFinding[]
  readonly summary: AuditSummary | null
  /** The number of source files the scan read. */
  readonly sourceFiles: number
  /** Our own program was loaded as the repository compiled it; without this its text was read. */
  readonly loaded?: true
}

const named = (finding: AuditFinding): string => `${finding.decl}${finding.module === null ? "" : ` (module ${finding.module})`}`

/** The text of a finding, byte for byte what `check-lean-axioms` prints after
 * `check-lean-axioms: `. */
export function formatAuditFinding(finding: LeanAuditFinding): string {
  switch (finding.kind) {
    case "uses-axiom":
      return `${finding.decl} depends on disallowed axiom ${finding.detail}`
    case "replay":
      return `kernel replay rejected ${named(finding)}: ${finding.detail}`
    case "axiom":
    case "unsafe":
    case "redeclare":
    case "reserved":
    case "unreadable-name":
    case "lookalike-name":
    case "lookalike-refused":
      return `${named(finding)}: ${finding.detail}`
    case "toolchain-name":
      return `${finding.file === undefined ? "" : `${finding.file}:${finding.line}: `}${named(finding)}: ${finding.detail}`
    case "shadow":
    case "extension":
      return `module ${finding.module}: ${finding.detail}`
    case "source-token":
    case "source-attribute":
    case "source-option":
    case "unscannable":
      return `${finding.file}:${finding.line}: ${finding.detail}`
    case "lakefile-key":
    case "lakefile-lean":
    case "lakefile-missing":
    case "unlocatable-dependency":
      return `${finding.file}: ${finding.detail}`
    case "module-source-missing":
    case "incomplete":
      return finding.detail
  }
}

const renderDiagnostic = (d: LeanDiagnostic): string => `${d.file}:${d.line}:${d.column}: ${d.severity}: ${d.message}`

/** The last ten lines of a run's output, for an audit that did not complete. */
const outputTail = (run: LeanRun): string => [...run.diagnostics.map(renderDiagnostic), ...run.lines].join("\n").trim().split("\n").slice(-10).join("\n")

const incomplete = (detail: string): LeanAuditFinding => ({ kind: "incomplete", detail })

/** The sources of `library`, relative to `workspace`: a library of the package there, or of the first that it requires; `null` when none has it. */
function filesOf(workspace: string, library: string): readonly string[] | null {
  for (const each of auditPackages(workspace).packages) {
    const dir = resolve(workspace, each)
    const config = each !== "." && statSync(join(dir, "lakefile.toml"), { throwIfNoEntry: false }) === undefined ? undefined : readLakefile(dir).libraries.find((l) => l.name === library)
    if (config !== undefined) return sourceFiles(config, dir).map((file) => (each === "." ? file : join(each, file)))
  }
  return null
}

/** Audit `library` of the Lake package at `workspace`, which must be built.
 * Never throws for a Lean-side failure (that is a finding); throws
 * `LeanToolchainError` only when lake cannot run. Paths in findings are
 * relative to `workspace`. */
export function auditLibrary(tc: LeanToolchain, workspace: string, library: string): LeanAudit {
  const result = (findings: readonly LeanAuditFinding[], summary: AuditSummary | null, files: number): LeanAudit => ({
    library,
    clean: findings.length === 0 && summary !== null,
    findings,
    summary,
    sourceFiles: files,
  })
  let libraryFiles: string[]
  try {
    const found = filesOf(workspace, library)
    if (found === null) throw new Error(`library ${library} is not declared in lakefile.toml`)
    libraryFiles = [...found]
    if (libraryFiles.length === 0) throw new Error(`no Lean sources found for ${library}`)
  } catch (error) {
    return result([incomplete(error instanceof Error ? error.message : String(error))], null, 0)
  }

  const packages = auditPackages(workspace)
  const findings: LeanAuditFinding[] = [...packages.findings]
  const run = tc.inspect(workspace, { name: "audit", file: "KernelAudit.lean", text: kernelAuditProgram(library), library: JUDGE })
  let summary: AuditSummary | null = null
  let kernelFindings: readonly AuditFinding[] = []
  let failure: string | null = null
  try {
    const parsed = parseKernelAudit(run.report ?? [])
    summary = parsed.summary
    kernelFindings = parsed.findings
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error)
  }
  if (failure === null && (run.exit !== 0 || summary === null)) failure = `the kernel audit of ${library} did not complete (exit ${run.exit}):\n${outputTail(run)}`
  if (failure !== null || summary === null) {
    // No module list without the audit: the library's own files are still scanned.
    for (const item of scanSources(libraryFiles, workspace)) findings.push(item)
    findings.push(incomplete(failure ?? `the kernel audit of ${library} did not complete`))
    return result(findings, null, libraryFiles.length)
  }
  for (const item of kernelFindings) {
    const file = item.line === undefined || item.module === null ? undefined : moduleSources([item.module], packages.packages, workspace).files[0]
    findings.push(file === undefined ? item : { ...item, file })
  }
  const scanned = scanLibrary(workspace, libraryFiles, summary, packages.packages)
  for (const item of scanned.findings) findings.push(item)
  return { ...result(findings, summary, scanned.files), ...(run.loaded === true ? { loaded: true as const } : {}) }
}

/** The scan of the library's own files and of every module outside the toolchain it
 * imports (the environment says which; the scan reads their sources). */
function scanLibrary(workspace: string, libraryFiles: readonly string[], summary: AuditSummary, packages: readonly string[]): { readonly findings: readonly LeanAuditFinding[]; readonly files: number } {
  const modules = moduleSources(summary.moduleNames, packages, workspace)
  const files = [...new Set([...libraryFiles, ...modules.files])].sort()
  return { findings: [...modules.findings, ...scanSources(files, workspace)], files: files.length }
}

/** What {@link auditLibrary} says of each of `libraries` when it finds nothing, from the summaries of one kernel audit of them all
 * (`verdict.ts`), whose program was `loaded` or read as text; `null` when there is a finding in what the Lean program does not read, the lakefiles and the sources. */
export function cleanAudits(workspace: string, libraries: readonly string[], summaries: readonly AuditSummary[], loaded: boolean): readonly LeanAudit[] | null {
  const packages = auditPackages(workspace)
  if (packages.findings.length > 0 || summaries.length !== libraries.length) return null
  const audits: LeanAudit[] = []
  for (const [i, library] of libraries.entries()) {
    const own = filesOf(workspace, library) ?? []
    if (own.length === 0) return null
    const scanned = scanLibrary(workspace, own, summaries[i]!, packages.packages)
    if (scanned.findings.length > 0) return null
    audits.push({ library, clean: true, findings: [], summary: summaries[i]!, sourceFiles: scanned.files, ...(loaded ? { loaded: true as const } : {}) })
  }
  return audits
}

/** `audits`, one of each library alone, with the findings of the introspection, which has all of them in one
 * environment, that none of them has: each at the
 * first library that imports the module, else at the last. What looks like a refused name only the introspection says. */
export function withFindings(audits: readonly LeanAudit[], together: readonly AuditFinding[]): readonly LeanAudit[] {
  const known = new Set(audits.flatMap((a) => a.findings.flatMap((f) => (f.kind === "lookalike-name" ? [f.decl] : []))))
  const added = new Map<number, AuditFinding[]>()
  for (const f of together) {
    if (f.kind === "lookalike-name" && known.has(f.decl)) continue
    const at = audits.findIndex((a) => f.module !== null && a.summary?.moduleNames.includes(f.module))
    const place = at < 0 ? audits.length - 1 : at
    added.set(place, [...(added.get(place) ?? []), f])
  }
  return audits.map((a, i) => (added.has(i) ? { ...a, clean: false, findings: [...a.findings, ...added.get(i)!] } : a))
}
