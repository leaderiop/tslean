import type { Assumption } from "./schema.ts"

/* Which functions rest on the kind of the values that they are given (T-P6-843, EL-COMP-007 §6). The id `a:realm.6.<name>.<n>` is that of several
 * assumptions: one about the fields of a record excludes no function that has those fields. The front end writes the entries with these words, and the
 * comparison with Node finds by them the functions that get no other kind of value. */

/** What an entry says where the type of a value answers a question about its kind. */
export const ANSWERED_BY_TYPE = "is decided by the static type"
/** What an entry of a declaration says that rests on those of another one. */
export const THROUGH = ") through "

const LOCATED = /^a:realm\.6\.(.*)\.\d+$/

/** The declarations of `modules` with an entry about the kind of a value, their own or that of a declaration which they use. */
export function restingOnKinds(modules: readonly { readonly path: string; readonly assumptions: readonly Pick<Assumption, "id" | "note">[] }[]): ReadonlySet<string> {
  const found = new Set<string>()
  const usersOf = new Map<string, string[]>()
  for (const { path, assumptions } of modules) for (const { id, note } of assumptions) {
    const name = LOCATED.exec(id)?.[1]
    if (name === undefined) continue
    const key = `v:${path}#${name}`
    const at = note.indexOf(THROUGH)
    if (note.includes(ANSWERED_BY_TYPE)) found.add(key)
    else if (at >= 0) {
      const used = note.slice(at + THROUGH.length)
      const users = usersOf.get(used)
      if (users === undefined) usersOf.set(used, [key])
      else users.push(key)
    }
  }
  for (const key of found) for (const user of usersOf.get(key) ?? []) found.add(user)
  return found
}
