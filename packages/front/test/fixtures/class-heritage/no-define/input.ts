// T-P6-06: where class fields are not defined (`useDefineForClassFields: false`) the checker admits a subclass that
// redeclares a base field, narrowing its type. The record would disagree with the base's: refused TSL-E121.

export class Base {
  readonly kind!: string
}

export class Narrowed extends Base {
  readonly kind!: "narrow"
}
