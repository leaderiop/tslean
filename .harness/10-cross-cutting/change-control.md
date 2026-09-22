# 10 — Change Control

> **Document ID:** HARNESS-10-CC · **Version:** 0.1 · **Date:** 2026-09-22 · **Status:** Baseline · **Upstream:** EL-COUNCIL-07-SPECS

## 1. Purpose and inputs

This document is the record of how decisions and documents change. It is cross-cutting because every stage of the loop (`../00-process-model/README.md`) mutates normative artifacts — URS rows, behaviors, invariants, ADRs, feature files, proofs — and every mutation owes the same debt: a dated record of what changed, what defect or decision motivated it, who approved it, and which gates proved the change safe. Four record systems exist and must never be conflated:

| Record | Owns | Home | NOT for |
|---|---|---|---|
| **CCR-EL-NNN** (change control record) | Normative history of `spec/` documents — one dated narrative row per change | `spec/README.md` Document History register (SPD-C6) | Package version bumps, code-only PRs |
| **ADR status** (`spec/decisions/index.yaml`) | Decision lifecycle: Proposed → Accepted, narrowing chains, supersession | Per-ADR `Status:` line **and** `index.yaml` (SPD-I4) | Doc prose edits that decide nothing |
| **GXP-CAPA-<year>-<seq4>** | Defect-driven change: deviation → root cause → corrective/preventive action → effectiveness check | `evidence/capa/` YAML records (artifact 06 §7, §11) | Planned feature work |
| **Changesets** (`.changeset/*.md`) | Package version bumps for published public behavior | `.changeset/` (adopted at DP-2 per artifact 07 OP-5) | Normative doc history — CCR territory |

Inputs (all read 2026-09-22):

| Source | What it contributes |
|---|---|
| `../qadi/spec/README.md` (Document history, lines 221–340) | The CCR register: shape, coverage script, forensic-log narratives, backfill archaeology |
| `../qadi/spec/scripts/verify-traceability.sh` (check 7, lines 243–296) | Register-coverage enforcement with `KNOWN_SKIPS`/`KNOWN_GAPS` budgets |
| `../qadi/spec/decisions/index.yaml` + decisions `016`/`056`, `024`/`054`, `059`/`074` | ADR statuses, narrowing chains recorded in both directions |
| `../qadi/CONTRIBUTING.md` (changeset section) + ADR-QD-038 | The changeset/CCR separation |
| `../hex-di/docs/decisions/README.md` + `index.md` | Generated ADR index, "never hand-edit", superseded-status rule |
| Artifact 06 §7–8 (`EL-COUNCIL-06`), artifact 07 SPD-C5/C6/G3/P7/I2 | CAPA workflow; the change pipeline; append-only and register rules |
| PRD §111–§117 | Governance triggers, impact analysis, review flags, spec/contract integrity |
| @.agents/098-david-l-parnas.md, @.agents/090-john-rushby.md | Honest history (rational-process retro-fit); proportionality of ceremony |

## 2. Practices

### CC-P1: Every normative change opens one dated narrative CCR row

**Grounding.** Any edit to a `spec/` document's normative content opens a CCR-EL record: one row in `spec/README.md`'s Document History register, dated, carrying a one-paragraph narrative of what changed and what defect or decision motivated it (SPD-C6). Trivial typo fixes may batch into a sweep CCR. The register is a three-column table, nothing more — and that is the point: the barrier to recording history is zero.

**Mechanism.** The register opens with exactly this shape (qadi `spec/README.md` lines 221–225, verbatim):

```markdown
## Document history

| CCR | Date | Change |
| --- | ---- | ------ |
| CCR-QD-001 | 2026-07-25 | Initial specification |
| CCR-QD-002 | 2026-07-25 | Glossary, user requirements and roadmap |
```

Every document that changed cites the CCR in its own Document Control `Change History` (SPD-T1); `check-ccr` (§3) fails any citation absent from the register, and any register row nothing cites. Rows are appended chronologically — most recent last in qadi's ordering — and never edited after landing; a correction to a past row is a new CCR that cites the old one.

**Precedent.** qadi's register runs 122+ rows across eight weeks without a format change, from `CCR-QD-001 | 2026-07-25 | Initial specification` to sweep rows like `CCR-QD-114 | 2026-09-07 | Relationship-resolver denial wording sweep (issue 45), seven documents corrected in one pass`. The cost of NOT enforcing coverage is recorded in the register itself: an aside before the CCR-QD-083 block reads — "CCR-QD-083–109 backfilled below, the register having recorded nothing since CCR-QD-082 while twenty-seven were in use across `invariants.md`, `overview.md`, `traceability.md`, `urs.md`, `glossary.md`, `roadmap.md`, `process/definitions-of-done.md`, `behaviors/06-services.md`, `behaviors/33-audit-pipeline.md`, `behaviors/31-predicate-compilation.md`, `decisions/056`–`059` and `scripts/check-house-style.mjs` — the same gap CCR-QD-052 recorded once already for CCR-QD-041–051, this time twice as wide and undiscovered for longer." It happened **twice** before the check existed; the Rev 1.63 Change History records the second backfill (CCR-QD-112–117, CCR-QD-119–122) in the same words ("had fallen behind **again**").

