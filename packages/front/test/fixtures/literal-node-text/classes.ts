// T-P2-50: a class member's name is its key: a quoted name's exact value,
// never a computed name's text (refused).
const p = "q"

export class Named {
  readonly a!: number
  "\uFEFFm"(): number {
    return 1
  }
  m(): number {
    return 2
  }
}

export class Computed {
  readonly a!: number
  [p](): number {
    return 1
  }
}
