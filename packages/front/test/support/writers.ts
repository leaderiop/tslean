import { catalogueRows } from "@ts-lean/tsir/builtins"

/** Test support: every catalogue row that writes an operand (`facts.writes`), as the shape the
 * ownership and receiver-mutation tests iterate. It replaces the old `MUTATING_MEMBERS` table
 * (`mutating-members.ts`, deleted by T-BLT-02): the catalogue is the only source of what a built-in
 * writes, so a member added there is tested here without a second list. */
export interface Writer {
  /** The canonical owner (`Array`, `Map`, `Object`, `Uint8Array`, …). */
  readonly owner: string
  readonly member: string
  /** The operand it writes: the receiver, or a static's first argument. */
  readonly operand: "receiver" | "firstArg"
  readonly returnsOperand: boolean
  readonly indirect: boolean
  /** The `x:es/…` id of a call to it. */
  readonly id: string
}

export const WRITERS: readonly Writer[] = catalogueRows().flatMap((row) => {
  const writes = row.facts.writes
  if (writes === null) return []
  const { owner, member, placement } = row.ref
  const receiver = writes.operand === "receiver"
  return [
    {
      owner,
      member,
      operand: receiver ? ("receiver" as const) : ("firstArg" as const),
      returnsOperand: writes.returnsOperand,
      indirect: row.facts.indirect,
      id: `x:es/${owner}#${placement === "instance" ? "prototype." : ""}${member}`,
    },
  ]
})

/** The writer of `owner.member` (the canonical owner), or a loud failure. */
export function writerOf(owner: string, member: string): Writer {
  const found = WRITERS.find((w) => w.owner === owner && w.member === member)
  if (found === undefined) throw new Error(`no catalogue writer ${owner}.${member}`)
  return found
}
