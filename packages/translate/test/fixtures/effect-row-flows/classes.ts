import { Effect } from "effect"

/** T-P6-342: an object of a class that has no member of the name that is read is as good as a literal. Each function takes one number. */

interface N {
  readonly n: number
}
interface O {
  readonly n: number
  readonly z?: number
}
class Plain {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  get twice(): number {
    return this.n * 2
  }
}
const made = (n: number): Effect.Effect<N> => Effect.succeed<N>(new Plain(n))
export const gainsClass = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed<N>(new Plain(n)), (x: O) => x.z ?? x.n)
export const gainsClassByCall = (n: number): Effect.Effect<number> => Effect.flatMap(made(n), (x: O) => Effect.succeed(x.z ?? x.n))
export const gainsClassFailed = (n: number): Effect.Effect<number> => Effect.catch(Effect.map(Effect.fail<N>(new Plain(n)), () => 1), (x: O) => Effect.succeed(x.z ?? x.n))
