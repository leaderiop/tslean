// T-FLOW-31 (C01.25, D-02 Decisions 4 and 6): a `flatMap` callback whose own result is a declared reference (a record,
// an option of one, an alias of an array or of a tuple) is declared at the calling type `flattenedResult` reads WITH the
// program's type table, the type the emitted callback is converted to. Every function here runs against Node in
// `lambda-result-exactness.test.ts`.

export interface Rule {
  readonly condition: string
  readonly effect: string
}

export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}

export type RuleList = ReadonlyArray<Rule>
export type RulePair = readonly [Rule, Rule]

// The finding's shape: a non-array arm typed at a declared record, landing at the wider element.
export const lrFlatElement = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.flatMap<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))
// The same arm under an option: an option element of the wider record.
export const lrFlatOptionElement = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule | undefined> =>
  rs.flatMap<NotedRule | undefined>((r): Rule | undefined => ({ condition: r.condition, effect: r.effect }))
// An alias of an array: flattened (each item lands at the element), not one element.
export const lrFlatAlias = (rs: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> =>
  rs.flatMap<NotedRule>((r): RuleList => [{ condition: r.condition, effect: r.effect }, { condition: r.effect, effect: r.condition }])
// Controls with no widening: an alias of an array and an alias of a tuple land at the element they already have.
export const lrFlatAliasSame = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap<Rule>((r): RuleList => [r, r])
export const lrFlatPairSame = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap<Rule>((r): RulePair => [r, { condition: r.effect, effect: r.condition }])
// A record arm with no widening: the element is the record itself.
export const lrFlatElementSame = (rs: ReadonlyArray<Rule>): ReadonlyArray<Rule> => rs.flatMap<Rule>((r) => ({ condition: r.effect, effect: r.condition }))
