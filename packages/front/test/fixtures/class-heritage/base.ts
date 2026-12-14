// T-P6-06: a program class in another module, extended by `records.ts`.

/** Admitted: the record { id }; `kind` and `weight` are its methods. */
export class Entity {
  readonly id!: number
  kind(): string { return "entity" }
  weight(k: number): number { return k + 1 }
}