The register lives in `spec/README.md` — the master index (SPD-A1) — so the change record is the first document a contributor or auditor opens, not an archive they must know to look for. Row length gradates with stakes, and both ends are visible in qadi: `CCR-QD-051` is one line ("Roadmap Rev 1.25 — the two new merge gates (`madge`, `tstyche`) and changesets recorded; gate table updated (ADR-QD-037, ADR-QD-038)"), while the devtools increments run to full paragraphs. What never varies is the vocabulary: every row names the artifacts that landed — `BEH-QD-nnn`, `INV-QD-nnn`, `ADR-QD-nnn`, `URS-QD-nnn`, `@REQ-QD-nnn`, and the touched documents' revision numbers — which is what lets a reader walk from any row into the traceability chain (`../10-cross-cutting/traceability.md`) instead of trusting the prose.

### CC-P2: The register is a forensic log — write the defect, not the diff

**Grounding.** "One dated narrative row per normative change" (SPD-C6) means narrative: qadi's register "reads like a forensic log — fail-opens, drift audits, mutation sweeps — because that narrative is what makes the history auditable" (artifact 07 §6, SPD-C6). A row that says "updated spec" is an audit dead end. A row that names the defect, its mechanism, what closed it, and the revision numbers of every touched document is evidence (ALCOA+ accurate/complete, artifact 06 §3; `../10-cross-cutting/evidence-gxp.md`).

**Mechanism.** A CCR narrative answers four questions in one paragraph: what was wrong (with the mechanism, not just the symptom), how it was found (gate, audit, issue), what closed it (IDs of BEH/INV/ADR/REQ landing, doc revisions), and what honest residual remains. Real rows, quoted:

> **CCR-QD-052 (client-seed authorization bypass).** "**A client-side authorization bypass closed.** A server-rendered decision was seeded straight into the decision atom, where `AtomRegistry` marks the node `preserveInitialValueOnBuild` and, on the first build, keeps the seed and discards what the read returned. … Every policy needing no resolver evaluates synchronously and `AttributeResolverNone` is the shipped default, so the common case was: the server sends an allow, the client decides **deny**, and the denial is thrown away for the life of the page. BEH-QD-151, INV-QD-028, ADR-QD-039 (amending ADR-QD-028)…"

> **CCR-QD-057 (production-readiness sweep).** "**Production-readiness sweep: five claims the library made that were not true.** (1) `.changeset/config.json` said `access: "restricted"`, so the first `pnpm publish` of a scoped package would have failed with 402 — nothing had ever run, and gate 11 packs a tarball without touching registry access, so no gate could catch it."

> **CCR-QD-058/059 (fail-opens and the missing normative layer).** 058: "**An audit of `@qadi/http` found two fail-opens, both in `@qadi/core`.** Neither was visible from the HTTP package and no gate caught either; both were reproduced before being fixed." 059: "**The HTTP boundary made fail-closed, and the behaviour document `@qadi/http` never had.** The package shipped under ADR-QD-036 with **no `spec/behaviors/` entry, no BEH-QD identifiers and no traceability rows** — it entered the chain at the Decision link, so nothing normative sat between the ADR's prose and the code."

> **CCR-QD-075 (described-but-unexecuted gates).** "**Two gates for the documents nothing checked, and the registry of gates turned out to be one of them.** … Nothing gated prose there and nothing could have: the spec gates verify indexes, cross-references and links, and gate 13 reads `spec/overview.md` and does not reach that folder." Artifact 07 §1 renders the lesson this row encodes: "a gate that is described but not executed is worse than no gate, because it is quoted as evidence."

> **CCR-QD-109 (publish-status drift).** "`process/definitions-of-done.md` gains a publish-status documentation gate, appended as **step 24** — closing a drift an adoption audit found across `README.md`, `CONTRIBUTING.md`, `spec/roadmap.md` and `apps/website/PRODUCT.md` after the `0.4.0` version bump, where publish status and package counts had gone stale against the real release."

> **CCR-QD-035 (the CI that did not exist).** "**Documentation drift swept repo-wide, beyond what gate 9 covers.** **Six documents claimed runnable examples were "type-checked in CI" and there is no CI** — AGENTS.md, urs.md, spec/README.md and three model documents; all now name the merge gate that actually runs them."

> **CCR-QD-066 (drift caught by reading, not by a gate).** "**Drift created by CCR-QD-065, and caught by reading rather than by a gate.** Building the transport made four statements in `spec/devtools-spec/` false — … All four were true when written and none of them were after. **Nothing caught it**: that folder carries no BEH identifiers, so gates 10 and 11 do not see it — which is precisely the shape of the defect CCR-QD-035 recorded when six documents claimed CI existed and none did."

> **CCR-QD-034 (the gate built from drift).** "`scripts/check-api-surface.mjs` added as **merge gate 9**: every export of every public package must be named in `spec/overview.md`, every name in its API tables must be a real export … Built because that document drifted **twice** — CCR-QD-025 fixed it, and six commits later it was missing ten exports and the whole `@qadi/promise` package."

Six narratives, six defect classes a change-control system actually faces: a security bypass (052), a config claim nothing had ever exercised (057), a fail-open pair plus a missing normative layer (058/059), an unexecuted gate (075), process prose asserting phantom infrastructure (035), and drift introduced by an otherwise-correct change (066). A register that only recorded "what changed" would show none of these; the narrative is where the failure archaeology lives.

The four questions and where each quoted row answers them:

