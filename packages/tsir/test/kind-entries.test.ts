import { expect, it } from "vitest"
import { ANSWERED_BY_TYPE, restingOnKinds, THROUGH } from "@ts-lean/tsir"

/** T-P6-843: which functions rest on the kind of the values that they are given, read from the entries of a program. */
it("a function rests on a kind by its own entry or by one of a function that it uses, and every user counts", () => {
  const entry = (name: string, says: string, n = 1) => ({ id: `a:realm.6.${name}.${n}` as never, note: `v:a.ts#${name} relies on realm assumption 6 (declared properties${says}` })
  const through = (used: string): string => `${THROUGH}${used}`
  const a = {
    path: "a.ts",
    assumptions: [
      entry("own", `): \`typeof\` ${ANSWERED_BY_TYPE}, so`),
      entry("first", through("v:a.ts#own")),
      entry("second", through("v:a.ts#own")),
      entry("far", through("v:a.ts#second")),
      entry("fields", "): the first-position spread of `o`"),
      entry("ofFields", through("v:a.ts#fields")),
      { id: "a:realm.7.date.1" as never, note: `\`instanceof\` ${ANSWERED_BY_TYPE}` },
    ],
  }
  const b = { path: "b.ts", assumptions: [entry("other", through("v:a.ts#first"))] }
  // The user stands before what it uses.
  expect([...restingOnKinds([b, a])].sort()).toEqual(["v:a.ts#far", "v:a.ts#first", "v:a.ts#own", "v:a.ts#second", "v:b.ts#other"])
  expect([...restingOnKinds([])]).toEqual([])
})
