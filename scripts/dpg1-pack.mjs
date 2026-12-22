/**
 * DP-G1 evidence-pack assembler (artifact 01 DP-F12, §91 criteria 1–14).
 *
 * Regenerates the machine evidence under .reports/dpg1/ from the live
 * repository state — ALCOA+ contemporaneous: every run is fresh, timestamped,
 * and captured verbatim (no hand-copied numbers). Deterministic: the bundle
 * is a pure function of the repo + toolchain state.
 *
 * Usage: node scripts/dpg1-pack.mjs
 */
import { execSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"

const OUT = ".reports/dpg1"
fs.mkdirSync(OUT, { recursive: true })

const stamp = () => new Date().toISOString()
const sha256 = (p) => createHash("sha256").update(fs.readFileSync(p)).digest("hex")

const LEGS = [
  ["payment", "fixtures/apps/payment-service.ts", "proof/Proof/PaymentIdempotency.lean", []],
  ["ledger-transfer", "fixtures/apps/ledger-service.ts", "proof/Proof/TransferSafety.lean", []],
  ["authorization", "fixtures/apps/authorization-service.ts", "proof/Proof/AuthorizationSafety.lean", []],
  ["ledger-accounting", "fixtures/apps/ledger-service.ts", "proof/Proof/LedgerAccounting.lean", ["lean/EffectLean/Core.lean"]],
]

const summary = { generatedAt: stamp(), legs: {}, determinism: {}, goldens: {} }
const PRELUDES = { "ledger-accounting": ["lean/EffectLean/Core.lean"] }

// §91.4–6, §91.6 — proof legs: full el-check/0 reports, verbatim
for (const [name, fixture, proof] of LEGS) {
  const preludeArgs = (PRELUDES[name] ?? []).flatMap((f) => ["--prelude", f])
  const run = spawnSync(
    "node",
    ["--experimental-strip-types", "src/cli.ts", "check", fixture, "--proof", proof, ...preludeArgs],
    { encoding: "utf8" },
  )
  const report = JSON.parse(run.stdout)
  const file = path.join(OUT, `el-check-${name}.json`)
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + "\n")
  summary.legs[name] = {
    gate: report.gate,
    theorems: report.invariants.length,
    allProven: report.invariants.every((i) => i.status === "PROVEN"),
    sorryFree: report.invariants.every((i) => !i.axioms.includes("sorryAx")),
    report: path.relative(".", file),
  }
}

// §91.3, §91.11 — determinism: re-extract and re-emit, byte-compare against goldens
const FIXTURES = ["payment-service", "ledger-service", "authorization-service"]
for (const f of FIXTURES) {
  const ext = spawnSync(
    "node",
    ["--experimental-strip-types", "src/cli.ts", "extract", `fixtures/apps/${f}.ts`],
    { encoding: "utf8" },
  )
  const em = spawnSync(
    "node",
    ["--experimental-strip-types", "src/cli.ts", "emit", `fixtures/golden/${f}.elir.json`],
    { encoding: "utf8" },
  )
  const elirSame = ext.stdout === fs.readFileSync(`fixtures/golden/${f}.elir.json`, "utf8")
  const leanSame = em.stdout === fs.readFileSync(`fixtures/golden/${f}.lean`, "utf8")
  summary.determinism[f] = { elirByteIdentical: elirSame, leanByteIdentical: leanSame }
  for (const g of [`${f}.elir.json`, `${f}.lean`]) {
    summary.goldens[`fixtures/golden/${g}`] = sha256(`fixtures/golden/${g}`)
  }
}

// §91.1 — parser + toolchain pinning evidence
const leanVersion = () => {
  try {
    return processToolchain(resolveLake()).version(process.cwd())
  } catch {
    return "UNAVAILABLE"
  }
}
const tool = (cmd) => {
  try {
    return execSync(cmd, { encoding: "utf8" }).trim()
  } catch {
    return "UNAVAILABLE"
  }
}
const effectVersion = JSON.parse(
  execSync("node -e \"console.log(JSON.stringify(require('./node_modules/effect/package.json').version))\"", {
    encoding: "utf8",
  }),
)
summary.toolchain = {
  node: process.version,
  typescript: tool("npx --no-install tsc --version"),
  lean: leanVersion(),
  go: tool("go version"),
  effect: effectVersion,
  leanToolchainPin: fs.existsSync("lean-toolchain") ? fs.readFileSync("lean-toolchain", "utf8").trim() : "(elan default)",
}

fs.writeFileSync(path.join(OUT, "pack-summary.json"), JSON.stringify(summary, null, 2) + "\n")

// Maintenance dashboard refresh (DP-M13, KPI-res-03)
try {
  execSync("node spec/scripts/maintenance-dashboard.mjs", { stdio: "inherit" })
} catch (e) {
  console.error("maintenance dashboard failed:", e.message)
}

// Contemporaneous trial record (DP-F08 / §91.10) — captured live, moved into the bundle
if (fs.existsSync(".reports/dpg1-refactor-trial.log")) {
  fs.copyFileSync(".reports/dpg1-refactor-trial.log", path.join(OUT, "refactor-trial.txt"))
  fs.rmSync(".reports/dpg1-refactor-trial.log")
}

// Contemporaneous BDD + full-gate captures (verbatim tool output)
for (const [name, cmd, args] of [
  ["bdd-run.txt", "npx", ["vitest", "run", "--reporter=basic"]],
]) {
  const run = spawnSync(cmd, args, { encoding: "utf8", shell: true })
  fs.writeFileSync(path.join(OUT, name), `# ${name} — ${stamp()}
$ ${cmd} ${args.join(" ")}

${run.stdout}${run.stderr}`)
}
const gate = spawnSync("pnpm", ["check"], { encoding: "utf8", shell: true })
fs.writeFileSync(
  path.join(OUT, "gate-run.txt"),
  `# gate-run.txt — pnpm check — ${stamp()}
exit: ${gate.status}

${gate.stdout}${gate.stderr}`,
)
summary.gateExit = gate.status

console.log(JSON.stringify(summary, null, 2))
