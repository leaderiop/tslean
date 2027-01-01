import { Brand } from "effect"
import * as B from "effect/Brand"
import { nominal } from "effect/Brand"

// T-P6-827: `Brand.nominal<T>()` gives its argument back.
type Role = string & Brand.Brand<"Role">
type Action = string & B.Brand<"Action">
type Both = Role & Action
const makeRole = Brand.nominal<Role>()
const makeRoleAsArrow = (unbranded: string): string => unbranded
const makeAction = (B.nominal<Action>())
const makeBoth: Brand.Constructor<Both> = nominal()
const annotated: (text: string) => string = Brand.nominal<Role>()
const again = makeRole

const TEXTS = ["", "a", "A", "\ud83d\ude00", "\ud83d", "__proto__"]
const textAt = (k: number): string => TEXTS[k] ?? "none"

export const called = (k: number): string => `<${makeRole(textAt(k))}>`
export const byHand = (k: number): string => `<${makeRoleAsArrow(textAt(k))}>`
export const sameText = (k: number): string => `${makeRole(textAt(k)) === textAt(k)} ${makeRole(textAt(k)) === makeRole("a")}`
const shown = (texts: readonly string[], k: number): string => `${texts.length} <${texts[k] ?? "none"}>`
export const overAll = (k: number): string => shown(TEXTS.map(makeRole), k)
export const inAnArrow = (k: number): string => shown(TEXTS.filter((text) => text !== "a").map((text) => makeAction(text)), k)
export const nested = (k: number): string => `${k}${makeBoth(annotated(again(makeAction(textAt(k)))))}`
const chosen = (k: number): ((text: string) => string) => (k % 2 === 0 ? makeRole : (text) => `not ${text}`)
export const asValue = (k: number): string => {
  const make = chosen(k)
  return make(textAt(k))
}
const given = (make: Brand.Constructor<Role>, text: string): Role => make(text)
export const asArgument = (k: number): string => `${given(makeRole, textAt(k))}!`
const record = (k: number): { readonly role: Role; readonly actions: readonly Action[] } => ({ role: makeRole(textAt(k)), actions: [makeAction("go")] })
export const inARecord = (k: number): string => `${record(k).role} ${record(k).actions.length}`
/** What the argument does comes first, and the brand adds nothing. */
const failing = (k: number): string => {
  if (k > 2) throw new Error(`text ${k}`)
  return textAt(k)
}
export const thatThrows = (k: number): string => makeRole(failing(k))
