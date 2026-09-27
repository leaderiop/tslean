/**
 * svc-0 class-form golden (CCR-EL-057, EL-COUNCIL-07-SVC follow-through).
 *
 * `service-port.ts` (CCR-EL-043) demonstrated the const-form declaration
 * (`const Tag = Context.Service<Iface>("tag")`). Real qadi never actually
 * writes that form — every service in qadi/packages/core/src is declared
 * class-form: `class X extends Context.Service<X, Shape>()("tag") { static
 * readonly op = (...) => X.use((r) => r.op(...)) }`. This is that second
 * syntactic front door onto the SAME svc-0 infrastructure: the same
 * `Ports` record, the same parametric-contract discipline — `lookupName`
 * below is provably correct for ANY handler satisfying `Directory.Spec`,
 * never a concrete one.
 */
import { Context, Effect } from "effect"

export interface User {
  id: string
  name: string
}

export interface DirectoryShape {
  readonly findUser: (id: string) => Effect.Effect<User, string>
}

export class Directory extends Context.Service<Directory, DirectoryShape>()("qadi/Directory") {
  static readonly findUser = (id: string) => Directory.use((r) => r.findUser(id))
}

export const lookupName = (id: string): Effect.Effect<string, string, Directory> =>
  Effect.gen(function* () {
    const user = yield* Directory.findUser(id)
    return user.name
  })
