// Minimised from badrap/valita@87b62bb68c4cb221e49ecc496f24e6f9fd935371, src/index.ts
// (MIT, Copyright (c) 2021 Badrap Oy; notice in THIRD_PARTY_NOTICES.md): `InputType`
// (lines 24-32) and `dedup` (lines 1758-1760), called as at line 1863
// (`expectedTypes: dedup(expectedTypes)`). On the unfixed front end the instance
// `dedup` at `InputType` got the id `v:…#dedup__ref(t:…#Enum…)` (two `#`), and
// `ts-lean extract` died in an uncaught SchemaError (T-P6-28).
type InputType =
  | "object"
  | "array"
  | "null"
  | "undefined"
  | "string"
  | "number"
  | "bigint"
  | "boolean";

function dedup<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

export function expectedTypesOf(expectedTypes: InputType[]): InputType[] {
  return dedup(expectedTypes);
}
