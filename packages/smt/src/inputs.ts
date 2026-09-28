// SMT-generated DRT inputs for preconditions (T-PS-05, EV-16, ADR-EL-015).
//
// Random generators are weak on tight preconditions: most samples violate
// `requires`, so the DRT run is dominated by out-of-model executions. The
// enumerator asks Z3 for K distinct inputs that SATISFY the precondition
// and hands them to the DRT runner to mix into the random stream (the
// `--smt-inputs` integration; see `withSmtInputs` in packages/drt).
//
// Architecture: blocking-clause enumeration over flat Int mirror channels
// (the EV-16 shape). The caller describes the input scalars as Int channels
// with range constraints plus any cross-channel precondition asserts, and a
// `reify` callback that turns one solved channel assignment into a concrete
// input value. Keeping the channels flat means the model readback is a
// single robust parse of `(define-fun <name> () Int <n>)` — no Seq or
// datatype term parsing — and the blocking clauses are exact Int
// equalities, so the enumeration is deterministic: Z3 is deterministic on a
// fixed script sequence, the loop stops before starting a solve that would
// miss the time cap, and no other source of nondeterminism exists.
//
// Caps (task Instructions): default 50 inputs per function, 2 s per
// function. Both are honored before every solve; the returned set is
// therefore identical for identical arguments regardless of machine speed.

import { runCheck } from "./check.ts"

export interface InputChannel {
  /** The SMT constant name (sort Int). */
  readonly name: string
  /** Inclusive range; defaults to the full Int domain when omitted. */
  readonly min?: number
  readonly max?: number
}

export interface InputSpec<T> {
  /** The input scalars, as flat Int channels. */
  readonly channels: readonly InputChannel[]
  /** Extra precondition asserts over the channels (SMT-LIB 2 text). */
  readonly constraints?: readonly string[]
  /** Turn one solved assignment (channel name → value) into a concrete
   * input value. */
  readonly reify: (values: ReadonlyMap<string, number>) => T
}

export interface InputsOptions {
  /** Maximum number of distinct inputs; default 50 (task cap). */
  readonly count?: number
  /** Wall-clock budget for the whole enumeration in milliseconds; default
   * 2000 (task cap). The budget is checked before each solve, never
   * mid-solve, so the result set does not depend on machine speed. */
  readonly timeMs?: number
}

const DEFAULT_COUNT = 50
const DEFAULT_TIME_MS = 2000

/** Read one plain-Int channel out of Z3's model text. Z3 renders the
 * body on its own line, and a negative Int as an opening paren, a minus,
 * the digits and a closing paren — both shapes are scanned here. Returns
 * undefined when the channel is absent (the caller then stops — a missing
 * channel means the model shape drifted, and guessing would be unsound). */
function readChannel(model: string, name: string): number | undefined {
  const header = `(define-fun ${name} () Int`
  const start = model.indexOf(header)
  if (start === -1) return undefined
  let i = start + header.length
  const isSpace = (ch: string | undefined): boolean => ch !== undefined && /\s/.test(ch)
  while (isSpace(model[i])) i += 1
  let sign = 1
  if (model[i] === "(") {
    i += 1
    while (isSpace(model[i])) i += 1
    if (model[i] === "-") {
      sign = -1
      i += 1
    }
    while (isSpace(model[i])) i += 1
  }
  let digits = ""
  while (i < model.length && model[i] !== undefined && /\d/.test(model[i]!)) {
    digits += model[i]
    i += 1
  }
  if (digits === "") return undefined
  return sign * Number(digits)
}

/** Enumerate up to `count` distinct precondition-satisfying inputs by
 * blocking-clause enumeration: solve, read the channel assignment from the
 * model, reify, then assert the negated conjunction of the exact assignment
 * and solve again until unsat or a cap is hit. */
export async function enumerateInputs<T>(
  spec: InputSpec<T>,
  options: InputsOptions = {},
): Promise<readonly T[]> {
  const count = options.count ?? DEFAULT_COUNT
  const timeMs = options.timeMs ?? DEFAULT_TIME_MS
  if (spec.channels.length === 0 || count <= 0) return []

  const decls = spec.channels.map((c) => `(declare-const ${c.name} Int)`)
  const ranges = spec.channels.flatMap((c) => {
    const lines: string[] = []
    if (c.min !== undefined) lines.push(`(assert (>= ${c.name} ${Math.trunc(c.min)}))`)
    if (c.max !== undefined) lines.push(`(assert (<= ${c.name} ${Math.trunc(c.max)}))`)
    return lines
  })
  const base = [`(set-option :timeout ${timeMs})`, ...decls, ...ranges, ...(spec.constraints ?? [])]

  const inputs: T[] = []
  const blocking: string[] = []
  const startedAt = Date.now()
  while (inputs.length < count) {
    if (Date.now() - startedAt >= timeMs) break
    const script = [...base, ...blocking].join("\n")
    const result = await runCheck(script)
    if (result.status !== "sat" || result.model === undefined) break
    const values = new Map<string, number>()
    let complete = true
    for (const channel of spec.channels) {
      const value = readChannel(result.model, channel.name)
      if (value === undefined) {
        complete = false
        break
      }
      values.set(channel.name, value)
    }
    if (!complete) break
    inputs.push(spec.reify(values))
    blocking.push(
      `(assert (not (and ${spec.channels.map((c) => `(= ${c.name} ${values.get(c.name)})`).join(" ")})))`,
    )
  }
  return inputs
}
