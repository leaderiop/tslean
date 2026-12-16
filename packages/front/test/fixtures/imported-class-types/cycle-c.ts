// T-P6-47: a class whose record its module refuses (a `symbol` field), first
// met while the collection of cycle-b.ts is under way, before that collection
// meets the cycle with cycle-a.ts. Its verdict is its own module's, whatever
// cycle the module that first asked for it is on.
export class Sym {
  readonly s!: symbol
}