| Question | Exemplified by |
|---|---|
| What was wrong, mechanically | CCR-QD-052: the seed is kept and the read discarded (`preserveInitialValueOnBuild`), so synchronous evaluations — the default case — publish nothing |
| How it was found | CCR-QD-057: "nothing had ever run, and gate 11 packs a tarball without touching registry access, so no gate could catch it"; CCR-QD-066: caught "by reading rather than by a gate" — saying so honestly |
| What closed it | CCR-QD-034: the gate script, its step number, and the three checks it performs |
| Honest residual | CCR-QD-075: the new "Claims of absence" table names what is still not covered and why |

**Precedent.** Note what the 052→056 pair shows about narrative quality paying forward: CCR-QD-056 opens "**A superseded seed is announced.** CCR-QD-052 made the client's answer win, **silently** — so a client wired differently from the server produced a guarded control that renders on first paint and vanishes on hydration, on every page, with nothing naming the cause: a configuration error presenting as a rendering glitch." The later row could name its predecessor's omission precisely *because* the predecessor's narrative was complete enough to be wrong in a describable way.

### CC-P3: ADR lifecycle — Proposed → Accepted on landing; narrowing chains run both directions; superseding updates the original

**Grounding.** An ADR is `Proposed` when written, before implementation, and **may not be cited as evidence of behavior** (SPD-T5, qadi rule). It becomes `Accepted` only when the capability exists with behavior, invariant, and scenario landed together — `../00-process-model/README.md` MODEL-D1 reads qadi's lifecycle exactly this way. Qualified variants are stated in the Status line itself, never in prose elsewhere. qadi encodes every status in `spec/decisions/index.yaml`, whose `status:` field is authoritative (SPD-I4).

**Mechanism.** The three status shapes, all from qadi's `decisions/index.yaml`:

| Shape | Real entries |
|---|---|
| Plain | `ADR-QD-001 "Effect v4 as the effect system" — Accepted` |
| Qualified (deferral) | `ADR-QD-049 "The second shell is a CLI" — Accepted — implementation deferred` |
| Narrowing chain, both directions | `ADR-QD-024 — Accepted — narrowed by ADR-QD-054` ⟷ `ADR-QD-054 — Accepted — narrows ADR-QD-024`; `ADR-QD-016 — narrowed by ADR-QD-056` ⟷ `ADR-QD-056 — narrows ADR-QD-016`; `ADR-QD-008 — narrowed by ADR-QD-060/ADR-QD-072` |

The Proposed→Accepted transition is itself a CCR event. qadi's register shows the pair: `CCR-QD-011 | … | ADR-QD-018 decides the action dimension (E1); first *Proposed* decision in the set` → `CCR-QD-012 | … | Action dimension built: …; ADR-QD-018 Accepted`. Narrowing is scoped, not wholesale: ADR-QD-054's body states "This ADR narrows exactly the Dialect clause; Trace is untouched", and ADR-QD-056's title says plainly what it does — "`@qadi/audit`: a companion package narrows ADR-QD-016".

The narrowed ADR restates the split in its own words so no reader needs the descendant to understand the parent — ADR-QD-024 (predicate output), on being narrowed by ADR-QD-054: "The split is that `toPredicate` narrows the page and `decide` + `project` judges the columns on it." Both files carry the status line; `index.yaml` mirrors it; `check-registries` (§3) holds the three locations equal.

Reversal is a new ADR, never an edit to the old one: CCR-QD-030 records "`join` and `meet` shipped on `SecurityLabel`; … ADR-QD-029 Accepted, **reversing ADR-QD-021's decline** on MOD-QD-029's own unanswered argument" — ADR-QD-021 still says what it said; the new decision carries the counter-argument. Status nuance can be earned mid-life, and the register says how: CCR-QD-031 — a decision "Left *Under consideration* by being built **because of** its objection". The ADR body itself follows SPD-T5: the title **is** the decision sentence (hex-di ADR-GD-012 pattern, e.g. "A cache stores the trace, not the decision, and the key is the security boundary"); `## Alternatives considered` gives each rejected alternative with the reason it lost — ADR-QD-036's rejection of "annotate-and-forget" is the one CCR-QD-059 quotes when the rejected alternative ships anyway.

hex-di's contributing workflow (docs/decisions/README.md) is the mechanical checklist, adopted as the definition of a complete ADR change: (1) create the file in the owning scope's decisions directory; (2) standard format — frontmatter `id`, `title`, `status` (Accepted / Proposed / Superseded), `date`, body with Context, Decision, Consequences; (3) number sequentially, never reuse; (4) regenerate the index; (5) "Never hand-edit `docs/decisions/index.md` — it is auto-generated and will be overwritten."

**Precedent (hex-di, the other half).** `docs/decisions/index.md` opens "> Auto-generated by `scripts/generate-adr-index.sh`. Do not edit manually." — the index cannot drift because hands never touch it. The contributing rules fix statuses to three values (`Accepted / Proposed / Superseded`) and end with the supersession rule: "When an ADR is superseded, update the original's status to `Superseded by NNN` and link to the replacement." Adopted: effect-lean keeps a hand-maintained `index.yaml` (it feeds `check-registries`, so hand-editing it is *checked* editing) and inherits the supersession duty — a superseding ADR that leaves the original's status untouched fails the registry check.

### CC-P4: One change pipeline, tier-proportional — routing table decides records and approvals

