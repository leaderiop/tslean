// The contracts in the words of a comment (T-P6-697). NaN breaks the query of each function here, and is an input that the comment can forbid.
import type { Declared } from "./declared.d.ts"

/** @requires n >= 1 */
export function documented(n: number): number { return n }

// @requires n >= 1
export function remarked(n: number): number { return n }

/** @requires a positive number */
export function prose(n: number): number { return n }

// @requires
//   n >= 1
export function below(n: number): number { return n }

//@ ensures __result >= 1 // @requires n >= 1
export function beside(n: number): number { return n }

/** @requires n >= 15 */
//@ requires n >= 1.5
export function another(n: number): number { return n }

/** @requires a positive number */
//@ requires n > 0
//@ ensures __result > 1
export function settled(n: number): number { return n }

/** @ensures __result >= 1 */
export function promised(n: number): number { return n }

/** @requires module:numbers */
export function moduleNamed(n: number): number { return n }

export class Level { readonly at: number; private readonly kept: number = 7
  /** @requires at >= 1 */
  constructor(at: number) { this.at = at } }
export class Made { readonly at: number; private readonly kept: number = 7; private constructor(at: number) { this.at = at }
  /** @requires at >= 1 */
  static checked(at: number): Made { return new Made(at) }
  static of(at: number): Made { return Made.checked(at) } }

//@ ensures __result >= 1
export function levelOf(level: Level): number { return level.at }
//@ ensures __result >= 1
export function madeOf(made: Made): number { return made.at }

export type Known = Declared
