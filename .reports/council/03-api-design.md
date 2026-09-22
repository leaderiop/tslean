# Effect Lean — API Design (Council Artifact 03)

> **Document ID:** EL-COUNCIL-API-03 · **Version:** 0.2-baseline · **Date:** 2026-09-22 · **Status:** Baseline (post GXP-FI-02 inspection; records in .reports/review/)

## Contributors

| Persona | File | Design authority in this artifact |
|---|---|---|
| Oleg Kiselyov | @.agents/016-oleg-kiselyov.md | Effect channel as data: freer-style `EffectM` in the Lean model; services resolved by tag, not call graph (§26–§27). |
| Jannis Limperg | @.agents/034-jannis-limperg.md | `effect_auto` as an Aesop-style rule set with best-first search and proof-term reconstruction (§37, §34). |
| Rob Lewis | @.agents/035-rob-lewis.md | Arithmetic discharge (`omega`/`linarith`) and polyrith-style external-solver certificates; kernel stays sole authority. |
| Robbert Krebbers | @.agents/043-robbert-krebbers.md | Proof organization, invariant/ghost-state modeling, proof-mode ergonomics for large proof trees (§32, §34). |
| Andrea Lattuada | @.agents/048-andrea-lattuada.md | Verus-style state-machine phases for idempotency; explicit adopt/reject of in-source spec embedding. |
| Vytautas Astrauskas | @.agents/051-vytautas-astrauskas.md | CLI feedback UX and diagnostics-to-source discipline benchmarked on Prusti (§40). |
| Xavier Denis | @.agents/053-xavier-denis.md | Functional specifications: contracts as predicates over the model semantics, not annotation sugar (§32, §33). |
| K. Rustan M. Leino | @.agents/059-k-rustan-m-leino.md | `requires`/`ensures` ergonomics, obligation status feedback, verifier-loop UX (§32, §34, §40). |
| Anders Hejlsberg | @.agents/074-anders-hejlsberg.md | Structural-typing constraint: patterns recognized by shape + symbol identity; TS7 native-port forward compatibility (§6.2, §18.1). |
| Ryan Cavanaugh | @.agents/075-ryan-cavanaugh.md | Extractor as a disciplined Program/TypeChecker client (§20.1). |
| Michael Arnaldi | @.agents/080-michael-arnaldi.md | Effect V4 runtime semantics are the ground truth the extractor recognizes (§5, §25, §26). |
| Max Brown | @.agents/082-max-brown.md | Effect Schema ASTs as the cleanest path from runtime validation to Lean inductive types (§16, §24). |
| Matthew Flatt | @.agents/099-matthew-flatt.md | Diagnostics engineering, phase separation of toolchain stages, module-tree visibility rules (§38–§40, §35). |

---

## 1. Scope and API Principles

This artifact defines every externally visible surface of the Effect Lean toolchain: CLI, project configuration, TypeScript extractor API, Effect IR JSON, generated Lean API (model, spec combinators, obligation registry, external contracts, tactic layer), external contract format, diagnostics format, verification report, versioning policy, and error taxonomy. All IDs below carry the `API-` prefix and are stable for cross-artifact traceability (URS→FR→DS→BDD→KPI→Evidence; PRD §87–§89).

| ID | Decision | Rationale and grounding |
|---|---|---|
| API-DD-01 | Effects are data, services are tags: the IR and the Lean model both represent `yield* service` as a tagged `GetService` node, never as an opaque call. | Kiselyov freer encoding embeds directly as one Lean inductive; matches Effect's `Context.Tag` lookup @.agents/016-oleg-kiselyov.md @.agents/080-michael-arnaldi.md |
| API-DD-02 | The extractor is a strict client of `ts.Program`/`TypeChecker`; recognition is by syntactic shape + symbol identity, never by nominal type names. | Structural typing cannot be relied on for nominal recognition; TS7 port must not fork the surface @.agents/074-anders-hejlsberg.md @.agents/075-ryan-cavanaugh.md |
| API-DD-03 | Specs live beside the code, not inside it: contracts are declared in `proof/Spec/*.lean` (IR-anchored), not as in-source comments/attributes. | Rejecting Verus-style in-source embedding keeps generated files free of business-critical logic (LB-006) and specs stable across refactors @.agents/048-andrea-lattuada.md |
| API-DD-04 | Spec vocabulary is `requires`/`ensures`/`invariant` with business-facing names; predicates are written over the Lean model, not raw Lean. | Dafny-proven ergonomics; Creusot functional-spec style @.agents/059-k-rustan-m-leino.md @.agents/053-xavier-denis.md |
| API-DD-05 | Obligation discharge is automation-first with always-checkable proof terms; unresolved obligations lower to `sorry` plus an EL3000-family diagnostic, never to silent acceptance. | Aesop model; proof status must be machine-readable (LB-008) @.agents/034-jannis-limperg.md |
| API-DD-06 | The Lean kernel is the only trust anchor; external contracts and any future solver certificates enter proofs as explicitly labeled, hash-pinned assumptions. | Polyrith/SMTCoQ certificate pattern @.agents/035-rob-lewis.md |
| API-DD-07 | Diagnostics are multi-span, phase-tagged, and hint-bearing; every diagnostic carries a machine-readable span chain back to TypeScript source (§38). | Racket-grade error-message engineering; source locations survive expansion @.agents/099-matthew-flatt.md @.agents/051-vytautas-astrauskas.md |
| API-DD-08 | Model types for domain data are generated from Effect Schema declarations first; hand-written TS types are the fallback path. | Schema AST is the single source for validation, TS types, and Lean inductives (§16, §24) @.agents/082-max-brown.md |
| API-DD-09 | Proof files are partitioned by visibility: `Generated/` may only import `Effect.Lean.*` and sibling generated modules; human `Spec/`, `Contracts/`, `Proof/` are never imported by generated code. | Racket submodule/namespace discipline; enforces LB-005/LB-006 @.agents/099-matthew-flatt.md @.agents/043-robbert-krebbers.md |
| API-DD-10 | Stateful business properties are modeled as explicit phase machines over a ghost ledger state. | Verus state-machine spec style matches idempotency/authorization obligations @.agents/048-andrea-lattuada.md @.agents/043-robbert-krebbers.md |

---

## 2. Surface Map and Artifact Flow

```mermaid
flowchart LR
    subgraph Inputs["Inputs"]
        SRC["TS sources (Effect V4 subset)"]
        SCH["Effect Schema declarations"]
        CFG["effect-lean.json"]
        CONTR["proof/Contracts/*.lean + contracts.json (hash-pinned)"]
    end
    subgraph Phases["Phase-separated toolchain"]
        EXT["Extractor (Program/TypeChecker client)"]
        IRC["IR compiler (ir 1)"]
        GEN["Lean codegen"]
        LAKE["lake build (pinned toolchain)"]
    end
    subgraph Artifacts["Artifacts"]
        IRD[".effect-lean/*.ir.json"]
        GENL["proof/Generated/*.lean"]
        BLD["build log + proof status (LB-008)"]
        REP["verification-report.json / .html"]
        EV["GxP evidence package"]
    end
    SRC --> EXT
    SCH --> EXT
    CFG --> EXT
    CFG --> IRC
    CFG --> GEN
    CFG --> LAKE
    EXT --> IRC
    IRC --> IRD
    IRD --> GEN
    GEN --> GENL
    GENL --> LAKE
    CONTR --> LAKE
    LAKE --> BLD
    BLD --> REP
    IRD --> REP
    CFG --> REP
    CONTR --> REP
    REP --> EV
```

Phase discipline: extraction, IR validation, Lean generation, Lean build, and proof-status collection run as strictly ordered phases with no circular reads — a diagnostic in phase *N* never depends on state produced in phase *N+1* @.agents/099-matthew-flatt.md.

---

## 3. CLI Reference (`effect-lean`)

All commands share global flags below. Output is human-oriented by default; `--json` switches every command to the machine-readable forms of §9–§10 (consumed by CI and the KPI gates).

### 3.1 Commands

| ID | Command | Purpose | PRD anchor |
|---|---|---|---|
| API-CLI-01 | `effect-lean init` | Scaffold `effect-lean.json`, `proof/` tree (§35 layout), pinned toolchain file. | §40.1 |
| API-CLI-02 | `effect-lean extract` | Load TS project, discover Effect workflows, emit IR + extraction diagnostics. | §40.2 |
| API-CLI-03 | `effect-lean check` | Run the full pipeline: extraction → IR validation → Lean generation → Lean build → proofs → policy gate; sets exit code by policy (§42). | §40.3 |
| API-CLI-04 | `effect-lean report` | Assemble `verification-report.json` + `verification-report.html` from the last `check`. | §40.4, §89 |
| API-CLI-05 | `effect-lean prove` | Obligation-focused proof loop: scaffold human proof files, watch Lean, map Lean errors to source spans (§38). | §34, §38 |
| API-CLI-06 | `effect-lean contract` | Manage external contracts: `list`, `hash`, `pin`, `verify`, `diff`, `show`. | §55 |

### 3.2 Global flags

| ID | Flag | Effect |
|---|---|---|
| API-GF-01 | `--config <path>` | Alternate config file (default `./effect-lean.json`). |
| API-GF-02 | `--json` | Machine-readable output (diagnostics/report schemas, §9–§10). |
| API-GF-03 | `--verbose` / `-v` | Per-phase timing and stage logs (phase-tagged, Flatt-style). |
| API-GF-04 | `--quiet` / `-q` | Errors only; suitable for CI logs. |
| API-GF-05 | `--no-color` | Disable ANSI styling. |
| API-GF-06 | `--toolchain <pin>` | Override pinned Lean toolchain for this invocation (mismatch still reported, EL6001). On `init`, API-FL-02 wins: the flag writes and records the pin instead. |

### 3.3 Per-command flags