**Grounding.** Artifact 06 §8: every change to sources, specs, contracts, policies, or the toolchain passes one controlled pipeline — impact analysis (§112) → review triage with mandatory flags (§115) → policy evaluation by §42 tier → approval routing → evidence commit → KPI feed. Rushby's discipline (@.agents/090-john-rushby.md): the GxP layer "adds approval routing, not extra ceremonies" — disappearing formal methods; a doc-only change must not pay proof-change costs (SPD-P6: ceremony scales with §42 tier, "never with the author's enthusiasm").

**Mechanism.** The §115 flags are mandatory PR metadata, enforced by template + CODEOWNERS (SPD-G3):

```text
Specification changed: YES/NO
Contract changed: YES/NO
Proof changed: YES/NO
Generated model changed: YES/NO
```

The PR verification summary states `N proofs unaffected / M regenerated / K failed` (§112; §113 renders it as a review comment) — the machine-computed counterpart to the human flags.

Impact analysis is §112's closure over the extraction graph, not a vibe (its PRD example, quoted):

```text
payment.ts modified
        ↓
affected IR nodes
        ↓
affected theorem dependencies
        ↓
proofs rechecked
```

A failing PR surfaces the source-level reason (§113) — the GxP layer adds no ceremony to the fix loop (§114: edit → `effect-lean check` → read source-level error → edit → commit):

```text
FAILED

PaymentIdempotency is no longer proven.

Source:
src/payment.ts:42

Reason:
The current implementation can perform gateway.charge
before verifying whether the payment already exists.
```

**Routing table** (what changed → required records → required approvals → gates):

| What changed | Required records | Required approvals | Gates that must pass |
|---|---|---|---|
| Code only, no spec/contract surface | PR verification summary (§112/§113) | Standard review | `pnpm check` incl. proof/KPI CI gates (KPI-C1..C5) |
| Doc prose, non-normative (typo sweep) | One sweep CCR row (SPD-C6) | Standard review | `check-ccr`, `check-links` |
| Normative `spec/` edit (behaviors/invariants/URS) | CCR row + Document Control Change History + RTM row (`../10-cross-cutting/traceability.md`) | Spec-approver (CODEOWNERS) | `check-ccr`, `check-traceability`, `check-doc-examples`, `check-api-surface` |
| Spec change on `critical` (§42) | Above + spec-approval record (GXP-AT-09) | **Dual approval** (GXP-AT-09) | Above + GXP-FI-02 inspection; spec-weakening ⇒ CAPA (CC-P5) |
| Contract change (§117) | Contract change record (GXP-AT-10) + CCR | Dual approval | Dependent proofs re-verified against the new major version — never silently valid (GXP-AT-10) |
| ADR filed (`Proposed`) | ADR file + `index.yaml` entry | Spec-approver | `check-registries` (status mirrors disk) |
| ADR `Accepted` / narrowed / superseded | Status flip in file **and** `index.yaml`, both directions + CCR row | Spec-approver | `check-registries`; Accepted requires landed BEH+INV+scenario (SPD-T5) |
| Merge gate added | DoD-table row + CCR (SPD-C5: append, never insert) | Spec-approver + QA | `check-dod-table` meta-gate |
| Published package public behavior | Changeset file (+ CCR if normative docs moved) | Standard review | Changeset status deliberately **not** a merge gate (ADR-QD-038); publish-status prose gate at DP-2 (CC-P6) |
| Toolchain / Effect / TS version bump | Change-control item with qualification hooks | QA + spec-approver | GXP-SQ-01..04; tool-release scope KPI-C5 |
| §111 governance event (requirement, contract, Effect version, boundary) | Trigger-based re-review, itself a CCR (SPD-G6) | Per re-review findings | Per re-review findings |

**Precedent.** qadi lived the cheap end of this table for its whole life: one gate (`pnpm check`), one CI workflow running it and nothing else (CCR-QD-036: "A workflow enumerating its own steps would be a second definition of 'done' and would drift from `definitions-of-done.md`"), and records only where normative truth moved. Heavyweight routing exists only for the rows that deserve it.

**The KPI feed closes the loop.** Artifact 06 §8's last node ("KPI/update feed: regression counts, maintenance cost, coverage") lands in the measurement system (`../10-cross-cutting/measurement.md`): spec-flagged PR ratio + spec-weakening CAPA count ("Weakening CAPAs > 0 ⇒ GXP-FM-10 review at phase gate"); doc-drift defects caught by gates per month ("0 catches over a quarter ⇒ gates mis-targeted ⇒ review checkers"); KPI-15 proof churn (r2 ≤ 1.0 steady-state) and KPI-05 proof-maintenance hours as the cost side of every accepted change. Change control without this feed optimizes for gate-passing; with it, the register's weight is itself measured (artifact 07 §12, SPD-P10).

### CC-P5: CAPA is change control for defects

**Grounding.** Artifact 06 §7: triggers are CI failure under policy, proof regression PROVEN→UNPROVEN (the regression *is* a deviation record, auto-opened), inspection defects, qualification failures, audit findings. Corrective action runs **through** the CC-P4 pipeline ("critical spec change needs dual approval, GXP-AT-09"); preventive action updates the checklist/inspection/policy; closure needs an effectiveness check — "N consecutive clean CI runs incl. the guarded invariants across M merged PRs" — and an e-signed record with committed evidence.

