# `packages/front/test/fixtures/valita-instance-id/**` (`tsconfig.json`, `input.ts`)

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `packages/front/test/fixtures/valita-instance-id/**` (`tsconfig.json`, `input.ts`) | test fixture | T-P6-28 (H-14, D-13 §5; KPI TSL-C3) | minimised from badrap/valita@87b62bb68c4cb221e49ecc496f24e6f9fd935371 `src/index.ts` (MIT, Copyright (c) 2021 Badrap Oy; notice in THIRD_PARTY_NOTICES.md): `InputType` (lines 24-32) and `dedup` (lines 1758-1760) called as at line 1863; the instance `dedup` at the declared union had the id `v:…#dedup__ref(t:…#Enum…)` (two `#`) and `ts-lean extract` died in an uncaught SchemaError; strict, `nodenext` | delivered (T-P6-28) |
