// T-P6-47: three classes named `Point` in one module. Only the top-level one is
// a record of the module (`t:<nested.ts>#Point`, { x, y }); the class local to
// `makeLocal` ({ label }) and the class of the namespace `NS` ({ q }) are other
// classes, which another module must never map to that record.

export class Point {
  readonly x!: number
  readonly y!: number
}

export function makeLocal() {
  class Point {
    readonly label!: string
  }
  return new Point()
}

export namespace NS {
  export class Point {
    readonly q!: boolean
  }
}