| ID | Command | Flag | Effect |
|---|---|---|---|
| API-FL-01 | `init` | `--force` | Overwrite existing config after diff summary. |
| API-FL-02 | `init` | `--toolchain <pin>` | Write chosen Lean toolchain pin (LB-007); on `init` this meaning takes precedence over the API-GF-06 invocation override. |
| API-FL-03 | `extract` | `--entrypoint <glob>` | Repeatable; overrides `effectLean.entrypoints` (discovery roots only — never alters `boundaries.verified`). |
| API-FL-04 | `extract` | `--out <dir>` | IR output directory (default `./.effect-lean`). |
| API-FL-05 | `extract` | `--max-diagnostics <n>` | Cap reported diagnostics (default from config). |
| API-FL-06 | `check` | `--stage <extract\|ir\|gen\|build\|prove>` | Run one pipeline stage only (debugging). |
| API-FL-07 | `check` | `--fail-fast` | Stop at first stage failure. |
| API-FL-08 | `check` | `--obligation <id>` | Restrict proof stage to one obligation (fast loop). |
| API-FL-09 | `check` | `--timeout <sec>` | Wall-clock budget for the Lean build stage. |
| API-FL-10 | `report` | `--format <html\|json\|both>` | Output selection (default `both`). |
| API-FL-11 | `report` | `--out-dir <dir>` | Report directory (default `./.effect-lean/report`). |
| API-FL-12 | `prove` | `[obligation]` / `--obligation <id>` | Focus a single obligation id, positional (`effect-lean prove EL-PAY-001`) or via `--obligation`. |
| API-FL-13 | `prove` | `--scaffold` | Create the human proof skeleton in `proof/Proof/` if absent (never writes into `proof/Generated/`, LB-006). |
| API-FL-14 | `prove` | `--watch` | Re-run `lake` on file change; stream mapped errors. |
| API-FL-15 | `contract` | `hash <service>` | Recompute and print the content hash of a contract file. |
| API-FL-16 | `contract` | `pin <service> --by <operator>` | Write recomputed hash into `contracts.json`; `--by` records the attributing operator into `pinnedBy` (ALCOA+ attributable). |
| API-FL-17 | `contract` | `verify` | Check every contract file against its pinned hash; exit 4 on mismatch. |
| API-FL-18 | `contract` | `diff <service>` | Semantic diff between current and pinned contract assumptions. |

### 3.4 Exit codes

Exit codes are a stable CI contract (API-VP-01). Every §12 code family maps to exactly one exit code; when several families fail, the highest code wins. Warnings that do not fail the policy gate never change the exit code.

| ID | Code | Meaning |
|---|---|---|
| API-XC-01 | `0` | Success; policy gate satisfied, proof gate green (§42). |
| API-XC-02 | `1` | Extraction, IR, generation, spec, or Lean build/elaboration failure (EL1xxx, EL2xxx, EL5xxx, EL7xxx). |
| API-XC-03 | `2` | Proof-gate failure under mandatory policy: obligation unresolved or failed (EL3xxx). |
| API-XC-04 | `3` | Toolchain mismatch (EL6xxx). |
| API-XC-05 | `4` | Contract/config error: missing contract, invalid pin (hash mismatch or version conflict) under EL13xx; non-deterministic generation under EL4xxx. |

### 3.5 Payment workflow end-to-end (failing, then passing)

Annotated session for the pilot scenario of §43–§44. Step (1)–(4) scaffold and extract; (5) is the failing `check` after the §44 regression (charge moved before the idempotency lookup); (6)–(7) repair and pass.

```bash
# (1) Scaffold the project.
$ effect-lean init --toolchain leanprover/lean4:v4.24.0
✓ wrote effect-lean.json
✓ created proof/Generated  proof/Contracts  proof/Spec  proof/Proof
✓ pinned toolchain leanprover/lean4:v4.24.0            # LB-007

# (2) Extract the Effect subset to IR.
$ effect-lean extract
✓ TypeScript project loaded
✓ 143 source files analyzed
✓ 17 Effect workflows discovered
✓ 15 workflows within supported subset
⚠ 2 workflows use unsupported Effect operations     (EL1101 src/legacy/reconcile.ts:12:3)
✓ IR generated → .effect-lean/payment.ir.json, .effect-lean/ledger.ir.json

# (3) Pin the external contracts once, by a named operator (ALCOA+ attributable).
$ effect-lean contract pin payment-gateway --by "a.dev@acme"
✓ payment-gateway v2 pinned sha256-3f9c1e…  → proof/Contracts/contracts.json
$ effect-lean contract verify
✓ 2/2 contracts match pinned hashes

# (4) Developer "fixes" a flaky test by reordering: charge first, lookup after (§44 regression).
#     The refactor still type-checks and passes unit tests.

# (5) check — FAILS: the formal invariant catches duplicate charging.
$ effect-lean check
Extraction      PASS
IR validation   PASS
Lean generation PASS
Lean build      PASS   (1 declaration uses 'sorry')
Proofs          14/15 PASS
Policy gate     FAIL   criticalInvariants=must-pass: EL-PAY-001 UNPROVEN
error EL3001: proof obligation EL-PAY-001 failed:
  successfulChargeCount(paymentId) ≤ 1 not established
  → src/payment.ts:48:14   expression: gateway.charge(amount)
  related: Generated.Payment.charge_42 · invariant payment-idempotency (REQ-PAY-003, critical)
  hint: charge runs before the committed-record lookup; a duplicate request can append a
        second successful charge. Move `db.findPayment` before `gateway.charge`, or thread
        the idempotency key into the gateway contract.
$ echo $?
2

# (6) Focused proof loop on the failing obligation.
$ effect-lean prove EL-PAY-001 --scaffold
✓ wrote proof/Proof/PaymentIdempotency.lean (skeleton; Generated/ untouched — LB-006)
… developer completes the proof (§7.6) …

# (7) check — PASSES; report produced.
$ effect-lean check
Extraction      PASS
IR validation   PASS
Lean generation PASS
Lean build      PASS
Proofs          15/15 PASS
Policy gate     PASS
$ echo $?
0
$ effect-lean report --format both
✓ .effect-lean/report/verification-report.json
✓ .effect-lean/report/verification-report.html
```

