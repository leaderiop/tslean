/**
 * `pnpm check`'s own orchestrator — replaces a single giant `&&`-chained
 * package.json string with a real script, so adding a CCR round's fixture
 * no longer means hand-splicing a shell one-liner.
 *
 * Two zones:
 *
 * - EARLY_STEPS: the fixed early sequence (svc-0 goldens, the
 *   payment/ledger/authorization batch, `lake build`, the five
 *   `--prelude`-needing checks, and the static/report gates interleaved
 *   among them) — this has real ordering constraints (a `--prelude` check
 *   needs `lake build EffectLean` to have already run; `payment-port.ts`/
 *   `service-port.ts` also need a `contract` step) and has not grown in
 *   the same append-only way the tail has, so it stays an explicit,
 *   hand-maintained list.
 * - TAIL: every OTHER `fixtures/apps/*.ts` file, auto-discovered by
 *   globbing and paired with `proof/Proof/<PascalCase>.lean` by naming
 *   convention — the actual growth path every CCR round in this project's
 *   history has followed. A fixture that already fits the convention
 *   needs ZERO changes here: drop the two files in and `pnpm check` picks
 *   them up. TAIL_EXCEPTIONS/SKIP exist only for the handful that don't.
 *
 * A fixture found in TAIL with no matching proof and no exceptions-table
 * entry is a HARD failure (never silently skipped) — "refuse, never
 * guess," the same posture the extractor itself takes on ambiguous input.
 *
 * Usage: node scripts/run-check.mjs
 */
