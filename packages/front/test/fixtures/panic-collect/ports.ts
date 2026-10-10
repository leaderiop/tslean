/** Service ports the native checker cannot read (a type argument typed by `1e999`): each is refused by name, the rest of the
 * project is extracted. */
import { Context } from "effect"

export interface Clock {
  readonly label: string
}

export const GoodPort = Context.Service<Clock>("app/Good")

export const InfiniteConst = Context.Service<1e999>("app/InfiniteConst")

const K = 1e999
export const InfiniteTypeof = Context.Service<typeof K>("app/InfiniteTypeof")

export class InfiniteClass extends Context.Service<InfiniteClass, 1e999>()("app/InfiniteClass") {}

export class GoodClass extends Context.Service<GoodClass, Clock>()("app/GoodClass") {}

export interface Innocent {
  readonly n: number
}

export type InnocentAlias = Innocent | string

export const innocent = (x: number): number => x + 3
