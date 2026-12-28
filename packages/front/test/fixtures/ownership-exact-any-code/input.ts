/** The functions of `../ownership-exact` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so they refuse the module state of every program that holds them (T-P6-461), and have a program of their own. */
export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}
export const lrMapCaptured = (rs: ReadonlyArray<Rule>, others: ReadonlyArray<Rule>): ReadonlyArray<NotedRule> => rs.map<NotedRule>((r, i) => others[i] ?? r)