**Mechanism.** One YAML record per deviation (artifact 06 §7 format): `trigger`, `classification` (§42 tier), `transition` (§82 evidence), `containment` (merge blocked, claims quarantined), `impactAssessment` (§112 closure: affected IR nodes, theorem dependencies), `rootCause.category` — one of `implementation-defect | tool-defect | spec-weakening | contract-drift | dependency-change` — `correctiveAction.changeControl` (the PR), `preventiveAction`, `effectivenessCheck`, `closure` (signed, evidence-linked). Two hard rules ride along: a PROVEN→UNPROVEN transition on a `critical` invariant "can never be closed by policy edits" — only implementation-fix + kernel re-acceptance, or a spec change processed as a spec-approval event *with its own CAPA*; and a spec-weakening root cause links the CAPA to the CCR that recorded the weakened claim, in both directions (GXP-FM-10's "spec weakening" risk, SPD-G3).

**Precedent.** qadi's CCR-QD-052→056 chain is a CAPA-shaped narrative without the YAML: bypass found (052), corrective landed, then 056 records the preventive lesson — the fix had been silent, so the mismatch is now announced — the exact corrective→preventive arc artifact 06 §7 formalizes. The failure modes the CAPA classes name are not hypothetical: "tool-defect" = CCR-QD-058's two fail-opens no gate caught; "spec drift" = CCR-QD-066, "Drift created by CCR-QD-065 … caught by reading rather than by a gate".

Intake branches before containment: a planned deviation with no GxP impact is recorded with rationale and QA-signed closed — no ceremony beyond the record (artifact 06 §7 first decision node). Everything else gets containment first (merge blocked, claims quarantined — §82), *then* investigation: root cause is classified only after the Fagan inspection of the touched spec/proof or the extractor repro says what broke. The record format's `effectivenessCheck` numbers (`cleanRuns: 10`, `mergedPrs: 5` in the seed example) make closure a measurement, not a mood; an ineffective check re-enters impact assessment, and the loop is drawn that way in artifact 06 §7's own diagram.

### CC-P6: Changesets version packages; CCR records normative history — never conflate

**Grounding.** qadi ADR-QD-038's title is the whole rule: "Changesets track versioned releases; publishing itself still doesn't run anywhere." CCR-QD-049 records the adoption: "A version bump per publishable package, with `access: restricted` and no ignore list. Publishing itself still runs nowhere: the repository has no release workflow, and `changeset status` is deliberately **not** a merge gate, so `pnpm check` remains the whole definition of done." Artifact 07 OP-5 adopts the split: effect-lean introduces changesets when releases begin; until then CCR-EL is the only change record.

**Mechanism.** From `../qadi/CONTRIBUTING.md`: "**Add a changeset alongside any change to a published package's public behavior** — `pnpm changeset`, answer its prompts (bump type, one-line summary), commit the generated `.changeset/*.md` file with your change. Not every change needs one: a doc fix or an internal refactor with no public surface change does not." All packages ride one `fixed` group (a release bumps all nine together); `pnpm exec changeset status` is run before version/publish to preview what would happen. The honest counterweight: because nothing gates publishing, prose about publish status *is* gated — `scripts/check-publish-status.mjs` is merge gate 24 (CCR-QD-109), keeping README/CONTRIBUTING/roadmap claims equal to the registry's reality.

**Precedent.** The separation pays twice: CCR-QD-057 found `.changeset/config.json` claiming `access: "restricted"` that would have failed the first publish with 402 — "nothing had ever run, and gate 11 packs a tarball without touching registry access, so no gate could catch it" — a config defect in the *versioning* system, recorded in the *history* system, each doing its own job.

### CC-P7: Append-only discipline — gates append, corrections land as asides, history never rewrites

**Grounding.** Three rules, one principle (nothing that was evidence may be quietly un-made):

| Rule | Statement | Source |
|---|---|---|
| Gate numbering | New gates are **appended**; numbers are stable anchors cited across docs. Insertion renumbers and is a CCR event updating every citation | SPD-C5 |
| Corrected, never silently rewritten | Corrections land as dated `> Corrected (CCR-EL-nnn).` asides recording what the doc previously got wrong and why, exactly where the wrong claim stood; Git keeps the rest | SPD-P7 |
| Immutable audit trail | Force-push and history rewrite blocked on protected branches; the audit trail "does not obscure previous values" | GXP-AT-01 |

**Mechanism.** Append-only extends to the identity budgets: `KNOWN_SKIPS`/`KNOWN_GAPS` in the verify script fail **in both directions** — an undeclared gap fails, and so does a stale budget entry (SPD-I2); a withdrawn requirement keeps its ID marked `Withdrawn`, never reused (SPD-P4). When insertion is genuinely unavoidable, the cost is recorded: CCR-QD-108 — "`process/definitions-of-done.md` gains **step 21**, mutation testing for `@qadi/http` (ADR-QD-036) — inserted ahead of the two website steps because `mutation` runs earlier than they do in `pnpm check`'s actual chain, renumbering the former steps 21/22 to 22/23" — and the roadmap's gate-count claim needed a same-day correction, which is precisely the citation-update cascade SPD-C5 predicts.

Gate *references* get the same care as gate numbers: CCR-QD-111 hardened `check-dod-table.mjs` to match plural forms ("steps 17–20", not only "step 11") after a naive extension "first flagged 15 false positives on genuine family-of-steps prose ('steps 1–20 kept their numbers')" — ranges now need one member named, single-number references keep all-or-nothing. The registry of gates is itself under the append-only rule: qadi's step-11 gate exists because CCR-QD-075 found "the registry of gates turned out to be one of" the documents nothing checked.

**Precedent.** qadi's correction sweep CCR-QD-114 touched seven documents in one pass — the asides say what each document previously claimed and why it was wrong (SPD-P7 cites `behaviors/06-services.md` as the exemplar). And corrections can overturn settled history: CCR-QD-112 corrected `Eq`/`Neq` absent-operand behavior, "superseding an 'accepted as-is' call from commit `dab09bc` that Rev 1.2 had never reflected" — the record names the commit it overturns instead of pretending the old call never happened. This is Parnas's "A Rational Design Process: How and Why to Fake It" discipline (@.agents/098-david-l-parnas.md): the process was not linear, and the documents must be accurate *now* without pretending it was — the honest retro-fit is an aside, not a rewrite.

### CC-P8: Citation integrity — every Change History entry resolves, in both directions

**Grounding.** Every Document Control `Change History` entry cites a CCR number; `check-ccr` fails any citation absent from the register (SPD-T1, SPD-C1 #9). Revision and Effective Date must match the latest history entry — "qadi's glossary drifted exactly here — CCR-QD-043" (artifact 07 §5). The citation web is bidirectional by construction: doc → register (every cited id registered) and register → repo (every registered id actually cited somewhere, or explicitly budgeted).

**Mechanism.** qadi's verify check 7 is the reference implementation. Its own comment is the requirements doc:

> "Every CCR-QD-NNN cited anywhere under spec/ or AGENTS.md appears in spec/README.md's 'Document history' register … The register is this project's own change-control log, and it had already fallen behind 'again' once before this check existed. … KNOWN_SKIPS are ids explicitly recorded as never used at all — a numbering skip, not a missing backfill (CCR-QD-118 …) — so citing one in that explanatory prose must not itself demand a row."

Implementation shape: collect every `CCR-QD-\d+` citation in `spec/` + AGENTS.md; collect every id tabled under `## Document history`; diff; compare against `KNOWN_SKIPS="118"` (never used) and `KNOWN_GAPS` (cited but not yet backfilled, exact closed list); verdict FAIL reads "drift from KNOWN_GAPS (backfill the register or update the script's list)". The same honesty rule applies to process claims: CCR-QD-035 swept six documents that claimed examples were "type-checked in CI" when **no CI existed** — every process claim in docs must name the gate that actually runs it, and `check-dod-table` keeps the DoD table equal to the real `pnpm check` chain so such a claim cannot silently rot again.

Both-directions has a second face: claims of *absence*. CCR-QD-075's fix registers "each claim of absence … in a 'Claims of absence' table with the reason it still holds, failing **in both directions**" — so a stale "X is not built" row fails the gate exactly as hard as a false "X is built". The Revision/Effective-Date half of the practice is artifact 07 §5's rendering of qadi CCR-QD-043: the glossary's header claimed a revision its Change History did not support, so the template rule "Revision and Effective Date must match the latest history entry" exists because the mismatch shipped once.

**Precedent.** The check earned its keep before it shipped: "CCR-QD-152 was found freshly missing while this check was being written, and is fixed alongside it rather than left for the gate to catch on its first run" (verify-traceability.sh check 7 comment). Gates get added when the artifact they protect exists and has already drifted — `check-api-surface` was built only after `spec/overview.md` drifted twice (CCR-QD-034: built, fixed, and six commits later missing ten exports and a whole package).

## 3. Machine enforcement

All checks compose into `pnpm check` (SPD-C2 — one gate, CI runs it and nothing else). Full checker inventory: `../20-appendices/checker-catalog.md`.

Ordering discipline (SPD-C1): millisecond-cheap doc gates run before slow suites, so a drifted document fails before anything expensive starts. `check-ccr` is among the cheap ones and is `--strict` in merge context (SKIP must fail) while defaulting lenient locally (SPD-C4) — the register check must never be the reason a local iteration loop hurts, and must never be skippable at the merge gate. Every checker prints a PASS/FAIL/SKIP table so the gate log itself is evidence (ALCOA+ attributable/contemporaneous, `../10-cross-cutting/evidence-gxp.md`).

| Check | Invariant enforced | Precedent |
|---|---|---|
| `check-ccr.mjs` (SPD-C1 #9) | Every CCR-EL cited anywhere appears in the `spec/README.md` register, and vice versa; `KNOWN_SKIPS`/`KNOWN_GAPS` budgets fail in both directions; a stale budget entry is a failure like an undeclared gap | qadi verify-traceability.sh check 7 (`KNOWN_SKIPS="118"`, exact `KNOWN_GAPS` list, "drift from KNOWN_GAPS" FAIL verdict) |
| `check-registries.mjs` (SPD-C1 #1) | `decisions/index.yaml` `status:` field equals each ADR file's Status line; file-on-disk ↔ registry equality both ways; superseded ADRs link forward | qadi `decisions/index.yaml` (status shapes, §CC-P3); hex-di generated-index "Do not edit manually" discipline, enforced here by checking instead of generating |
| PR template + CODEOWNERS (SPD-G3) | §115 flags present; diff under `spec/behaviors|invariants|urs` requires spec-approver review; `critical` spec diff requires second approval before merge — unapproved ⇒ gate fails | GXP-AT-05 (access control), GXP-AT-09 (critical spec approval) |
| Branch protection | No force-push, no history rewrite on protected branches | GXP-AT-01 |
| `check-dod-table.mjs` (SPD-C1 #7) | DoD table equals the actual `pnpm check` chain; gate numbers referenced in prose (incl. ranges) resolve | qadi CCR-QD-075 (gate for the gate registry), CCR-QD-111 (plural-form reference matching) |
| CAPA↔CCR cross-link lint (new, scoped) | A CAPA with `rootCause.category: spec-weakening` names its CCR; a CCR marked as CAPA-corrective names its `GXP-CAPA-*` id | Artifact 06 §7 + GXP-FM-10; KPI feed "spec-weakening CAPAs > 0 ⇒ GXP-FM-10 review" (artifact 07 §12) |
| Publish-status prose gate (at DP-2) | Publish-status claims in README/CONTRIBUTING/roadmap match registry reality | qadi `check-publish-status.mjs` gate 24 (CCR-QD-109) |
| `check-prd-anchors.mjs` (SPD-C1 #10) | Every `PRD §n` citation resolves to exactly one body-numbered heading — change records citing §111–117 cannot rot | Artifact 07 SPD-C8 |

## 4. Artifacts produced

| Artifact | Trigger | Home | Consumed by |
|---|---|---|---|
| CCR-EL-NNN row | Any normative `spec/` edit | `spec/README.md` Document History | Every doc's Change History; auditors; `check-ccr` |
| Document Control Change History entry | Same commit as the change (ALCOA+ contemporaneous, SPD-G4) | Doc header blockquote | `check-ccr`; readers establishing revision |
| ADR status change (Proposed/Accepted/narrowed/superseded) | Decision lifecycle event | ADR file `Status:` + `decisions/index.yaml` | `check-registries`; `../01-idea/README.md` decision seeding |
| `GXP-CAPA-<year>-<seq4>` YAML | Deviation trigger (artifact 06 §7) | `evidence/capa/` | Effectiveness check; KPI spec-weakening feed |
| Spec-approval record | `critical` spec change | Evidence pack (GXP-AT-09) | §58 report; phase-exit gate pack |
| Changeset `.md` | Public behavior change to a published package (DP-2+) | `.changeset/` | `changeset version`/`publish`; never the CCR register |
| PR verification summary | Every PR (§112/§113) | PR description | Reviewer; KPI-15/KPI-25 feeds (`../10-cross-cutting/measurement.md`) |
| Trigger-based re-review record | §111 event (SPD-G6) | CCR row + review notes | `../06-docs-writing/README.md` accuracy-at-review-time rule |

## 5. Failure modes

| Failure | Real precedent | Preventing practice |
|---|---|---|
| Register falls behind citations — 27 ids in use, register silent for weeks | qadi backfill aside: "the register having recorded nothing since CCR-QD-082 while twenty-seven were in use"; second backfill at Rev 1.63 ("had fallen behind **again**") | CC-P1 + `check-ccr` bidirectional coverage (CC-P8) |
| Normative change lands with no narrative — later work can't say what moved | CCR-QD-056: CCR-QD-052 "made the client's answer win, **silently**", the mismatch unnamed until a second defect surfaced it | CC-P2 narrative requirements |
| Gate described in docs but never executed — quoted as evidence | CCR-QD-075: "Two gates for the documents nothing checked, and the registry of gates turned out to be one of them" | CC-P2 + `check-dod-table` meta-gate (§3) |
| Narrowing/supersession recorded one-directionally; original ADR's status stale | hex-di rule: "update the original's status to `Superseded by NNN`"; qadi pairs always double-entry (016⟷056, 024⟷054, 059⟷074) | CC-P3 both-direction statuses + `check-registries` |
| Spec weakened to make a proof pass, invisible in review | PRD §116's "dangerous workflow"; GXP-FM-10 spec-weakening risk | CC-P4 dual approval + CC-P5 CAPA linkage; §115 flags |
| Publish-status prose rots after a version bump | CCR-QD-109: four documents stale "against the real release" after `0.4.0` | CC-P6 prose gate (adopted at DP-2) |
| History rewritten to hide an inconvenient state | GXP-AT-01 exists because audit trails that "obscure previous values" fail Part 11 | CC-P7 force-push block + asides-not-rewrites |
| Gate inserted, renumbering breaks every downstream citation | CCR-QD-108: step 21 insertion "renumbering the former steps 21/22 to 22/23", roadmap count corrected same day | CC-P7 append-only numbering (SPD-C5) |
| Docs claim CI/gates that do not exist | CCR-QD-035: six documents claimed "type-checked in CI" with no CI; README claimed scaffold status on a 459-test library | CC-P8: process claims must name the real gate; DoD table meta-check |
| Ids allocated with gaps nobody declared, or budgets gone stale | CCR-QD-118 "never used anywhere in `spec/` — a numbering skip, not a missing backfill"; KNOWN_GAPS drift | CC-P7 + SPD-I2 budgets failing in both directions |
| Version bump recorded in the CCR register (or doc history in changesets) | ADR-QD-038/CCR-QD-049: the split is deliberate; conflating them was qadi's rejected alternative | CC-P6 record-type separation |

## 6. Stage exit criteria

- [ ] `spec/README.md` carries the Document History register with `| CCR | Date | Change |` shape; CCR-EL-001 filed (DP-0 ratifications: OP-1 BDD-D5 amendment, OP-2 URS namespace retained as `GXP-URS-*`, OP-3 PRD reconciliation) per artifact 07 §11 DP-0.
- [ ] `check-ccr` is in `pnpm check` and green with explicit `KNOWN_SKIPS`/`KNOWN_GAPS` budgets; it fails on an undeclared gap **and** on a stale budget entry.
- [ ] Every `spec/` document's Document Control block carries a Change History whose entries all cite registered CCR ids; Revision and Effective Date match the latest entry.
- [ ] `spec/decisions/index.yaml` mirrors every ADR file's `Status:`; narrowing chains recorded in both directions; any superseded ADR links forward and its original says so.
- [ ] PR template carries the four §115 flags; CODEOWNERS routes `spec/` diffs to the spec-approver; `critical` spec changes cannot merge without the second approval (GXP-AT-09).
- [ ] Force-push disabled on protected branches (GXP-AT-01).
- [ ] CAPA records exist in `evidence/capa/` with the artifact 06 §7 schema; spec-weakening CAPAs link CCRs bidirectionally.
- [ ] Changeset adoption decision recorded (artifact 07 OP-5): no changesets before releases begin; when adopted, `changeset status` stays out of `pnpm check`.
- [ ] A `Proposed` ADR is visibly non-citable: any `spec/` statement justified by a `Proposed` ADR fails review (SPD-T5 rule, human-enforced until inspectable).

## 7. Evidence index

| Claim | Source (read 2026-09-22) |
|---|---|
| Register shape `| CCR | Date | Change |`; CCR-QD-001/002 rows; 114-row sweep register | `../qadi/spec/README.md` lines 221–246 |
| CCR-QD-052 client-seed bypass narrative | `../qadi/spec/README.md` line 275 |
| CCR-QD-057 production-readiness sweep (changeset config 402) | `../qadi/spec/README.md` line 271 |
| CCR-QD-058/059 fail-opens; `@qadi/http` shipped with no normative layer | `../qadi/spec/README.md` lines 269–270 |
| CCR-QD-075 unexecuted gates; "worse than no gate" rendering | `../qadi/spec/README.md` line 257; `.reports/council/07-specs-docs-authoring.md` §1 |
| CCR-QD-109 publish-status gate step 24; CCR-QD-108 step-21 insertion cost | `../qadi/spec/README.md` lines 340–341 |
| CCR-QD-052→056 "silently" chain; CCR-QD-114 seven-doc sweep; CCR-QD-112 `dab09bc` supersession | `../qadi/spec/README.md` lines 272, 335, 337 |
| Backfill asides (083–109; Rev 1.63) | `../qadi/spec/README.md` lines 13, 308–311 |
| Check 7 coverage algorithm, KNOWN_SKIPS/KNOWN_GAPS, FAIL wording, CCR-QD-152 note | `../qadi/spec/scripts/verify-traceability.sh` lines 243–296 |
| ADR statuses incl. qualified + both-direction narrowing | `../qadi/spec/decisions/index.yaml` (entries 008, 024, 049, 016, 054, 056, 059, 072, 074) |
| Narrowing scope statements | `../qadi/spec/decisions/016-gxp-out-of-scope.md` (Status), `054-a-companion-package-may-compile-a-dialect.md` (Status + body), `056-audit-companion-package.md` (Document Control) |
| Proposed→Accepted transition via CCR rows | `../qadi/spec/README.md` CCR-QD-011 → CCR-QD-012 |
| Generated ADR index; status enum; supersession rule; "Never hand-edit" | `../hex-di/docs/decisions/README.md`; `../hex-di/docs/decisions/index.md` line 3 |
| Changesets policy; fixed group; `changeset status` not a gate | `../qadi/CONTRIBUTING.md` lines 85–119; `../qadi/spec/decisions/038-changesets-for-versioned-releases.md` (index entry); CCR-QD-049 |
| CAPA workflow, record schema, effectiveness check, proof-regression specifics | `.reports/council/06-gxp-assurance.md` §7 (lines 201–255) |
| Change pipeline, §115 flags routing, dual approval, KPI feed | `.reports/council/06-gxp-assurance.md` §8 (lines 260–282) |
| GXP-AT-01 (force-push), GXP-AT-09 (critical spec approval), GXP-AT-10 (contract versions) | `.reports/council/06-gxp-assurance.md` §4 table (lines 144–157) |
| SPD-C5/C6/G3/P7/I2/T1/T5 practices; OP-5 changeset split; CCR-QD-043/034/035 renderings | `.reports/council/07-specs-docs-authoring.md` §§2, 5, 6, 9, 14 |
| §111 governance triggers; §112 impact chain; §113 PR comment; §115 flags; §116 spec integrity; §117 contract integrity | `PRD.md` lines 4468–4648 |
| Append-only history as honesty discipline; proportionality | @.agents/098-david-l-parnas.md ("A Rational Design Process"); @.agents/090-john-rushby.md ("Disappearing formal methods") |
| Loop-and-gates framing; evidence as product | `.harness/00-process-model/README.md` MODEL-D1/D3 |
