/**
 * effect-lean CLI — v0 feasibility commands (PRD §40 shape, subset):
 *   extract <fixture.ts> [--out <dir>]   TS -> ELIR JSON (stdout when no --out)
 *   emit    <file.elir.json> [--out f]   ELIR -> Lean 4 (stdout when no --out)
 *   check   <fixture.ts>                 extract + emit + lean check + report
 *
 * Exit codes (artifact 03 classes, v0 subset): 0 pass, 1 extraction/diagnostic
 * failure, 2 proof-gate failure, 4 environment error.
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { emitModule, moduleNamespace } from "./emitLean.ts"
import { ExtractError, type ElirModule } from "./elir.ts"
import { extractModule, extractSpans } from "./extract.ts"
import { buildReport, validateReport } from "./report.ts"

const LEAN = path.join(process.env.HOME ?? "", ".elan", "bin", "lean")

interface Args {
  readonly positional: string[]
  readonly named: Record<string, string | undefined>
  readonly preludes: string[]
}

function readArgs(argv: string[]): Args {
  const positional: string[] = []
  const named: Record<string, string> = {}
  const preludes: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--out") {
      named.out = argv[i + 1] ?? ""
      i++
    } else if (a === "--proof") {
      named.proof = argv[i + 1] ?? ""
      i++
    } else if (a === "--prelude") {
      preludes.push(argv[i + 1] ?? "")
      i++
    } else {
      positional.push(a)
    }
  }
  return { positional, named, preludes }
}

function writeOrPrint(out: string | undefined, content: string): void {
  if (out === undefined) {
    process.stdout.write(content)
    return
  }
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, content)
  console.error(`wrote ${out}`)
}

function extractOf(fixture: string): { module: ElirModule; ns: string } {
  const base = path.basename(fixture)
  try {
    return { module: extractModule(fixture), ns: moduleNamespace(base) }
  } catch (e) {
    if (e instanceof ExtractError) {
      console.error(`extract: ${e.message}`)
      process.exit(1)
    }
    throw e
  }
}

const AXIOM_LINE = /'([^']+)' depends on axioms: \[([^\]]*)\]/g

function axiomsFor(leanOut: string, theorem: string): string[] {
  for (const m of leanOut.matchAll(AXIOM_LINE)) {
    if (m[1] === theorem) return m[2] === "" ? [] : m[2].split(", ").map((s) => s.trim())
  }
  return []
}

function usage(): string {
  return [
    "usage: effect-lean <command> <args>",
    "",
    "commands:",
    "  extract <fixture.ts> [--out <path>]        TS (TS 7 Go parser) -> ELIR (elir/0)",
    "  emit <elir.json> [--out <path>]            ELIR -> core-Lean module",
    "  map <fixture.ts> [--out <path>]            source-span map (el-map/0, DP-M06)",
    "  check <fixture.ts> --proof <proof.lean> [--prelude <lean>] [--out <path>]",
    "                                             prove + audit (el-check/0, DoD 6-9)",
    "  report <fixture.ts> --proof <proof.lean> [--out <dir>] [--validate]",
    "                                             verification report (el-report/0, P4, DoD 15)",
    "",
    "examples:",
    "  effect-lean extract fixtures/apps/payment-service.ts",
    "  effect-lean check fixtures/apps/ledger-service.ts --proof proof/Proof/TransferSafety.lean",
    "  effect-lean report fixtures/apps/payment-service.ts --proof proof/Proof/PaymentIdempotency.lean --validate",
  ].join("\n")
}

function fail(message: string, code: number): never {
  console.error(message)
  process.exit(code)
}

interface InvariantRow {
  readonly name: string
  readonly status: "PROVEN" | "UNPROVEN"
  readonly axioms: string[]
  /** Source span of the theorem statement in the proof file (DP-M06). */
  readonly proofSpan: string
}

interface CheckReport {
  readonly reportVersion: "el-check/0"
  readonly fixture: string
  readonly generatedNamespace: string
  readonly irVersion: string
  /** The proof file the invariants were checked against (DP-M06 traceability). */
  readonly proofPath: string
  readonly invariants: ReadonlyArray<InvariantRow>
  /** Spec non-vacuity rows (CCR-EL-045): every contract predicate declared in
   * the proof file with its witness theorem, if any. */
  readonly contracts: ReadonlyArray<{ name: string; witness: string | null; witnessed: boolean }>
  readonly status: "PROVEN" | "UNPROVEN"
  readonly gate: "pass" | "block"
  readonly diagnostics: string[]
}

const [cmd, ...rest] = process.argv.slice(2)
const { positional, named, preludes } = readArgs(rest)

