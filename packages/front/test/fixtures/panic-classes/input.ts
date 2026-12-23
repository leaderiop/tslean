/** Record classes whose collection a contained checker panic can interrupt (T-P6-102): the class, its constructor and its
 * members are refused, and so is each user; `apart`, which uses no class, is not. */
export class Holder {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
}

export class Unit {
  one(): number {
    return 1
  }
}

export class Gauge {
  readonly level: number
  constructor(level: number) {
    this.level = level
  }
  get doubled(): number {
    return this.level * 2
  }
  static top(): number {
    return 10
  }
}

export const buildHolder = (n: number): number => new Holder(n).n

export const readHolder = (holder: Holder): number => holder.n

export const buildUnit = (): Unit => new Unit()

export const readDoubled = (level: number): number => new Gauge(level).doubled

export const callTop = (): number => Gauge.top()

export const apart = (n: number): number => n + 1
