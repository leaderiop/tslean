export interface DecisionLike {
  readonly id: string
}

export const project = <A extends DecisionLike>(decision: DecisionLike, value: A): A => {
  if (decision.id === "") {
    return value
  }
  return value
}

export const pickFallback = <T>(value: T | undefined, fallback: T): T => {
  if (value === undefined) {
    return fallback
  }
  return value
}