if (cmd === "extract") {
  const fixture = positional[0]
  if (fixture === undefined) fail(usage(), 4)
  const { module } = extractOf(fixture)
  writeOrPrint(named.out, JSON.stringify(module, null, 2) + "\n")
} else if (cmd === "emit") {
  const elirFile = positional[0]
  if (elirFile === undefined) fail(usage(), 4)
  const m = JSON.parse(fs.readFileSync(elirFile, "utf8")) as ElirModule
  writeOrPrint(named.out, emitModule(m))
} else if (cmd === "map") {
  const fixture = positional[0]
  if (fixture === undefined) fail(usage(), 4)
  writeOrPrint(named.out, JSON.stringify(extractSpans(fixture), null, 2) + String.fromCharCode(10))
} else if (cmd === "report") {
  const fixture = positional[0]
  const proofFile = named.proof
  if (fixture === undefined || proofFile === undefined) fail(usage(), 4)
  const report = buildReport(fixture, proofFile)
  const ok = validateReport(report, fixture)
  writeOrPrint(named.out, JSON.stringify(report, null, 2) + "\n")
  if (!ok) process.exit(2)
} else if (cmd === "check") {
  const fixture = positional[0]
  if (fixture === undefined) fail(usage(), 4)
  const { module, ns } = extractOf(fixture)
  const generated = emitModule(module)
  const proofFile = named.proof ?? "proof/Proof/PaymentIdempotency.lean"
  if (!fs.existsSync(proofFile)) fail(`proof file missing: ${proofFile}`, 4)
  const proof = fs.readFileSync(proofFile, "utf8")
  const theoremNames = [...proof.matchAll(/^\s*theorem (\w+)/gm)].map((m) => m[1])
  const axiomProbe = theoremNames.map((n) => `#print axioms ${n}`).join("\n")
  const tmpDir = fs.mkdtempSync("el-check-")
  const tmp = path.join(tmpDir, "Check.lean")
  const preludeSrc = preludes.map((f) => fs.readFileSync(f, "utf8")).join("\n")
  fs.writeFileSync(tmp, `${generated}\n${preludeSrc}\n${proof}\n${axiomProbe}\n`)
  let leanOut = ""
  let exit = 0
  try {
    leanOut = execFileSync(LEAN, [tmp], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
  } catch (e) {
    exit = 2
    const err = e as { stdout?: string; stderr?: string }
    leanOut = `${err.stdout ?? ""}${err.stderr ?? ""}`
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
  const proven = exit === 0
  const proofLines = proof.split("\n")
  const invariants: InvariantRow[] = theoremNames.map((name) => {
    const axioms = proven ? axiomsFor(leanOut, name) : []
    const line = proofLines.findIndex((l) => new RegExp(`\\s*theorem ${name}\\b`).test(l)) + 1
    return {
      name,
      status: proven && !axioms.includes("sorryAx") ? ("PROVEN" as const) : ("UNPROVEN" as const),
      axioms,
      proofSpan: `${proofFile}:${line}`,
    }
  })
  const sorryFree = invariants.every((i) => !i.axioms.includes("sorryAx"))
  // CCR-EL-045 — spec non-vacuity: a contract predicate declared in the proof
  // file must carry a PROVEN witness theorem (a concrete instantiation), or
  // every theorem consuming the contract proves anything (Leino: an
  // unsatisfiable spec proves anything). Witness naming: ends with `_spec`
  // and mentions the contract's service stem.
  const contracts = [...proof.matchAll(/^\s*def ([A-Za-z_]\w*)\.Spec\b/gm)].map((m) => m[1])
  const contractRows = contracts.map((svc) => {
    const witness =
      theoremNames.find((n) => n.toLowerCase().endsWith("_spec") && n.toLowerCase().includes(svc.toLowerCase())) ?? null
    const witnessed = witness !== undefined && invariants.some((i) => i.name === witness && i.status === "PROVEN")
    return { name: `${svc}.Spec`, witness, witnessed }
  })
  const specsWitnessed = contractRows.every((c) => c.witnessed)
  const specGateDiagnostics = contractRows
    .filter((c) => !c.witnessed)
    .map((c) => `spec-gate: ${c.name} has no proven witness (*${c.name.split(".")[0].toLowerCase()}*_spec) — an unsatisfiable contract proves anything (CCR-EL-045)`)
  const report: CheckReport = {
    reportVersion: "el-check/0",
    fixture,
    generatedNamespace: `EL.${ns}`,
    irVersion: module.irVersion,
    proofPath: proofFile,
    invariants,
    contracts: contractRows,
    status: proven && sorryFree && specsWitnessed ? "PROVEN" : "UNPROVEN",
    gate: proven && sorryFree && specsWitnessed ? "pass" : "block",
    diagnostics:
      proven && sorryFree ? specGateDiagnostics : [...leanOut.split("\n").slice(0, 20), ...specGateDiagnostics],
  }
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  if (!proven || !sorryFree || !specsWitnessed) {
    // DP-M15: remap concatenated-file diagnostics back to their source
    // (generated model / prelude / proof file) with the offending line + hint.
    const genLines = generated.split("\n").length
    const preLines = preludeSrc.split("\n").length
    const proofLines = proof.split("\n")
    const remapped = leanOut.split("\n").map((l) => {
      const m = /^(?:el-check-[^/]+\/)?Check\.lean:(\d+):(\d+): error(?:\([^)]*\))?: (.*)$/.exec(l)
      if (m === null) return l
      const errLine = Number(m[1])
      let where: string
      let hint = ""
      if (errLine <= genLines) {
        where = "generated model"
      } else if (errLine <= genLines + preLines) {
        where = "prelude"
      } else {
        const proofLine = errLine - genLines - preLines
        where = `${proofFile}:${proofLine}`
        const src = proofLines[proofLine - 1]?.trim() ?? ""
        if (src !== "") hint = ` | at: ${src}`
      }
      if (/unknown identifier/i.test(l)) hint += " | hint: a definition may have been renamed — check the source (effect-lean map)"
      if (/unsolved goals/.test(l)) hint += " | hint: the proof does not close — if the goal is false, fix the statement, not the tactic"
      if (/depends on axioms: \[sorryAx\]/.test(l)) hint += " | hint: unsolved goals become sorry — the gate rejects them"
      return `${m[1]}:${m[2]}: error: ${m[3]}  [${where}${hint}]`
    })
    console.error(remapped.join("\n"))
    if (proven && !sorryFree) console.error("gate: sorryAx detected — unsolved proof goals are not proofs")
    for (const d of specGateDiagnostics) console.error(d)
    process.exit(2)
  }
} else {
  fail(usage(), 4)
}
