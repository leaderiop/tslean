/** The five steps of `ts-lean verify` and the one place the skip rule is
 * written (T-PIPE-04, EL-COMP-013 §1.2, D-07 Decision 3). The detail strings
 * are part of the report's digest and of the BDD steps: they are moved, never
 * reworded. */

export type StepName = "extract" | "translate" | "build" | "audit" | "theorems"
export type StepStatus = "pass" | "fail" | "skipped"

export interface Location {
  readonly file: string
  readonly line: number
  readonly column: number
}

export interface ReportFailure {
  readonly message: string
  readonly lean: Location | null
  readonly theorem: string | null
  readonly ts: readonly { readonly decl: string; readonly file: string; readonly line: number; readonly column: number }[]
}

/** What the failures of a step are about, when each belongs to a name (T-P6-635): declarations of the program (`extract`), or of the
 * proof library, by their Lean names (`audit`, `theorems`). Only the kinds of failure that are written out where they are found belong
 * to one. With any other failure the step has none of this, and then it says something about every theorem. */
export interface Only {
  readonly declarations?: readonly string[]
  readonly proofs?: readonly string[]
}

/** {@link Only} of a step, from the names that each of its failures belongs to (`null`: to none). */
export function onlyOf(kind: keyof Only, owners: readonly (readonly string[] | null)[]): { readonly only?: Only } {
  const names = owners.flatMap((each) => each ?? [])
  if (owners.length === 0 || owners.some((each) => each === null || each.length === 0)) return {}
  return { only: { [kind]: [...new Set(names)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) } }
}

/** What one step did. `value` is what the next step reads (`null`: it has no
 * usable result, which is what makes the steps after it skip). */
export interface StepOutcome<T> {
  readonly step: StepName
  readonly status: StepStatus
  readonly detail: string
  readonly failures: readonly ReportFailure[]
  readonly value: T | null
  /** Of a failed build: what Lean gave up on, by TSIR id, with its message (T-P6-448). The steps go on without it. */
  readonly gaveUp?: ReadonlyMap<string, string>
  /** Of a build whose files are not what it made (T-P6-636): the command that needs them has no result. */
  readonly noResult?: true
  /** Of a failed step whose every failure belongs to a name. */
  readonly only?: Only
}

export function step<T = never>(name: StepName, status: StepStatus, detail: string, failures: readonly ReportFailure[] = [], value: T | null = null): StepOutcome<T> {
  return { step: name, status, detail, failures, value }
}

export const skipped = (name: StepName, why: string): StepOutcome<never> => step(name, "skipped", `skipped: ${why}`)

/** The steps of one verification. Each is a closure over the target it was
 * made from; {@link runSteps} decides which run. */
export interface StepPlan<X, T, B> {
  /** Whether translation consumes extraction's output (a project) or committed goldens (the corpus). */
  readonly translateNeedsExtract: boolean
  extract(): Promise<StepOutcome<X>>
  /** `null` when extraction produced nothing. `gaveUp`: what is left out, for Lean gave up on it. */
  translate(extracted: X | null, gaveUp: ReadonlyMap<string, string>): StepOutcome<T>
  /** Steps 3-5 on a translation that produced a value. Asynchronous when it waits on `lake` without blocking the event
   * loop (so a signal is handled while it runs, T-RUN-13). */
  build(translated: T): StepOutcome<B> | Promise<StepOutcome<B>>
  /** Only when the build passed. Asynchronous when it yields to the event loop after a blocking `lake` call (T-RUN-13). */
  audit(translated: T, built: B): StepOutcome<unknown> | Promise<StepOutcome<unknown>>
  /** Only when the build passed (after `audit`). `before`: the steps up to here, on which each theorem rests (T-P6-635). Asynchronous as `audit` is. */
  theorems(translated: T, built: B, before: readonly StepOutcome<unknown>[]): StepOutcome<unknown> | Promise<StepOutcome<unknown>>
}

/** Runs the five steps in order, once (spec 013 §1.2); the skip rule:
 *
 * - translate, project target (`translateNeedsExtract`): skipped when
 *   extraction was refused (it produced no TSIR). The corpus target runs it
 *   regardless: it reads the committed goldens.
 * - build, audit, theorems: skipped when translation produced nothing usable.
 *   A project says why in one message (refused, or the translation did not
 *   complete); the corpus says it has no decodable TSIR.
 * - audit and theorems: skipped when the build did not pass.
 *
 * A build that names what Lean gave up on is no answer yet: the program is translated and built once more without it, as often as
 * the build names something new.
 *
 * Returns exactly five outcomes, in step order. */
export async function runSteps<X, T, B>(plan: StepPlan<X, T, B>): Promise<readonly [StepOutcome<X>, StepOutcome<T>, StepOutcome<B>, StepOutcome<unknown>, StepOutcome<unknown>]> {
  const extracted = await plan.extract()
  const refused = plan.translateNeedsExtract && extracted.value === null
  const gaveUp = new Map<string, string>()
  let translated: StepOutcome<T> = refused ? skipped("translate", "the project was refused, so it has no TSIR") : plan.translate(extracted.value, gaveUp)
  let translation = translated.value
  if (translation === null) {
    const why = plan.translateNeedsExtract ? (extracted.value === null ? "the project was refused" : "the translation did not complete") : null
    return [
      extracted,
      translated,
      skipped("build", why ?? "no decodable TSIR, so no declaration could be located"),
      skipped("audit", why ?? "the build did not pass"),
      skipped("theorems", why ?? "the build did not pass, so no theorem can be read from the environment"),
    ]
  }
  let built = await plan.build(translation)
  while ([...(built.gaveUp ?? [])].some(([id]) => !gaveUp.has(id))) {
    for (const [id, said] of built.gaveUp!) gaveUp.set(id, said)
    const without = plan.translate(extracted.value, gaveUp)
    if (without.value === null) break
    translated = without
    translation = without.value
    built = await plan.build(translation)
  }
  if (built.status !== "pass" || built.value === null) {
    return [extracted, translated, built, skipped("audit", "the build did not pass"), skipped("theorems", "the build did not pass, so no theorem can be read from the environment")]
  }
  const audited = await plan.audit(translation, built.value)
  return [extracted, translated, built, audited, await plan.theorems(translation, built.value, [extracted, translated, built, audited])]
}