### 3.6 CLI workflow sequence

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant CLI as effect-lean CLI
    participant TS as ts.Program / TypeChecker
    participant X as Extractor
    participant IR as IR compiler
    participant G as Lean codegen
    participant L as lake build (pinned toolchain)
    participant R as Report builder

    Dev->>CLI: effect-lean init --toolchain <pin>
    CLI-->>Dev: effect-lean.json + proof/ tree (LB-006 layout)
    Dev->>CLI: effect-lean extract
    CLI->>TS: createProgram entrypoints + boundaries
    TS-->>X: AST, symbols, Schema ASTs (shape + symbol identity)
    X->>IR: workflows: GetService, Bind, If, Pure (16-kind taxonomy)
    IR-->>CLI: ir-1 documents + EL1xxx diagnostics
    CLI-->>Dev: 15/17 workflows in subset, 2 unsupported

    Dev->>CLI: effect-lean check
    CLI->>G: lower IR to proof/Generated/*.lean
    CLI->>L: build Generated + Spec + Contracts + Proof
    L-->>CLI: sorry in EL_PAY_001 skeleton → UNPROVEN
    CLI-->>Dev: EXIT 2 · EL3001 at src/payment.ts:48:14 (charge before lookup)

    Dev->>CLI: effect-lean prove EL-PAY-001 --scaffold
    Note over Dev,L: developer writes the human proof; CLI maps Lean errors back to TS spans
    Dev->>CLI: effect-lean check
    L-->>CLI: 15/15 obligations PROVEN
    CLI-->>Dev: EXIT 0 · policy gate PASS

    Dev->>CLI: effect-lean report --format both
    CLI->>R: assemble report + evidence fields
    R-->>Dev: verification-report.json / .html
```

---

## 4. Project Configuration (`effect-lean.json`)

The config file merges §54 (structure), §42 (verification policies), and §55 (verification boundaries). Schema is JSON Schema draft 2020-12; `schemaVersion` is `1` while this council draft is in force.

### 4.1 JSON Schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://effect-lean.dev/schemas/project-config-1.x.json",
  "title": "Effect Lean project configuration",
  "type": "object",
  "additionalProperties": false,
  "required": ["effectLean"],
  "properties": {
    "effectLean": { "$ref": "#/$defs/ProjectConfig" }
  },
  "$defs": {
    "ProjectConfig": {
      "type": "object",
      "additionalProperties": false,
      "required": ["schemaVersion", "effectVersion", "entrypoints", "verification", "output"],
      "properties": {
        "schemaVersion": { "const": 1 },
        "effectVersion": { "enum": ["3", "4", "5"] },
        "entrypoints": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/PathGlob" } },
        "boundaries": { "$ref": "#/$defs/Boundaries" },
        "verification": { "$ref": "#/$defs/Verification" },
        "policies": { "$ref": "#/$defs/Policies" },
        "invariants": { "type": "array", "items": { "$ref": "#/$defs/InvariantDecl" } },
        "contracts": { "type": "object", "additionalProperties": { "type": "string" } },
        "output": { "$ref": "#/$defs/Output" },
        "toolchain": { "$ref": "#/$defs/Toolchain" }
      }
    },
    "Boundaries": {
      "type": "object",
      "additionalProperties": false,
      "required": ["verified"],
      "properties": {
        "verified": { "type": "array", "items": { "$ref": "#/$defs/PathGlob" } },
        "contractBoundaries": { "type": "array", "items": { "type": "string" } }
      }
    },
    "Verification": {
      "type": "object",
      "additionalProperties": false,
      "required": ["mode"],
      "properties": {
        "mode": { "enum": ["strict", "advisory"] },
        "failFast": { "type": "boolean", "default": false },
        "maxDiagnostics": { "type": "integer", "minimum": 1, "default": 100 }
      }
    },
    "Policies": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "criticalInvariants": { "enum": ["must-pass", "advisory"], "default": "must-pass" },
        "newUnverifiedCriticalCode": { "enum": ["fail", "warn", "allow"], "default": "fail" },
        "warnings": { "enum": ["allow", "fail"], "default": "allow" }
      }
    },
    "InvariantDecl": {
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "name", "classification"],
      "properties": {
        "id": { "$ref": "#/$defs/InvariantId" },
        "name": { "type": "string" },
        "classification": { "$ref": "#/$defs/Classification" },
        "businessOwner": { "type": "string" },
        "description": { "type": "string" }
      }
    },
    "Classification": { "enum": ["critical", "important", "advisory", "experimental"] },
    "Output": {
      "type": "object",
      "additionalProperties": false,
      "required": ["directory"],
      "properties": {
        "directory": { "type": "string", "default": "./proof/Generated" },
        "irDirectory": { "type": "string", "default": "./.effect-lean" },
        "reportDirectory": { "type": "string", "default": "./.effect-lean/report" }
      }
    },
    "Toolchain": {
      "type": "object",
      "additionalProperties": false,
      "required": ["lean"],
      "properties": {
        "lean": { "type": "string", "examples": ["leanprover/lean4:v4.24.0"] },
        "effectLean": { "type": "string", "examples": ["0.1.x"] }
      }
    },
    "PathGlob": { "type": "string", "minLength": 1 },
    "InvariantId": { "type": "string", "pattern": "^REQ-[A-Z0-9]+-[0-9]{3}$" }
  }
}
```

### 4.2 Filled example (payment pilot)

| ID | Key path | Semantics |
|---|---|---|
| API-CFG-01 | `effectLean.schemaVersion` | Config schema major version; controls migration warnings. |
| API-CFG-02 | `effectLean.effectVersion` | Effect runtime major the extractor targets (`"4"` per §54; Arnaldi V4 semantics @.agents/080-michael-arnaldi.md). |
| API-CFG-03 | `effectLean.entrypoints` | Workflow discovery roots (§54). |
| API-CFG-04 | `effectLean.boundaries.verified` | Glob(s) inside which code is modeled and proved (§55 verified boundary — the verification scope; workflow discovery is driven by `entrypoints`, API-CFG-03). |
| API-CFG-05 | `effectLean.boundaries.contractBoundaries` | Service tags proven only via contracts (§55: Database, PaymentGateway, Clock, Randomness, Network). |
| API-CFG-06 | `effectLean.verification.mode` | `strict` = unsupported constructs are hard errors; `advisory` = warn-and-skip. |
| API-CFG-07 | `effectLean.policies.*` | §42 policy block verbatim; drives the `check` policy gate (API-CLI-03). |
| API-CFG-08 | `effectLean.invariants[]` | Registered invariants with §42 classification; `classification` is project policy, not inferred. |
| API-CFG-09 | `effectLean.contracts` | Service tag → contract Lean file (§54); keys carry the normalized tag form (§8 rule), and the EL1301 check joins exact-cased IR tags to these keys. |
| API-CFG-10 | `effectLean.output.*` | Write targets; `directory` is the only location codegen may write (LB-006). |
| API-CFG-11 | `effectLean.toolchain` | Pinned Lean + effect-lean versions (LB-007); mismatch → EL6001, exit 3. |

```json
{
  "$schema": "https://effect-lean.dev/schemas/project-config-1.x.json",
  "effectLean": {
    "schemaVersion": 1,
    "effectVersion": "4",
    "entrypoints": ["src/payment.ts", "src/ledger.ts"],
    "boundaries": {
      "verified": ["src/**"],
      "contractBoundaries": ["Database", "PaymentGateway", "Clock", "Randomness", "Network"]
    },
    "verification": { "mode": "strict", "failFast": false, "maxDiagnostics": 100 },
    "policies": {
      "criticalInvariants": "must-pass",
      "newUnverifiedCriticalCode": "fail",
      "warnings": "allow"
    },
    "invariants": [
      {
        "id": "REQ-PAY-003",
        "name": "payment-idempotency",
        "classification": "critical",
        "businessOwner": "payments-team",
        "description": "One payment ID cannot produce multiple successful charges."
      }
    ],
    "contracts": {
      "database": "./proof/Contracts/Database.lean",
      "payment-gateway": "./proof/Contracts/PaymentGateway.lean"
    },
    "output": {
      "directory": "./proof/Generated",
      "irDirectory": "./.effect-lean",
      "reportDirectory": "./.effect-lean/report"
    },
    "toolchain": { "lean": "leanprover/lean4:v4.24.0", "effectLean": "0.1.x" }
  }
}
```

---

## 5. TypeScript Extractor API (`@effect-lean/extractor`)

The package exposes the entry points below plus the `/format` subpath and their data types. It is a thin, principled client over `ts.createProgram` — no private checker imports, so the future TS7 (`typescript-go`) port is a bounded migration @.agents/075-ryan-cavanaugh.md @.agents/074-anders-hejlsberg.md.

### 5.1 Functions

| ID | Symbol | Signature (essence) | Notes |
|---|---|---|---|
| API-TS-01 | `createExtractor` | `(options: ExtractorOptions) => Promise<Extractor>` | Opens the TS project once; diagnostics stream via callbacks. |
| API-TS-02 | `Extractor.extractProject` | `(req: ExtractProjectRequest) => Promise<ExtractProjectResult>` | Discovers workflows from `entrypoints` (request overrides `effectLean.entrypoints`) and returns IR documents; `boundaries.verified` is the verification scope (API-CFG-04), not the discovery scope. |
| API-TS-03 | `extractProject` | one-shot convenience combining API-TS-01/02 then `dispose()`. | For scripts and tests. |
| API-TS-04 | `Extractor.dispose` | `() => Promise<void>` | Releases the TS `Program`. |
| API-TS-05 | `formatDiagnostic` | `(d: ExtractDiagnostic, opts?: { color?: boolean }) => string` | Renders one §9 diagnostic for editors/CI; exported from the `/format` subpath. |

### 5.2 Data types

| ID | Type | Kind | Purpose |
|---|---|---|---|
| API-TS-T1 | `ExtractorOptions` | record | `tsConfig`, `effectVersion: "3" \| "4" \| "5"` (string enum, API-CFG-02), `maxDiagnostics`, `onDiagnostic?`, `onProgress?`. |
| API-TS-T2 | `ExtractProjectRequest` | record | `entrypoints?`, `boundaries?`, `stages?` (subset of the CLI stage list). |
| API-TS-T3 | `ExtractProjectResult` | record | `ir: IrDocument[]`, `workflows: WorkflowSummary[]`, `diagnostics: ExtractDiagnostic[]`, `stats: ExtractStats`. |
| API-TS-T4 | `WorkflowSummary` | record | `id`, `name`, `file`, `services: string[]`, `supported: boolean`, `unsupportedReasons: string[]`. |
| API-TS-T5 | `ExtractDiagnostic` | record | Same shape as the JSON diagnostic of §9.1 (single source of truth). |
| API-TS-T6 | `SourceSpan` / `Position` | records | `start`/`end` with `line`, `column`, `offset` (1-based lines, 0-based columns). |
| API-TS-T7 | `ExtractProgress` | record | `phase: "load" \| "discover" \| "lower" \| "emit"`, `message`, `count?`. |
| API-TS-T8 | `IrDocument` | record | One §6 IR document: `path`, `irVersion: 1`, `units`, `workflows`, `obligations`. |
| API-TS-T9 | `ExtractStats` | record | Run counters: `filesAnalyzed`, `workflowsDiscovered`, `workflowsSupported`, `diagnostics`. |

### 5.3 Usage: quickstart

```ts
import { createExtractor } from "@effect-lean/extractor";

const extractor = await createExtractor({
  tsConfig: "tsconfig.json",
  effectVersion: "4",                     // API-CFG-02 alignment (string enum)
  maxDiagnostics: 100,
  onProgress: (e) => process.stdout.write(`${e.phase}: ${e.message}\n`),
  onDiagnostic: (d) => process.stderr.write(`${d.code} ${d.severity}: ${d.message}\n`),
});

const run = await extractor.extractProject({
  entrypoints: ["src/payment.ts", "src/ledger.ts"],
  boundaries: { verified: ["src/**"] },                   // §55 — verification scope
});

for (const wf of run.workflows) {
  console.log(`${wf.supported ? "✓" : "⚠"} ${wf.name} — ${wf.services.join(", ")}`);
}

if (run.diagnostics.some((d) => d.severity === "error")) {
  process.exitCode = 1;                                  // API-XC-02 parity
} else {
  console.log(`ir files: ${run.ir.map((d) => d.path).join(", ")}`);
}

await extractor.dispose();
```

### 5.4 Usage: rendering a diagnostic for editors

```ts
import { createExtractor, formatDiagnostic } from "@effect-lean/extractor/format";

const extractor = await createExtractor({ tsConfig: "tsconfig.json", effectVersion: "4" });
const { diagnostics } = await extractor.extractProject({});

for (const d of diagnostics.filter((x) => x.code.startsWith("EL1"))) {
  // Flatt-style rendering: primary span, related spans, hints — see §9.
  console.error(formatDiagnostic(d, { color: true }));
}
await extractor.dispose();
```

Design constraints inherited from the TS side: all Effect recognition (`Effect.gen`, `Effect.flatMap`, `yield* db`, `Context.Tag` shapes) resolves symbols through the `TypeChecker` by declaration identity — two structurally identical tags with different declarations are different services (which is exactly the EL1201 ambiguity case) @.agents/075-ryan-cavanaugh.md @.agents/080-michael-arnaldi.md. Schema declarations are read from the `@effect/schema` AST so one definition yields TS types, runtime validation, and Lean model types (API-DD-08) @.agents/082-max-brown.md.

---

## 6. Effect IR JSON Schema (version `ir 1`)

The IR is a versioned, deterministic JSON document — the contract between extractor and Lean codegen. The node model is normatively specified by the architecture artifact (`effect-lean.ir/module`: 16 computation kinds over a strict value algebra; ARC-IR1–IR7); this section records the integration points artifact 03 depends on (Kiselyov: a small orthogonal language of operations) @.agents/016-oleg-kiselyov.md @.agents/099-matthew-flatt.md.

### 6.1 Schema sketch

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://effect-lean.dev/schemas/effect-lean.ir-module-1.x.json",
  "title": "Effect IR module (effect-lean.ir/module, irVersion 1 — normative source: architecture artifact, ARC-IR1–IR7)",
  "type": "object",
  "required": ["irVersion", "sourceRevision", "units", "workflows"],
  "properties": {
    "irVersion": { "const": 1 },
    "sourceRevision": { "type": "string" },
    "units": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "decls"],
        "properties": {
          "id": { "type": "string" },
          "decls": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["id", "kind"],
              "properties": {
                "id": { "type": "string" },
                "kind": { "enum": ["workflow", "model", "service"] },
                "model": { "$ref": "#/$defs/ModelDecl" },
                "service": { "$ref": "#/$defs/ServiceDecl" }
              }
            }
          }
        }
      }
    },
    "workflows": { "type": "array", "items": { "$ref": "#/$defs/Workflow" } },
    "obligations": { "type": "array", "items": { "type": "string" } }
  },
  "$defs": {
    "Workflow": {
      "type": "object",
      "required": ["id", "name", "services", "body", "failureTypes"],
      "properties": {
        "id": { "type": "string" },
        "name": { "type": "string" },
        "services": { "type": "array", "items": { "type": "string" } },
        "body": { "$ref": "#/$defs/Node" },
        "failureTypes": { "type": "array", "items": { "type": "string" } }
      }
    },
    "Node": {
      "type": "object",
      "required": ["id", "kind"],
      "properties": {
        "id": { "type": "string" },
        "kind": { "enum": ["Pure", "Fail", "Bind", "MapNode", "GetService", "Provide", "Call", "If", "Match", "Loop", "Catch", "Ensure", "StateGet", "StateSet", "External", "Assert"] },
        "tag": { "type": "string", "description": "Exact source service tag — case-sensitive; see the §8 normalization rule for key forms." },
        "contract": { "type": "string", "description": "ContractRef; mandatory on External — the only door to non-modeled behavior (ARC-IR3). The EL1301 check and the tag→contract join (§8) run over it." },
        "gate": { "type": "string", "description": "Gate id on gated Call/GetService; resolves against the module-level obligations table. Lowers to Lean as Gate.<lowerCamel> (ARC-DET2), e.g. gate:Ledger.hasCharge.total → Gate.hasChargeTotal." },
        "value": { "$ref": "#/$defs/Value" },
        "condition": { "$ref": "#/$defs/Value" },
        "then": { "$ref": "#/$defs/Node" },
        "else": { "$ref": "#/$defs/Node" },
        "continuation": { "$ref": "#/$defs/Node" },
        "errorType": { "type": "string" },
        "meta": {
          "type": "object",
          "description": "Optional except mandatory on definitions and every Call/GetService. span = [startLine, startCol, endLine, endCol] — 1-based, end-exclusive, file-relative."
        }
      }
    },
    "Value": {
      "type": "object",
      "required": ["kind"],
      "properties": {
        "kind": { "enum": ["Var", "Lit", "Lambda", "Record", "Tuple", "Array", "Sym"] },
        "index": { "type": "integer", "minimum": 0, "description": "De Bruijn index; innermost binder = 0 (ARC-IR4)." },
        "debugName": { "type": "string", "description": "Metadata only; index/debugName agreement is re-validated (ARC-IR4.V)." },
        "name": { "type": "string" },
        "lit": {}
      }
    },
    "ModelDecl": {
      "type": "object",
      "required": ["name", "origin"],
      "properties": {
        "name": { "type": "string" },
        "origin": { "enum": ["effect-schema", "ts-interface"] },
        "constructors": { "type": "array", "items": { "type": "object" } }
      }
    },
    "ServiceDecl": {
      "type": "object",
      "required": ["tag", "operations"],
      "properties": {
        "tag": { "type": "string" },
        "operations": { "type": "array", "items": { "type": "object" } }
      }
    }
  }
}
```

### 6.2 Example document (`payment.ir.json`, condensed)

```json
{
  "irVersion": 1,
  "sourceRevision": "git:9f1c04e+dirty",
  "units": [
    {
      "id": "u:src/payment.ts",
      "decls": [
        { "id": "svc:Database", "kind": "service", "service": { "tag": "Database", "operations": ["findPayment", "insertPayment"] } },
        { "id": "svc:PaymentGateway", "kind": "service", "service": { "tag": "PaymentGateway", "operations": ["charge"] } },
        { "id": "mdl:Receipt", "kind": "model", "model": { "name": "Receipt", "origin": "effect-schema", "constructors": [{ "name": "Receipt", "fields": ["paymentId", "amount"] }] } }
      ]
    }
  ],
  "workflows": [
    {
      "id": "wf:payment/chargePayment",
      "name": "chargePayment",
      "services": ["Database", "PaymentGateway"],
      "failureTypes": ["PaymentError"],
      "body": {
        "id": "n:1", "kind": "GetService", "tag": "Database",
        "meta": { "span": [41, 8, 41, 27] },
        "continuation": {
          "id": "n:2", "kind": "Bind",
          "continuation": {
            "id": "n:3", "kind": "If",
            "condition": { "kind": "Var", "index": 0, "debugName": "existing" },
            "then": { "id": "n:4", "kind": "Pure", "value": { "kind": "Sym", "name": "existing.receipt" }, "meta": { "span": [44, 10, 44, 28] } },
            "else": {
              "id": "n:5", "kind": "GetService", "tag": "PaymentGateway", "gate": "gate:Payment.charge.total",
              "meta": { "span": [48, 14, 48, 37] },
              "continuation": { "id": "n:6", "kind": "Bind", "continuation": { "id": "n:7", "kind": "Pure", "value": { "kind": "Var", "index": 0, "debugName": "receipt" }, "meta": { "span": [51, 10, 51, 17] } } }
            }
          }
        }
      }
    }
  ],
  "obligations": ["EL-PAY-001"]
}
```

Node `meta` carries each gated call's source `span`, so LB-004 holds by construction: obligation → IR node → TypeScript location is a pure field lookup (§38) @.agents/099-matthew-flatt.md. Determinism (LB-002) is enforced by emitting units/nodes in sorted-`id` order under the LB-003 total-ordinal collation — ids compare by the numeric value of their `n:<k>` ordinal suffix (emitted zero-padded to a fixed node-count width), never lexicographically; any unordered iteration is a build-time EL4001 error.

---

## 7. Generated Lean API (`Effect.Lean`)

The Lean-side library is namespaced under `Effect.Lean` and mirrors the repository layout of §35. Import-direction rules (API-DD-09):

| ID | Module group | May import | Authored by |
|---|---|---|---|
| API-LN-01 | `Effect.Lean.Model` / `Effect.Lean.Spec` / `Effect.Lean.Contract` / `Effect.Lean.Tactic` (library, shipped) | each other, Lean core, vendored Aesop | Toolchain |
| API-LN-02 | `Effect.Lean.Generated.*` (`proof/Generated/`) | `Effect.Lean.*` + sibling `Generated.*` only | Machine (LB-005) |
| API-LN-03 | `Effect.Lean.Spec.*` user files (`proof/Spec/`) | `Generated.*`, `Effect.Lean.Spec` | Human (business owners) |
| API-LN-04 | `Effect.Lean.Contract.*` user files (`proof/Contracts/`) | `Effect.Lean.Contract`, `Model` | Human, hash-pinned |
| API-LN-05 | `Effect.Lean.Proof.*` (`proof/Proof/`) | everything above | Human, never overwritten (LB-006) |

Generated modules may never import `Spec`, `Contract`, or `Proof` user files — that keeps generated output separately compilable (LB-005) and makes the human/ machine boundary checkable @.agents/099-matthew-flatt.md @.agents/043-robbert-krebbers.md.

### 7.1 Model layer (`Effect.Lean.Model`)

```lean
namespace Effect.Lean.Model

/-- Money in minor units; conservation arithmetic stays linear (ω / linarith). -/
def Amount := Nat

abbrev PaymentId := String

/-- Client-supplied idempotency key; charge identity is the (paymentId, key) pair. -/
abbrev IdemKey := String

structure Receipt where
  paymentId : PaymentId
  amount : Amount

structure PaymentError where
  cause : String

/-- Ghost ledger state (Krebbers-style): what proofs quantify over. -/
structure LedgerState where
  successfulCharges : PaymentId → Nat
  storedReceipt : PaymentId → Option Receipt
  totalCharged : Nat

def successfulChargeCount (s : LedgerState) (pid : PaymentId) : Nat :=
  s.successfulCharges pid

/-- `pid` has a committed payment record in the ghost ledger. -/
def committed (s : LedgerState) (pid : PaymentId) : Prop :=
  ∃ r, s.storedReceipt pid = some r

/-- The stored receipt of a committed payment (defined only under `committed s pid`). -/
def receiptOf (s : LedgerState) (pid : PaymentId) : Receipt :=
  (s.storedReceipt pid).getD ⟨pid, 0⟩

/-- Verus-style phase machine for one payment id (Lattuada). -/
inductive ChargePhase where
  | idle | charged | committed

inductive ChargeOutcome where
  | succeeded (receipt : Receipt)
  | declined
  | failed (cause : String)

/- Ghost step semantics: one uninterpreted transition per external service call.
   Contracts (§7.4) are the only assumptions about them (API-DD-06). -/
constant findPaymentStep : LedgerState → PaymentId → Option Receipt
constant chargeStep : LedgerState → PaymentId → IdemKey → Amount → LedgerState

/-- Kiselyov freer encoding: operations are data; services resolve by tag. -/
inductive PaymentOp (next : Type → Type) where
  | findPayment  : PaymentId → next (Option Receipt) → PaymentOp next
  | insertPayment : Receipt → next Unit → PaymentOp next
  | charge       : PaymentId → IdemKey → Amount → next ChargeOutcome → PaymentOp next
  | fail         : PaymentError → next Empty → PaymentOp next

inductive PaymentM (α : Type) where
  | pure : α → PaymentM α
  | op : PaymentOp (fun _ => PaymentM α) → PaymentM α

end Effect.Lean.Model
```

Domain data types (`Receipt`, `PaymentError`, …) are generated from Effect Schema declarations when available (`origin: "effect-schema"` in the IR), with hand-written TS interfaces as the fallback (API-DD-08) @.agents/082-max-brown.md.

### 7.2 Spec combinators (`Effect.Lean.Spec`)

Leino-style `requires`/`ensures` surface (API-DD-04) elaborating to Denis-style predicates over the model @.agents/059-k-rustan-m-leino.md @.agents/053-xavier-denis.md:

```lean
namespace Effect.Lean.Spec

inductive Classification where
  | critical | important | advisory | experimental

/-- A business invariant: named, classified, predicated over the ghost state. -/
structure Invariant where
  id : String                 -- e.g. "REQ-PAY-003"
  name : String               -- e.g. "payment-idempotency"
  classification : Classification
  requires : List (Model.LedgerState → Prop)
  ensures  : List (Model.LedgerState → Prop)

end Effect.Lean.Spec
```

Surface DSL in `proof/Spec/PaymentSpec.lean` (human-owned):

```lean
import Effect.Lean.Spec
import Effect.Lean.Generated.Payment

open Effect.Lean.Model

effect_spec "payment-idempotency"
  req        := "REQ-PAY-003"
  classification := critical
  over       := LedgerState
  params     (s₀ s : LedgerState) (pid : PaymentId) (amt : Amount)  -- clause binders (prototype-grade, API-OQ-04)
  requires
    | pid ≠ ""                                    -- §33.1 precondition (paymentId defined)
    | amt > 0                                     -- §33.1 precondition
  ensures
    | successfulChargeCount s pid ≤ 1             -- §33.4 relational / idempotency (s = post-state)
    | totalCharged s ≤ totalCharged s₀ + amt      -- §33.5 conservation
```
"`params` binds the clause variables: `s₀` is the pre-state, `s` the post-state under check — an explicit-binder stopgap until the API-OQ-04 grammar freeze."

Invariant categories §33.1–§33.6 map onto the same two slots (`requires` ≈ preconditions/assumptions; `ensures` ≈ postconditions, invariants, relational, conservation, authorization properties — the category is metadata carried in the registry, not new syntax).

### 7.3 Proof-obligation registry (`Effect.Lean.Obligation`)

Obligations are explicit, first-class declarations (§34) and their statuses feed LB-008 build output:

| ID | Registry element | Meaning |
|---|---|---|
| API-LN-OB1 | `effect_obligation` command | Declares one obligation with spec, classification, program, dependencies, assumptions, proof reference. |
| API-LN-OB2 | `#effect_obligations` command | Emits the registry as JSON (consumed by `check`/`report`; proof status per obligation). |
| API-LN-OB3 | `Obligation.Status` | `open \| discharged \| assumed \| failed \| waived \| stale`. |

```lean
import Effect.Lean.Obligation
import Effect.Lean.Generated.Payment
import Effect.Lean.Contract.PaymentGateway

Effect.Lean.Obligation.effect_obligation "EL-PAY-001"
  spec           := "payment-idempotency"
  classification := critical
  program        := Generated.Payment.chargePayment
  property       := ∀ (s₀ : LedgerState) (pid : PaymentId) (k : IdemKey) (amt : Amount),
                      pid ≠ "" → amt > 0 → successfulChargeCount s₀ pid ≤ 1 →
                      successfulChargeCount (chargePaymentRun s₀ pid k amt) pid ≤ 1
  depends        := [Database, PaymentGateway]
  assumes        := [Contract.Database.commitRead,
                     Contract.Database.countZeroOfRecordAbsent,
                     Contract.PaymentGateway.charge_at_most_once]
  proof          := Proof.Payment.EL_PAY_001_chargePayment_idempotency
```
"`program` is the freer term; `property` is stated over its ghost denotation `chargePaymentRun` (§7.6) — the canonical transition sequence `effect_reduce` normalizes the program to — never over the effect value itself."

### 7.4 External contract declarations (`Effect.Lean.Contract`)

Contracts are the only legitimate axioms in the development. Each is tagged with its service (normalized key form, §8) and pinned hash; `effect_contract` refuses to use an unpinned contract (EL1301) or one whose pin is stale or invalid — hash mismatch (EL1302) or version conflict (EL1303), exit 4 — the Lewis rule that everything entering a proof is either kernel-checked or an explicit, hash-pinned assumption @.agents/035-rob-lewis.md. See §8 for the file format and the tag-normalization rule.

```lean
namespace Effect.Lean.Contract.PaymentGateway

@[effect_contract service := "payment-gateway" hash := "sha256-3f9c1e…"]
/-- ASSUMED (§55 contract boundary): a charge step adds at most one successful
    charge per (paymentId, idempotencyKey) pair. -/
axiom charge_at_most_once :
    ∀ (s : LedgerState) (pid : PaymentId) (k : IdemKey) (amt : Amount),
      pid ≠ "" → amt > 0 →
      successfulChargeCount (chargeStep s pid k amt) pid ≤ successfulChargeCount s pid + 1

@[effect_contract service := "database" hash := "sha256-9ab02d…"]
/-- ASSUMED: a committed payment record is returned by lookup. -/
axiom Database.commitRead :
    ∀ (s : LedgerState) (pid : PaymentId), committed s pid → findPaymentStep s pid = some (receiptOf s pid)

@[effect_contract service := "database" hash := "sha256-9ab02d…"]
/-- ASSUMED (ledger/DB linkage): no committed record ⇒ no successful charge counted. -/
axiom Database.countZeroOfRecordAbsent :
    ∀ (s : LedgerState) (pid : PaymentId), ¬ committed s pid → successfulChargeCount s pid = 0

end Effect.Lean.Contract.PaymentGateway
```

### 7.5 Tactic layer (`Effect.Lean.Tactic`)

The eight PRD tactics (§37) plus `effect_auto` and the arithmetic front line. Implementation vehicles follow the vendored Aesop rule-set DSL (spelling tracks the vendored Aesop version; shown as declared via `declare_aesop_rule_sets`) @.agents/034-jannis-limperg.md:

| ID | Tactic | Behavior | Vehicle |
|---|---|---|---|
| API-TAC-01 | `effect_simp` | Rewrites with the effect-calculus simp set (freer `pure`/`op` laws, handler equations). | `simp` set `effectBase` |
| API-TAC-02 | `effect_reduce` | Normalizes a workflow term to its canonical transition sequence. | Custom normalization + `simp only` |
| API-TAC-03 | `effect_cases` | Case-splits on service outcomes and branch conditions. | Generated `cases` scripts |
| API-TAC-04 | `effect_unfold` | Unfolds one generated definition; on failure reports the IR node span. | `unfold` + span map |
| API-TAC-05 | `effect_invariant` | Introduces/applies a registered state invariant. | Spec registry lookup |
| API-TAC-06 | `effect_contract` | Applies a hash-pinned contract lemma; errors EL1302 when unpinned. | Contract manifest check |
| API-TAC-07 | `effect_state` | Ghost-state manipulation (phase transitions, ledger updates). | RA-style lemmas @.agents/043-robbert-krebbers.md |
| API-TAC-08 | `effect_result` | Reasoning over the typed failure channel. | `split` on outcome inductive |
| API-TAC-09 | `effect_auto` | Best-first search over declared effect rules; reconstructs a checkable proof term. | Aesop rule set `effect` @.agents/034-jannis-limperg.md |
| API-TAC-10 | `effect_arith` | Linear arithmetic front line; escalation reserves polyrith-style certificate reconstruction. | `omega`/`linarith` now; `polyrith` pattern later @.agents/035-rob-lewis.md |

```lean
import Aesop
import Effect.Lean.Model

-- Rule set declaration (spelling tracks vendored Aesop).
declare_aesop_rule_sets [effect]

attribute [aesop rule_sets [effect] safe forward]
  Effect.Lean.Model.PaymentM.pure_inj
attribute [aesop rule_sets [effect] norm]
  Effect.Lean.Model.chargeStep
attribute [aesop rule_sets [effect] unsafe]
  Effect.Lean.Tactic.contract_apply

/-- Discharge pipeline used by generated skeletons:
    `effect_auto` = effect_reduce → effect_cases* → effect_simp → effect_arith → Aesop search.
    Anything left over lowers to `sorry` + EL3xxx diagnostic — never silent acceptance. -/
```

### 7.6 Proof artifacts

**Generated skeleton** (`proof/Generated/Payment.lean`, machine-written, deterministic):

```lean
/-! GENERATED by effect-lean 0.1.0 (ir 1, source git:9f1c04e). DO NOT EDIT —
    this file is overwritten by `effect-lean check` (LB-006). -/
namespace Effect.Lean.Generated.Payment

open Effect.Lean.Model

/-- Lowered from wf:payment/chargePayment (spans preserved as attributes);
    `k` is the idempotency key threaded from the request into `gateway.charge`. -/
def chargePayment : PaymentId → IdemKey → Amount → PaymentM Receipt :=
  fun pid k amt =>
    PaymentM.op (.findPayment pid (fun existing =>
      match existing with
      | none =>
        PaymentM.op (.charge pid k amt (fun outcome =>
          match outcome with
          | .succeeded r => PaymentM.op (.insertPayment r (fun _ => PaymentM.pure r))
          | .declined    => PaymentM.op (.fail ⟨"declined"⟩ (fun e => Empty.elim e))
          | .failed c    => PaymentM.op (.fail ⟨c⟩ (fun e => Empty.elim e))))
      | some r => PaymentM.pure r))

/-- Ghost denotation of `chargePayment`: the canonical transition sequence on the
    ledger state — the `effect_reduce` normal form (lookup step, then at most one
    charge step). -/
def chargePaymentRun : LedgerState → PaymentId → IdemKey → Amount → LedgerState :=
  fun s pid k amt =>
    match findPaymentStep s pid with
    | some _ => s                       -- record present: early return, ledger untouched
    | none   => chargeStep s pid k amt  -- record absent: exactly one charge step

@[effect_obligation "EL-PAY-001" spec "payment-idempotency"
    span { file := "src/payment.ts", line := 48, column := 14 }]
theorem obligation_EL_PAY_001_idempotency
    (s₀ : LedgerState) (pid : PaymentId) (k : IdemKey) (amt : Amount)
    (hpid : pid ≠ "") (hpos : amt > 0) (hinv : successfulChargeCount s₀ pid ≤ 1) :
    successfulChargeCount (chargePaymentRun s₀ pid k amt) pid ≤ 1 := by
  effect_auto
  sorry -- EL-PAY-001 UNPROVEN: fails the critical policy gate (LB-008)

end Effect.Lean.Generated.Payment
```

**Human proof** (`proof/Proof/PaymentIdempotency.lean`, owned, never regenerated — the `effect_obligation` registry binds `EL-PAY-001` to this theorem once it exists):

```lean
import Effect.Lean.Generated.Payment
import Effect.Lean.Contract.PaymentGateway
import Effect.Lean.Tactic

/-! EL-PAY-001 · REQ-PAY-003 · payment-idempotency (HUMAN-OWNED, LB-006). -/

namespace Effect.Lean.Proof.Payment

open Effect.Lean.Model
open Effect.Lean.Generated.Payment

set_option maxHeartbeats 1000000 in
theorem EL_PAY_001_chargePayment_idempotency
    (s₀ : LedgerState) (pid : PaymentId) (k : IdemKey) (amt : Amount)
    (hpid : pid ≠ "") (hpos : amt > 0) (hinv : successfulChargeCount s₀ pid ≤ 1) :
    successfulChargeCount (chargePaymentRun s₀ pid k amt) pid ≤ 1 := by
  -- 1. Normalize the freer encoding into the canonical transition sequence:
  --    a `findPaymentStep`, then at most one `chargeStep`.
  effect_reduce
  -- 2. Split on the committed-record lookup: record present vs. absent.
  effect_cases
  · -- Record present: early return of the stored receipt; the ledger is untouched.
    effect_simp
    omega
  · -- Record absent (`habs : ¬ committed s₀ pid`): the hash-pinned Database linkage
    --   gives zero prior successful charges, and the gateway contract bounds this
    --   run to at most one new successful charge.
    have h0 := Contract.Database.countZeroOfRecordAbsent s₀ pid habs
    have h1 := Contract.PaymentGateway.charge_at_most_once s₀ pid k amt hpid hpos
    effect_simp [h0, h1]
    omega

end Effect.Lean.Proof.Payment
```

The proof shape is deliberately boring: `effect_reduce` (Kiselyov normalization), `effect_cases` (Iris-style case discipline), the pinned contract lemmas as `have`s, then `omega` for the linear arithmetic core @.agents/016-oleg-kiselyov.md @.agents/043-robbert-krebbers.md @.agents/035-rob-lewis.md. §44's regression (charge before lookup) breaks step 2's ledger arithmetic, `effect_auto` cannot discharge the skeleton, and `sorry` surfaces as EL3001 with the span of `gateway.charge`.

---

## 8. External Contract File Format

Contracts are versioned, hash-pinned Lean files plus a manifest. The pin makes "assumed external properties" auditable evidence (§55, §89).

| ID | Element | Meaning |
|---|---|---|
| API-EC-01 | `contract:` / `version:` header | Machine-readable front matter in the Lean module docstring. |
| API-EC-02 | `hash:` (sha256) | Content hash of the assumptions block; recomputed by `effect-lean contract hash`, written by `pin` (API-FL-15/16). |
| API-EC-03 | `assumptions:` list | Business-language statement of each assumed property (feeds report + evidence). |
| API-EC-04 | `@[effect_contract]` attribute | Binds the Lean axiom to the service and pinned hash; `effect_contract` verifies before use. |
| API-EC-05 | `proof/Contracts/contracts.json` | Manifest: service, file, version, hash, pinnedBy, lastVerified (ALCOA+ attributable/contemporaneous). |

**Tag normalization (normative).** Source tags are case-sensitive: the IR, `boundaries.contractBoundaries`, and report dependencies carry the exact source strings (`Database`, `PaymentGateway`). Contract-map keys (§4), `@[effect_contract service := …]` attributes, and manifest `service` entries carry the normalized form: split camel-case/underscore/space boundaries, fold to lower case, join with `-` (`PaymentGateway` → `payment-gateway`). The EL1301 check and the tag→contract join compare `normalize(tag)` against the key set; two source tags that normalize to the same key are rejected at config load.

`proof/Contracts/PaymentGateway.lean`:

```lean
/-!
contract: PaymentGateway
version: 2
irVersion: 1
hash: sha256-3f9c1e   -- recomputed by `effect-lean contract hash` (API-FL-15)
assumptions:
  - a successful charge for a given (paymentId, idempotencyKey) occurs at most once
  - a declined charge mutates no ledger state
-/
namespace Effect.Lean.Contract.PaymentGateway

open Effect.Lean.Model

@[effect_contract service := "payment-gateway" hash := "sha256-3f9c1e"]
axiom charge_at_most_once :
    ∀ (s : LedgerState) (pid : PaymentId) (k : IdemKey) (amt : Amount),
      pid ≠ "" → amt > 0 →
      successfulChargeCount (chargeStep s pid k amt) pid ≤ successfulChargeCount s pid + 1

end Effect.Lean.Contract.PaymentGateway
```

`proof/Contracts/contracts.json`:

```json
{
  "contractManifestVersion": 1,
  "contracts": [
    {
      "service": "payment-gateway",
      "file": "proof/Contracts/PaymentGateway.lean",
      "version": 2,
      "hash": "sha256-3f9c1e",
      "irVersion": 1,
      "pinnedBy": "a.dev@acme",
      "lastVerified": "2026-09-22T09:14:00Z"
    },
    {
      "service": "database",
      "file": "proof/Contracts/Database.lean",
      "version": 1,
      "hash": "sha256-9ab02d",
      "irVersion": 1,
      "pinnedBy": "a.dev@acme",
      "lastVerified": "2026-09-22T09:14:00Z"
    }
  ]
}
```

A missing contract (EL1301) or an invalid pin — hash mismatch (EL1302) or version conflict (EL1303) — produces exit code 4 (API-XC-05); the report lists the affected contract under `assumptions` with its last-verified revision.

---

## 9. Diagnostics Format

One diagnostic shape across CLI, extractor API, and report — Flatt-style: primary span, related spans (source → IR → Lean model), phase tag, hints with severities @.agents/099-matthew-flatt.md.

### 9.1 Fields

| ID | Field | Type | Meaning |
|---|---|---|---|
| API-DX-01 | `diagnosticVersion` | `1` | Format version; codes are never repurposed (§11). |
| API-DX-02 | `code` | `EL[0-9]{4}` | Taxonomy id (§12). |
| API-DX-03 | `severity` | `error \| warning \| info` | Default severity per code family. |
| API-DX-04 | `phase` | `extract \| ir \| gen \| build \| prove \| policy` | Emitting pipeline phase. |
| API-DX-05 | `message` | string | One-sentence human summary. |
| API-DX-06 | `span` | `SourceSpan` | Primary TypeScript location. |
| API-DX-07 | `related[]` | `{ span, message }` | IR node / generated model / invariant locations (§38 chain). |
| API-DX-08 | `hints[]` | `{ text, kind }` | `explanation` or `remediation`; remediation is actionable text. |
| API-DX-09 | `affectedProperty` | string? | Invariant name (e.g. `payment-idempotency`). |
| API-DX-10 | `category` | string | `subset`, `service`, `contract`, `model`, `proof`, `determinism`, `spec`, `toolchain`. |

### 9.2 Example (proof failure mapped back to source)

```json
{
  "diagnosticVersion": 1,
  "code": "EL3001",
  "severity": "error",
  "phase": "policy",
  "category": "proof",
  "message": "Proof obligation EL-PAY-001 failed: successfulChargeCount(paymentId) ≤ 1 is not established.",
  "span": {
    "file": "src/payment.ts",
    "start": { "line": 48, "column": 14, "offset": 1602 },
    "end": { "line": 48, "column": 37, "offset": 1625 }
  },
  "related": [
    { "span": { "file": ".effect-lean/payment.ir.json", "start": { "line": 1, "column": 0, "offset": 0 }, "end": { "line": 1, "column": 0, "offset": 0 } },
      "message": "IR node n:5 (GetService PaymentGateway, gate gate:Payment.charge.total) of wf:payment/chargePayment" },
    { "span": { "file": "proof/Generated/Payment.lean", "start": { "line": 38, "column": 0, "offset": 1204 }, "end": { "line": 38, "column": 34, "offset": 1238 } },
      "message": "Generated model Effect.Lean.Generated.Payment.charge_42" },
    { "span": { "file": "proof/Spec/PaymentSpec.lean", "start": { "line": 4, "column": 2, "offset": 96 }, "end": { "line": 4, "column": 40, "offset": 134 } },
      "message": "Related invariant: payment-idempotency (REQ-PAY-003, critical)" }
  ],
  "hints": [
    { "kind": "explanation",
      "text": "gateway.charge runs before the committed-record lookup, so a duplicate request can append a second successful charge." },
    { "kind": "remediation",
      "text": "Move `db.findPayment(paymentId)` before `gateway.charge(amount)`, or thread the idempotency key into the gateway contract." }
  ],
  "affectedProperty": "payment-idempotency"
}
```

Editor integration reuses the TS language-service precedent: spans are LSP-convertible ranges, so the extractor's diagnostics can surface in the IDE without a second location model @.agents/080-michael-arnaldi.md @.agents/051-vytautas-astrauskas.md.

---

## 10. Verification Report JSON Format

`verification-report.json` (v1) is the machine-readable assurance record: pipeline results, per-invariant §88 data model, boundaries, assumptions, and the §89 evidence keys.

| ID | Field | Content |
|---|---|---|
| API-RP-01 | `reportVersion` / `schema` | `1`; carries the record name `el-report/1` (GXP-RM-07). |
| API-RP-02 | `tool` | `{ name, version, leanToolchain, effectVersion, typescript }` — tool and TypeScript versions (PRD §58; LB-007/LB-008 context). |
| API-RP-03 | `sourceRevision` | Git revision + dirty flag of the verified sources. |
| API-RP-04 | `configHash` | sha256 of the effective `effect-lean.json`. |
| API-RP-05 | `pipeline[]` | One row per stage: `extract`, `ir`, `gen`, `build`, `prove`, `policy` — status + counts (the §40.3 table). |
| API-RP-06 | `invariants[]` | §88 fields: id, name, description, businessOwner, sourceLocations, formalSpecification, dependencies, assumptions, proofFile, status, lastVerifiedRevision. |
| API-RP-07 | `obligations[]` | Registry dump: id, spec, classification, status, proofRef. |
| API-RP-08 | `boundaries` | §55: `verified` globs, `contractBoundaries` services. |
| API-RP-09 | `assumptions[]` | Hash-pinned contract assumptions with last-verified revision — kept visually separate from proved properties (§55). |
| API-RP-10 | `evidence` | §89 keys: proof build log digest, tool versions, configuration, contract definitions, exclusions/waivers. |
| API-RP-11 | `project` | Identifier of the verified project/target (PRD §58 record). |
| API-RP-12 | `status` / `gate` | Overall verdict aggregated from the per-invariant statuses (`PROVEN` \| `CONDITIONAL` \| `UNPROVEN`) and the §42 policy gate (`pass` \| `block`). |
| API-RP-13 | `summary` | §58-style roll-up counters: verified units; per-status invariant and obligation counts. |
| API-RP-14 | `modules[]` | Per-module classification (canonical refinement of PRD §80): `FULLY_VERIFIABLE` \| `PARTIALLY_VERIFIABLE` \| `NOT_VERIFIABLE`. |

Per-invariant `status` uses the controlled four-value vocabulary (GXP-RM-05, URS-06), derived from `Obligation.Status` (API-LN-OB3):

| Invariant `status` | Derivation |
|---|---|
| `PROVEN` | obligation `discharged`. |
| `CONDITIONAL` | obligation `assumed` or `waived` (backed by a hash-pinned contract, §7.4). |
| `UNPROVEN` | obligation `stale` (likewise `open` or `failed`). |
| `EXCLUDED` | The invariant's units are outside the verified set — excluded workflow, no obligation emitted (§12 EL1101; surfaced under `evidence.exclusions`). |

```json
{
  "reportVersion": 1,
  "schema": "el-report/1",
  "project": "payments-service",
  "status": "PROVEN",
  "gate": "pass",
  "tool": { "name": "effect-lean", "version": "0.1.0", "leanToolchain": "leanprover/lean4:v4.24.0", "effectVersion": "4", "typescript": "5.9.2" },
  "sourceRevision": "git:9f1c04e",
  "configHash": "sha256-77c1aa",
  "pipeline": [
    { "stage": "extract", "status": "pass", "workflows": { "discovered": 17, "supported": 15 } },
    { "stage": "ir", "status": "pass" },
    { "stage": "gen", "status": "pass", "files": ["Generated/Payment.lean", "Generated/Database.lean", "Generated/Types.lean"] },
    { "stage": "build", "status": "pass", "toolchain": "leanprover/lean4:v4.24.0" },
    { "stage": "prove", "status": "pass", "obligations": { "total": 15, "discharged": 14, "assumed": 1, "failed": 0 } },
    { "stage": "policy", "status": "pass", "policies": { "criticalInvariants": "must-pass", "newUnverifiedCriticalCode": "fail", "warnings": "allow" } }
  ],
  "invariants": [
    {
      "id": "REQ-PAY-003",
      "name": "payment-idempotency",
      "description": "One payment ID cannot produce multiple successful charges.",
      "businessOwner": "payments-team",
      "sourceLocations": ["src/payment.ts:41-52"],
      "formalSpecification": "successfulChargeCount(paymentId) ≤ 1",
      "dependencies": ["Database", "PaymentGateway"],
      "assumptions": ["PaymentGateway.charge_at_most_once", "Database.commitRead"],
      "proofFile": "proof/Proof/PaymentIdempotency.lean",
      "status": "PROVEN",
      "lastVerifiedRevision": "git:9f1c04e"
    }
  ],
  "obligations": [
    { "id": "EL-PAY-001", "spec": "payment-idempotency", "classification": "critical", "status": "discharged", "proofRef": "Proof.Payment.EL_PAY_001_chargePayment_idempotency" }
  ],
  "summary": {
    "verifiedUnits": 15,
    "invariants": { "total": 1, "proven": 1, "unproven": 0, "conditional": 0, "excluded": 0 },
    "obligations": { "total": 15, "discharged": 14, "assumed": 1, "failed": 0, "waived": 0, "stale": 0 }
  },
  "modules": [
    { "path": "src/payment.ts", "classification": "FULLY_VERIFIABLE" },
    { "path": "src/ledger.ts", "classification": "FULLY_VERIFIABLE" },
    { "path": "src/legacy/reconcile.ts", "classification": "NOT_VERIFIABLE" }
  ],
  "boundaries": {
    "verified": ["src/**"],
    "contractBoundaries": ["Database", "PaymentGateway", "Clock", "Randomness", "Network"]
  },
  "assumptions": [
    { "service": "payment-gateway", "file": "proof/Contracts/PaymentGateway.lean", "version": 2, "hash": "sha256-3f9c1e", "pinnedBy": "a.dev@acme", "lastVerified": "2026-09-22T09:14:00Z" }
  ],
  "evidence": {
    "proofBuildLogDigest": "sha256-51b0e9",
    "toolVersions": { "effect-lean": "0.1.0", "lean": "v4.24.0", "ir": 1 },
    "configuration": "sha256-77c1aa (effect-lean.json)",
    "contractDefinitions": ["proof/Contracts/PaymentGateway.lean", "proof/Contracts/Database.lean"],
    "exclusions": [{ "workflow": "wf:legacy/reconcile", "reason": "EL1101 unsupported Effect operation", "classification": "experimental" }]
  }
}
```

This file is the URS→FR→DS→BDD→KPI→Evidence chain's evidence anchor: KPI gates (e.g. "zero unresolved critical obligations") read `invariants[].status`, `obligations[].status`, and the top-level `status`/`gate`/`summary` block; GDD scenarios replay `pipeline[]`; ALCOA+ properties hold via `pinnedBy`/`lastVerified`/hashes.

---

## 11. API Versioning and Stability Policy

| ID | Surface | Scheme | Stability commitment |
|---|---|---|---|
| API-VP-01 | `effect-lean` CLI | SemVer | Exit codes and `--json` outputs are stable within a major version. |
| API-VP-02 | `effect-lean.json` (`schemaVersion`) | Integer major | Minor additions are backward-compatible; unknown keys are errors under `schemaVersion: 1`. |
| API-VP-03 | Effect IR (`irVersion`) | Integer major, additive minor | Major bump requires a migration note + 12-month dual-accept window; codegen accepts `irVersion ≤ own major`. |
| API-VP-04 | Diagnostics (`diagnosticVersion`) | Integer major | Codes ELxxxx are never repurposed; retirement supersedes a code with a new code in a new family (integer-major scheme — there is no minor dimension; deprecation is announced in the release notes). |
| API-VP-05 | `@effect-lean/extractor` (npm) | SemVer | Types of §5.2 are the public contract; internals are not importable (`exports` map). |
| API-VP-06 | `Effect.Lean` library | Lean-toolchain-pinned | `Model`/`Spec`/`Contract`/`Tactic` APIs stable per minor; generated `Generated.*` names are deterministic per LB-003 (symbol + stable ordinal from source order, e.g. `charge_42`). |
| API-VP-07 | Contract manifest (`contractManifestVersion`) | Integer major | Hash algorithm changes bump major and force re-pin (recorded per ALCOA+). |
| API-VP-08 | Verification report (`reportVersion`) | Integer major | Consumers (CI, KPI gates) must ignore unknown fields (tolerant reader). |

Stability ladder for any named element: `experimental` → `stable` → `deprecated` (≥ 2 minor releases with migration hints in diagnostics) → `removed` (next major only). The extractor surface is additionally forward-compatible with the TS native port by construction (API-DD-02): no private checker APIs, symbol-identity-based matching only @.agents/074-anders-hejlsberg.md @.agents/075-ryan-cavanaugh.md.

---

## 12. Error Taxonomy

Families per §39; sub-codes are the codes actually emitted. Severity defaults may be raised by `verification.mode: "strict"` (API-CFG-06).

| ID | Code | Family | Default severity | Typical cause / remediation |
|---|---|---|---|---|
| API-ERR-01 | `EL1001` | Unsupported TS construct | error | Dynamic `import()` inside a workflow — hoist to module scope. |
| API-ERR-02 | `EL1002` | Unsupported TS construct | error | Class inheritance in a modeled type — use Schema structs or plain interfaces. |
| API-ERR-03 | `EL1003` | Unsupported TS construct | error | `any`/`unknown` crossing the verified boundary — tighten the type. |
| API-ERR-04 | `EL1101` | Unsupported Effect operation | warning | Combinator outside the subset (e.g. `Effect.fork`) — restructure, or mark the workflow unsupported (excluded; §10 `evidence.exclusions`). |
| API-ERR-05 | `EL1102` | Unsupported Effect operation | error | Fiber-based concurrency — outside `ir 1` semantics. |
| API-ERR-06 | `EL1201` | Ambiguous dependency | error | Two distinct `Context.Tag`s with the same display name — rename or alias. |
| API-ERR-07 | `EL1202` | Ambiguous dependency | error | Service resolved outside `Context` (e.g. captured global) — inject via the tag. |
| API-ERR-08 | `EL1301` | External behavior lacks contract | error (exit 4) | Service used but absent from `effectLean.contracts` — author + pin a contract. |
| API-ERR-09 | `EL1302` | External behavior lacks contract | error (exit 4) | Contract hash mismatch vs `contracts.json` — `effect-lean contract diff`, then re-pin with justification. |
| API-ERR-10 | `EL1303` | External behavior lacks contract | error (exit 4) | Contract pin invalid: version conflict across manifests — reconcile versions. |
| API-ERR-11 | `EL2001` | Generated model mismatch | error | `Generated/` older than IR — rerun `effect-lean check`. |
| API-ERR-12 | `EL2002` | Generated model mismatch | error | Stable-name collision (LB-003 ordinal clash) — file a toolchain bug; ordinal scheme must be total. |
| API-ERR-13 | `EL2003` | Generated model mismatch | error | Span remap failure (LB-004 violated) — IR node lacks a resolvable span. |
| API-ERR-14 | `EL3001` | Proof obligation unresolved | error (exit 2) | Critical must-pass obligation unresolved/sorry — prove, reclassify, or amend policy (§42). |
| API-ERR-15 | `EL3002` | Proof obligation unresolved | error (exit 2) | New unverified critical code (`newUnverifiedCriticalCode: fail`) — add spec + proof. |
| API-ERR-16 | `EL3003` | Proof obligation unresolved | error | Assumed obligation with no hash-pinned contract backing — pin the contract. |
| API-ERR-17 | `EL3004` | Proof obligation unresolved | warning | Waiver expired/invalid — renew or drop the waiver. |
| API-ERR-18 | `EL4001` | Non-deterministic generation | error | Unordered iteration reached emission — toolchain bug; output must be byte-stable (LB-002). |
| API-ERR-19 | `EL4002` | Non-deterministic generation | error | Unstable name ordinal — toolchain bug (LB-003). |
| API-ERR-20 | `EL5001` | Specification error | error | `effect_spec` parse failure — fix DSL syntax in `proof/Spec/`. |
| API-ERR-21 | `EL5002` | Specification error | error | Spec references unknown model symbol — align with `Generated.*` names. |
| API-ERR-22 | `EL5003` | Specification error | error | Invalid classification (§42 vocabulary only) — use critical/important/advisory/experimental. |
| API-ERR-23 | `EL5004` | Specification error | error | Duplicate invariant id — ids are unique per project. |
| API-ERR-24 | `EL6001` | Toolchain mismatch | error (exit 3) | Built Lean ≠ pinned toolchain — align `toolchain.lean` (LB-007). |
| API-ERR-25 | `EL6002` | Toolchain mismatch | error | IR/toolchain version skew — upgrade `@effect-lean/extractor` + codegen together. |
| API-ERR-26 | `EL7001` | Lean build/elaboration failure | error | A `proof/` file fails to parse or elaborate under the pinned toolchain (phase `build`) — fix the flagged span; generated files must build clean (LB-001). |

Every diagnostic renders through the §9.1 shape; exit-code mapping is §3.4. BDD scenarios for representative codes (EL3001 failing-then-passing, EL1302 stale pin) live in the BDD committee artifact and reference these IDs.

---

## 13. Lean Backend Requirement Mapping (LB-001..LB-008)

| ID | Requirement | API/design element satisfying it |
|---|---|---|
| API-LB-1 | LB-001: backend emits valid Lean source | Codegen targets one pinned parser; `check` stage `gen` fails (exit 1) if emitted files do not parse; API-LN-02 modules import only known-good library namespaces. |
| API-LB-2 | LB-002: deterministic generation | IR emission in sorted-id order under the zero-padded ordinal collation (§6.2); EL4001/EL4002 hard errors on nondeterminism (API-ERR-18/19); `configHash` + `sourceRevision` recorded in the report (API-RP-03/04). |
| API-LB-3 | LB-003: stable names | `Effect.Lean.Generated.<Module>.<Symbol>` + stable source-order ordinal (e.g. `charge_42`, §38); scheme fixed by API-VP-06; collisions are EL2002. |
| API-LB-4 | LB-004: source mappings survive generation | Node `meta` spans per the canonical meta rules — mandatory on definitions and every Call/GetService (§6.1); `@[effect_obligation … span …]` attributes in generated Lean; §9 `related[]` carries the full obligation→node→source chain. |
| API-LB-5 | LB-005: separately compilable | Import-direction table (API-LN-01..05): `Generated/` depends only on `Effect.Lean.*` + siblings; lake target `effect-lean:generated` builds in isolation. |
| API-LB-6 | LB-006: never overwrite human proof files | Codegen writes only `effectLean.output.directory` (API-CFG-10); human proofs live in `proof/Proof/` and bind to obligations via the registry (API-LN-OB1); `prove --scaffold` writes only into `proof/Proof/` (API-FL-13). |
| API-LB-7 | LB-007: pinned toolchain versions | `effectLean.toolchain.lean` (API-CFG-11) written by `init` (API-FL-02); mismatch → EL6001, exit 3. |
| API-LB-8 | LB-008: build output includes proof status | `check` prints the §40.3 table; `#effect_obligations` emits statuses (API-LN-OB2); `pipeline[]` + `obligations[]` in the report (API-RP-05/07) carry per-obligation status. |

---

## 14. Council Open Items

| ID | Question | Owner personas |
|---|---|---|
| API-OQ-01 | Exact Aesop rule-set spelling and default rule priorities for `effect_auto` (depends on vendored Aesop version). | Limperg @.agents/034-jannis-limperg.md |
| API-OQ-02 | Whether `effect_arith` ships polyrith-style external-solver certificates in v0.1 or defers to keep the TCB kernel-only. | Lewis @.agents/035-rob-lewis.md |
| API-OQ-03 | Ghost-ledger (`LedgerState`) vs. pure relational encoding for conservation invariants at scale. | Krebbers, Lattuada @.agents/043-robbert-krebbers.md @.agents/048-andrea-lattuada.md |
| API-OQ-04 | `effect_spec` DSL grammar freeze (§7.2 surface is prototype-grade by PRD §32 intent). | Leino, Denis @.agents/059-k-rustan-m-leino.md @.agents/053-xavier-denis.md |
| API-OQ-05 | Extractor transport for TS7 (`typescript-go`): same npm facade over a native host, or a wire protocol. | Hejlsberg, Cavanaugh @.agents/074-anders-hejlsberg.md @.agents/075-ryan-cavanaugh.md |
| API-OQ-06 | Schema-origin coverage: which Effect Schema kinds are model-generating in v0.1 vs EL1003 fallback. | Brown, Arnaldi @.agents/082-max-brown.md @.agents/080-michael-arnaldi.md |
| API-OQ-07 | Diagnostics i18n and hint copy guidelines (hint text is KPI-gated quality surface). | Flatt, Astrauskas @.agents/099-matthew-flatt.md @.agents/051-vytautas-astrauskas.md |

---

## 15. Acceptance Criteria (URS linkage)

| URS | Acceptance criterion on this artifact's surfaces |
|---|---|
| GXP-URS-01 | The §7 proof chain is machine-checkable end to end: the model layer (§7.1) declares every symbol the obligation property (§7.3), contract axioms (§7.4), and human proof (§7.6) use; EL-PAY-001 discharges to kernel-checked `omega` arithmetic over pinned contract lemmas. |
| GXP-URS-04 | Ordinary-development integration holds: stable CI exit codes (§3.4 — one exit code per §12 family), machine-readable `--json` surfaces (§9–§10), byte-stable deterministic generation (§6.2 collation, LB-002), and IDE-usable diagnostics (§9). |
| GXP-URS-06 | `el-report/1` (§10) states project, revisions, tool/Effect/TypeScript/Lean versions, and per-invariant status over the controlled vocabulary {PROVEN, UNPROVEN, CONDITIONAL, EXCLUDED} with its derivation from `Obligation.Status`, plus §58-style roll-up counters and per-module classification. |
| GXP-URS-09 | `effectLean.boundaries` (§4) declares the verified and contract boundaries; discovery is driven by `entrypoints` while verification scope is `boundaries.verified` (§5); the report keeps proved `invariants[]` separate from hash-pinned `assumptions[]`. |
| GXP-URS-12 | A PROVEN invariant that regresses to UNPROVEN fails the policy gate: `check` exits 2 (API-XC-03), the obligation reads `stale`/`failed` → status `UNPROVEN` in `el-report/1`, and `gate: "block"` blocks CI consumption. |
