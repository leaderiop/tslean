/** Control (T-CHK-38): a const-form port typed by an anonymous object type is refused `TSL-E403`, as before. */
import { Context } from "effect"

export const beforeC = (x: number): number => x + 4

export const KC = Context.Service<{ n: number }>("app/KC")

export const afterC = (x: number): number => x + 44
