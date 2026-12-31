# `packages/translate/test/fixtures/member-of-an-undeclared-union/**` (`tsconfig.json`, `forward.ts`, `backward.ts`, `members.ts`, `unions.ts`, `user.ts`, `tags.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/translate/test/fixtures/member-of-an-undeclared-union/**` (`tsconfig.json`, `forward.ts`, `backward.ts`, `members.ts`, `unions.ts`, `user.ts`, `tags.ts`) | test fixture | T-P6-279, T-P6-305 (KPI TSL-C3) | hand-written (not upstream code): members of unions that no alias of their module declares, in a list of declarations and in its reverse, imported with their union and without it, and unions whose variants are equal but for the name or the letter case of the tag; each function also runs in Node | delivered (T-P6-279) |
