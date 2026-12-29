const own = (n: number): number => n + 1
export const step = (n: number): number => n * 2
export class Counted {
  readonly count: number
  constructor(first: number, ...more: readonly string[]) { this.count = own(first) + more.length }
}