import { spawnSync } from "node:child_process"
import { existsSync, readdirSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const HOME = process.env.HOME ?? ""
const LAKE = path.join(HOME, ".elan/bin/lake")

// ---------------------------------------------------------------------------
// STATIC_PRE — the fast, fail-fast doc/spec-consistency gates (DoD 1-4, 10)
// ---------------------------------------------------------------------------

const STATIC_PRE = [
  "spec/scripts/check-subset-rules.mjs",
  "spec/scripts/check-registries.mjs",
  "spec/scripts/check-links.mjs",
  "spec/scripts/check-doc-examples.mjs",
  "spec/scripts/check-ccr.mjs",
]

// ---------------------------------------------------------------------------
// EARLY_STEPS — fixed, ordered, hand-maintained (see doc comment above)
// ---------------------------------------------------------------------------

const check = (fixture, proof, prelude) => ({ kind: "check", fixture, proof, prelude })
const contract = (fixture) => ({ kind: "contract", fixture })
const script = (file, strip = false, extraArgs = []) => ({ kind: "script", file, strip, extraArgs })

const EARLY_STEPS = [
  check("permission-key.ts", "PermissionKey.lean"),
  check("policy-field-options.ts", "PolicyFieldOptions.lean"),
  check("policy-history-options.ts", "PolicyHistoryOptions.lean"),
  check("security-label.ts", "SecurityLabel.lean"),
  check("field-path-shape.ts", "FieldPathShape.lean"),
  contract("payment-port.ts"),
  contract("service-port.ts"),
  check("payment-port.ts", "PaymentPort.lean"),
  check("service-port.ts", "ServicePort.lean"),
  check("class-service-port.ts", "ClassServicePort.lean"),
  check("payment-service.ts", "PaymentIdempotency.lean"),
  check("ledger-service.ts", "TransferSafety.lean"),
  check("authorization-service.ts", "AuthorizationSafety.lean"),
  { kind: "lake-build" },
  check("ledger-service.ts", "LedgerAccounting.lean", "lean/EffectLean/Core.lean"),
  script("spec/scripts/check-source-maps.mjs"),
  script("spec/scripts/check-ir-doc.mjs"),
  script("spec/scripts/extraction-dashboard.ts", true),
  check("label-lattice.ts", "LabelLattice.lean", "lean/EffectLean/Core.lean"),
  check("decisions-fail-closed.ts", "DecisionsFailClosed.lean", "lean/EffectLean/Core.lean"),
  check("combining-algorithms.ts", "CombiningAlgorithms.lean", "lean/EffectLean/Core.lean"),
  check("evaluator-kernels.ts", "EvaluatorKernels.lean", "lean/EffectLean/Core.lean"),
  check("predicate-agreement.ts", "PredicateAgreement.lean", "lean/EffectLean/Core.lean"),
  script("spec/scripts/check-contracts.mjs"),
  script("spec/scripts/verification-report.ts", true, ["--validate"]),
]

// Fixtures EARLY_STEPS already covers — excluded from TAIL auto-discovery.
const EARLY_FIXTURES = new Set(
  EARLY_STEPS.filter((s) => s.kind === "check" || s.kind === "contract").map((s) => s.fixture),
)

// fixtures/apps/*.ts with no proof pairing at all yet — a pre-existing gap,
// not something this refactor is scoped to close. Flagged explicitly
// (never silently invisible) so it stays a visible, intentional decision.
const SKIP = new Map([
  ["identity-schema.ts", "no proof/Proof pairing wired yet (pre-existing gap, not in the prior check script either)"],
  ["permission-support.ts", "no proof/Proof pairing wired yet (pre-existing gap, not in the prior check script either)"],
])

// The one TAIL fixture whose proof basename doesn't match its own PascalCase.
const TAIL_EXCEPTIONS = new Map([["policy-trees.ts", "ChainSafety.lean"]])

// ---------------------------------------------------------------------------
// TAIL — auto-discovered
// ---------------------------------------------------------------------------

const pascalCase = (kebab) =>
  kebab
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("")

function discoverTail() {
  const files = readdirSync("fixtures/apps")
    .filter((f) => f.endsWith(".ts"))
    .sort()
  const steps = []
  for (const file of files) {
    if (EARLY_FIXTURES.has(file) || SKIP.has(file)) continue
    const base = file.replace(/\.ts$/, "")
    const proofName = TAIL_EXCEPTIONS.get(file) ?? `${pascalCase(base)}.lean`
    const proofPath = path.join("proof/Proof", proofName)
    if (!existsSync(proofPath)) {
      console.error(
        `run-check: fixtures/apps/${file} has no ${proofPath} and no TAIL_EXCEPTIONS/SKIP entry in scripts/run-check.mjs.\n` +
          `  Either add proof/Proof/${pascalCase(base)}.lean, or add an explicit entry (TAIL_EXCEPTIONS for a different proof name/prelude, SKIP with a reason if this fixture intentionally has none yet).`,
      )
      process.exit(4)
    }
    steps.push(check(file, proofName))
  }
  return steps
}

// ---------------------------------------------------------------------------
// CHECK_STEPS — append-only extension modules
// ---------------------------------------------------------------------------

const CHECK_STEPS_DIR = path.join("scripts", "check-steps")
const CHECK_STEP_NAME = /^(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.mjs$/
const CHECK_STEP_BANDS = [
  [10, 19],
  [40, 49],
  [50, 59],
  [60, 69],
  [70, 79],
  [80, 89],
  [90, 99],
]

async function discoverCheckSteps() {
  const moduleNames = readdirSync(CHECK_STEPS_DIR)
    .filter((name) => name.endsWith(".mjs"))
    .sort()

  const steps = []
  for (const file of moduleNames) {
    const match = CHECK_STEP_NAME.exec(file)
    if (match === null) {
      throw new Error(`check-steps: invalid module name ${file}; expected NN-<slug>.mjs`)
    }
    const number = Number(match[1])
    if (!CHECK_STEP_BANDS.some(([first, last]) => number >= first && number <= last)) {
      throw new Error(`check-steps: ${file} is outside the documented numeric bands`)
    }

    const modulePath = path.resolve(CHECK_STEPS_DIR, file)
    const step = await import(pathToFileURL(modulePath).href)
    if (typeof step.title !== "string" || step.title.length === 0 || typeof step.run !== "function") {
      throw new Error(`check-steps: ${file} must export a non-empty title and a run() function`)
    }

    steps.push({ file, number, title: step.title, run: step.run })
  }
  return steps
}

async function runCheckStep(step) {
  console.log(`> check-step ${step.file}: ${step.title}`)
  const status = await step.run()
  if (typeof status === "number" && status !== 0) process.exit(status)
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function run(cmd, args) {
  console.log(`> ${cmd} ${args.join(" ")}`)
  const res = spawnSync(cmd, args, { stdio: "inherit" })
  if (res.error) {
    console.error(`run-check: failed to spawn "${cmd}": ${res.error.message}`)
    process.exit(4)
  }
  if (res.status !== 0) {
    process.exit(res.status ?? 1)
  }
}

function runStep(step) {
  switch (step.kind) {
    case "check": {
      const args = ["--experimental-strip-types", "src/cli.ts", "check", `fixtures/apps/${step.fixture}`, "--proof", `proof/Proof/${step.proof}`]
      if (step.prelude !== undefined) args.push("--prelude", step.prelude)
      run("node", args)
      return
    }
    case "contract":
      run("node", ["--experimental-strip-types", "src/cli.ts", "contract", `fixtures/apps/${step.fixture}`])
      return
    case "lake-build":
      run(LAKE, ["build", "EffectLean"])
      return
    case "script":
      run("node", [...(step.strip ? ["--experimental-strip-types"] : []), step.file, ...(step.extraArgs ?? [])])
      return
  }
}

const checkSteps = await discoverCheckSteps()
console.log(`check-steps: ${checkSteps.length} modules`)

for (const step of checkSteps.filter((step) => step.number >= 10 && step.number <= 19)) await runCheckStep(step)
for (const file of STATIC_PRE) run("node", [file])
for (const step of EARLY_STEPS) runStep(step)
for (const step of discoverTail()) runStep(step)
run("pnpm", ["vitest", "run"])
for (const step of checkSteps.filter((step) => step.number < 10 || step.number > 19)) await runCheckStep(step)
