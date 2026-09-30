// A decorator runs when the module loads and may replace what it decorates.
const seen: { n: number } = { n: 0 }
function track<T>(value: T, _context: ClassDecoratorContext): T {
  seen.n = 1
  return value
}
@track
export class Tracked {
  readonly v!: number
  get(): number {
    return 1
  }
}
export const seenVal = (k: number): number => seen.n + k
