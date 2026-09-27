import { Effect as E } from "effect"
import * as Arr from "effect/Array"

import { Effect as LocalEffect } from "./local-effect.ts"
import { twiceRenamedGen } from "./reexport-two.ts"

export const packageGen = E.gen
export const packageArrayMap = Arr.map
export const localGen = LocalEffect.gen
export const reexportedGen = twiceRenamedGen

const values = [1, 2, 3]
export const esArrayMap = values.map((value) => value + 1)
export const esStringTrim = " value ".trim()
export const esMathFloor = Math.floor(1.5)
