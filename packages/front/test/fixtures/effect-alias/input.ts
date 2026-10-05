/** T-CHK-05: renamed and re-exported Effect imports are recognised by the declaration they resolve to, never by import text. */
import { Context as Ctx, Effect as Fx } from "effect"
import { ServiceHost, Computation } from "./reexport.ts"

export interface Counter {
  readonly next: () => Fx.Effect<number>
}

export const CounterTag = ServiceHost.Service<Counter>("app/Counter")

export class Cell extends Ctx.Service<Cell, Counter>()("app/Cell") {}

export declare const viaReexport: Computation.Effect<number, never, Counter>
export declare const viaRename: Fx.Effect<number>
