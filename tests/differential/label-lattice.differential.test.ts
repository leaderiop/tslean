/**
 * DP-P05 — differential harness for the pilot kernel (INV-QD-015 tranche).
 *
 * Compares the REAL qadi implementation (`packages/core/src/SecurityLabel.ts`
 * — the Set-based `covers`) against the extraction-corpus model
 * (`fixtures/apps/label-lattice.ts` — the find-based `covers`) on a
 * deterministic generated corpus of label pairs. Two independent
 * implementations of one semantics, compared pointwise: this is the R1
 * mitigation — extraction semantics-drift would surface here as a mismatch
 * that no proof over the corpus model alone could catch, because the proof
 * proves the corpus model is self-consistent, while this proves the corpus
 * model IS qadi's model.
 *
 * INV-QD-018's method (comparing two independent implementations of the same
 * semantics) applied to INV-QD-015's kernel.
 *
 * Deterministic: mulberry32 seeded PRNG, seed recorded below. No
 * Math.random, no Date.now — the corpus is reproducible across runs and
 * machines (DP-M16's determinism discipline extended to the fuzz corpus).
 *
 * Provenance: docs/pilot-charter-qadi.md (DP-P05).
 */
import { describe, expect, it } from "vitest"
import {
  compareLabels as corpusCompareLabels,
  labelDominates as corpusLabelDominates,
  joinLabel as corpusJoinLabel,
  meetLabel as corpusMeetLabel,
  type SecLabel,
} from "../../fixtures/apps/label-lattice.ts"
import {
  compareLabels as qadiCompareLabels,
  labelDominates as qadiLabelDominates,
  join as qadiJoin,
  meet as qadiMeet,
  type SecurityLabel,
} from "../../../qadi/packages/core/src/SecurityLabel"

/** Deterministic PRNG (mulberry32) — fixed seed, reproducible corpus. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SEED = 20260923
const PAIRS = 2000
/** Small alphabet forces collisions — duplicate compartments exercise the
 * Set-vs-find divergence risk (sets collapse duplicates; lists do not). */
const ALPHABET = ["CRYPTO", "BIO", "NUKE", "SIGINT"]

function randomLabel(rnd: () => number): SecurityLabel {
  const level = Math.floor(rnd() * 5)
  const n = Math.floor(rnd() * 4) // 0..3 — includes the empty-compartments edge
  const compartments: string[] = []
  for (let i = 0; i < n; i++) {
    compartments.push(ALPHABET[Math.floor(rnd() * ALPHABET.length)])
  }
  return { level, compartments }
}

describe("DP-P05 differential: qadi SecurityLabel vs extraction-corpus model", () => {
  const rnd = mulberry32(SEED)

  // Fixed witnesses: the qadi documentation pair, the empty edges, and a
  // duplicate-compartment label — crossed with each other in both orders.
  const witnesses: SecurityLabel[] = [
    { level: 2, compartments: ["CRYPTO"] },
    { level: 2, compartments: ["BIO"] },
    { level: 2, compartments: [] },
    { level: 0, compartments: [] },
    { level: 3, compartments: ["CRYPTO", "CRYPTO"] },
    { level: 2, compartments: ["CRYPTO", "BIO"] },
  ]
  const pairs: Array<[SecurityLabel, SecurityLabel]> = []
  for (const a of witnesses) {
    for (const b of witnesses) {
      pairs.push([a, b])
      pairs.push([b, a])
    }
  }
  // Then the generated corpus: PAIRS distinct random pairs.
  while (pairs.length < witnesses.length * witnesses.length * 2 + PAIRS) {
    pairs.push([randomLabel(rnd), randomLabel(rnd)])
  }

  const orderings = new Set<string>()

  it("compareLabels agrees with the real qadi implementation on every pair", { timeout: 60_000 }, () => {
    for (const [a, b] of pairs) {
      const qadi = qadiCompareLabels(a, b)
      const corpus = corpusCompareLabels(a as SecLabel, b as SecLabel)
      orderings.add(qadi)
      if (qadi !== corpus) {
        expect.fail(
          `DIVERGENCE at ${JSON.stringify(a)} vs ${JSON.stringify(b)}: qadi=${qadi} corpus=${corpus}`,
        )
      }
    }
  })

  it("labelDominates agrees with the real qadi implementation on every pair", { timeout: 60_000 }, () => {
    for (const [a, b] of pairs) {
      const qadi = qadiLabelDominates(a, b)
      const corpus = corpusLabelDominates(a as SecLabel, b as SecLabel)
      if (qadi !== corpus) {
        expect.fail(
          `DIVERGENCE at ${JSON.stringify(a)} vs ${JSON.stringify(b)}: qadi=${qadi} corpus=${corpus}`,
        )
      }
    }
  })

  it("join agrees with real qadi join THROUGH the order (dedup difference absorbed)", () => {
    for (const [a, b] of pairs) {
      const q = qadiJoin(a, b)
      const c = corpusJoinLabel(a as SecLabel, b as SecLabel)
      // same level, and the compartment lists are set-equal — which the
      // covers-based compareLabels sees as "Equal"
      if (q.level !== c.level || corpusCompareLabels(q as SecLabel, c as SecLabel) !== "Equal") {
        expect.fail(
          `JOIN DIVERGENCE at ${JSON.stringify(a)} vs ${JSON.stringify(b)}: qadi=${JSON.stringify(q)} corpus=${JSON.stringify(c)}`,
        )
      }
    }
  })

  it("meet agrees with real qadi meet THROUGH the order", () => {
    for (const [a, b] of pairs) {
      const q = qadiMeet(a, b)
      const c = corpusMeetLabel(a as SecLabel, b as SecLabel)
      if (q.level !== c.level || corpusCompareLabels(q as SecLabel, c as SecLabel) !== "Equal") {
        expect.fail(
          `MEET DIVERGENCE at ${JSON.stringify(a)} vs ${JSON.stringify(b)}: qadi=${JSON.stringify(q)} corpus=${JSON.stringify(c)}`,
        )
      }
    }
  })

  it("the generated corpus exercises all four orderings (generator sanity)", () => {
    // A corpus that never produces Equal/DominatedBy/Incomparable would make
    // the comparison vacuous for those branches.
    expect(orderings).toEqual(new Set(["Equal", "Dominates", "DominatedBy", "Incomparable"]))
  })
})
