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
  return "usage: effect-lean <extract|emit|check> <file> [--out <path>]"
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
  const report: CheckReport = {
    reportVersion: "el-check/0",
    fixture,
    generatedNamespace: `EL.${ns}`,
    irVersion: module.irVersion,
    proofPath: proofFile,
    invariants,
    status: proven && sorryFree ? "PROVEN" : "UNPROVEN",
    gate: proven && sorryFree ? "pass" : "block",
    diagnostics: proven && sorryFree ? [] : leanOut.split("\n").slice(0, 20),
  }
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  if (!proven || !sorryFree) {
    console.error(leanOut)
    if (proven && !sorryFree) console.error("gate: sorryAx detected — unsolved proof goals are not proofs")
    process.exit(2)
  }
} else {
  fail(usage(), 4)
}
