// T-P6-297: recursive tagged unions, each set of types written twice: a value of one copy flows into the other, so the walk relates
// every type with every type its variants reach. No union here has records with no tag, and no function a build.

/** 3 types of 4 variants. */
export type A0 =
  | { readonly k: "v0"; readonly n: number; readonly left: A1 | undefined; readonly right: A0 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly body: A2 | undefined; readonly right: A1 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly left: A2 | undefined; readonly right: A0 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly body: A1 | undefined }
export type A1 =
  | { readonly k: "v0"; readonly n: number; readonly left: A2 | undefined; readonly body: A2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: A1 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly body: A2 | undefined; readonly left: A0 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: A2 | undefined }
export type A2 =
  | { readonly k: "v0"; readonly n: number; readonly left: A2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly body: A0 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly right: A0 | undefined; readonly body: A2 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly body: A2 | undefined; readonly left: A2 | undefined }
export type B0 =
  | { readonly k: "v0"; readonly n: number; readonly left: B1 | undefined; readonly right: B0 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly body: B2 | undefined; readonly right: B1 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly left: B2 | undefined; readonly right: B0 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly body: B1 | undefined }
export type B1 =
  | { readonly k: "v0"; readonly n: number; readonly left: B2 | undefined; readonly body: B2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: B1 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly body: B2 | undefined; readonly left: B0 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: B2 | undefined }
export type B2 =
  | { readonly k: "v0"; readonly n: number; readonly left: B2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly body: B0 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly right: B0 | undefined; readonly body: B2 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly body: B2 | undefined; readonly left: B2 | undefined }
export function small(x: A0): B0 {
  return x
}

/** 4 types of 8 variants. */
export type C0 =
  | { readonly k: "v0"; readonly n: number; readonly right: C0 | undefined; readonly body: C2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly left: C3 | undefined; readonly right: C3 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: C0 | undefined; readonly left: C3 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: C3 | undefined; readonly right: C0 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly next: C1 | undefined; readonly right: C0 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: C0 | undefined; readonly left: C0 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly left: C1 | undefined; readonly right: C3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: C1 | undefined; readonly body: C3 | undefined }
export type C1 =
  | { readonly k: "v0"; readonly n: number; readonly next: C1 | undefined; readonly body: C2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: C1 | undefined; readonly body: C3 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly body: C3 | undefined; readonly left: C0 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly right: C2 | undefined; readonly body: C0 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly body: C3 | undefined; readonly next: C1 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: C3 | undefined; readonly right: C3 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly left: C1 | undefined; readonly right: C3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly next: C1 | undefined; readonly body: C2 | undefined }
export type C2 =
  | { readonly k: "v0"; readonly n: number; readonly body: C3 | undefined; readonly left: C0 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: C3 | undefined; readonly body: C2 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: C0 | undefined; readonly body: C3 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: C3 | undefined; readonly right: C1 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly right: C1 | undefined; readonly body: C0 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly right: C1 | undefined; readonly body: C3 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly body: C2 | undefined; readonly next: C3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly body: C0 | undefined; readonly next: C3 | undefined }
export type C3 =
  | { readonly k: "v0"; readonly n: number; readonly right: C1 | undefined; readonly body: C3 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly left: C2 | undefined; readonly right: C1 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: C2 | undefined; readonly right: C3 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly body: C2 | undefined; readonly left: C3 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly left: C1 | undefined; readonly next: C1 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly left: C2 | undefined; readonly body: C0 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly left: C0 | undefined; readonly next: C3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: C1 | undefined; readonly right: C2 | undefined }
export type D0 =
  | { readonly k: "v0"; readonly n: number; readonly right: D0 | undefined; readonly body: D2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly left: D3 | undefined; readonly right: D3 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: D0 | undefined; readonly left: D3 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: D3 | undefined; readonly right: D0 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly next: D1 | undefined; readonly right: D0 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: D0 | undefined; readonly left: D0 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly left: D1 | undefined; readonly right: D3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: D1 | undefined; readonly body: D3 | undefined }
export type D1 =
  | { readonly k: "v0"; readonly n: number; readonly next: D1 | undefined; readonly body: D2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: D1 | undefined; readonly body: D3 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly body: D3 | undefined; readonly left: D0 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly right: D2 | undefined; readonly body: D0 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly body: D3 | undefined; readonly next: D1 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: D3 | undefined; readonly right: D3 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly left: D1 | undefined; readonly right: D3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly next: D1 | undefined; readonly body: D2 | undefined }
export type D2 =
  | { readonly k: "v0"; readonly n: number; readonly body: D3 | undefined; readonly left: D0 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: D3 | undefined; readonly body: D2 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: D0 | undefined; readonly body: D3 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: D3 | undefined; readonly right: D1 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly right: D1 | undefined; readonly body: D0 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly right: D1 | undefined; readonly body: D3 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly body: D2 | undefined; readonly next: D3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly body: D0 | undefined; readonly next: D3 | undefined }
export type D3 =
  | { readonly k: "v0"; readonly n: number; readonly right: D1 | undefined; readonly body: D3 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly left: D2 | undefined; readonly right: D1 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: D2 | undefined; readonly right: D3 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly body: D2 | undefined; readonly left: D3 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly left: D1 | undefined; readonly next: D1 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly left: D2 | undefined; readonly body: D0 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly left: D0 | undefined; readonly next: D3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: D1 | undefined; readonly right: D2 | undefined }
export function medium(x: C0): D0 {
  return x
}

/** 6 types of 12 variants, the size of a syntax tree. */
export type E0 =
  | { readonly k: "v0"; readonly n: number; readonly left: E0 | undefined; readonly next: E2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: E5 | undefined; readonly body: E2 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly body: E1 | undefined; readonly next: E4 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: E5 | undefined; readonly body: E1 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly next: E3 | undefined; readonly body: E5 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: E3 | undefined; readonly next: E4 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly body: E0 | undefined; readonly left: E2 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly next: E3 | undefined; readonly right: E3 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly right: E1 | undefined; readonly body: E1 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly right: E1 | undefined; readonly left: E2 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly right: E4 | undefined; readonly left: E4 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly body: E5 | undefined; readonly next: E4 | undefined }
export type E1 =
  | { readonly k: "v0"; readonly n: number; readonly right: E3 | undefined; readonly next: E5 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly body: E2 | undefined; readonly next: E2 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: E3 | undefined; readonly left: E5 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly next: E4 | undefined; readonly body: E1 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly next: E3 | undefined; readonly right: E4 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: E3 | undefined; readonly next: E3 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly body: E5 | undefined; readonly next: E4 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly next: E5 | undefined; readonly right: E1 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly body: E1 | undefined; readonly next: E4 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly body: E2 | undefined; readonly right: E2 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly next: E5 | undefined; readonly right: E1 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly next: E2 | undefined; readonly body: E5 | undefined }
export type E2 =
  | { readonly k: "v0"; readonly n: number; readonly left: E5 | undefined; readonly right: E0 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: E0 | undefined; readonly body: E0 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly left: E4 | undefined; readonly right: E1 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: E1 | undefined; readonly body: E2 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly right: E0 | undefined; readonly left: E3 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly left: E2 | undefined; readonly next: E2 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly right: E5 | undefined; readonly left: E0 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: E0 | undefined; readonly next: E0 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly left: E0 | undefined; readonly body: E2 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly body: E1 | undefined; readonly left: E5 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly right: E5 | undefined; readonly body: E0 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly next: E0 | undefined; readonly body: E1 | undefined }
export type E3 =
  | { readonly k: "v0"; readonly n: number; readonly right: E0 | undefined; readonly left: E2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly left: E2 | undefined; readonly right: E3 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly left: E3 | undefined; readonly right: E4 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: E3 | undefined; readonly right: E4 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly right: E1 | undefined; readonly next: E0 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: E0 | undefined; readonly left: E3 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly right: E4 | undefined; readonly body: E3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly next: E2 | undefined; readonly body: E1 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly body: E2 | undefined; readonly right: E4 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly next: E0 | undefined; readonly body: E5 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly right: E0 | undefined; readonly body: E2 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly left: E1 | undefined; readonly next: E1 | undefined }
export type E4 =
  | { readonly k: "v0"; readonly n: number; readonly left: E5 | undefined; readonly right: E1 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly left: E1 | undefined; readonly next: E5 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: E2 | undefined; readonly left: E0 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly right: E4 | undefined; readonly body: E5 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly body: E5 | undefined; readonly right: E3 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: E0 | undefined; readonly next: E1 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly left: E3 | undefined; readonly right: E1 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: E5 | undefined; readonly body: E0 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly right: E0 | undefined; readonly left: E0 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly right: E0 | undefined; readonly left: E1 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly left: E5 | undefined; readonly body: E3 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly next: E4 | undefined; readonly right: E5 | undefined }
export type E5 =
  | { readonly k: "v0"; readonly n: number; readonly next: E5 | undefined; readonly left: E1 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly next: E4 | undefined; readonly right: E0 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly left: E4 | undefined; readonly right: E4 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly right: E5 | undefined; readonly left: E3 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly body: E4 | undefined; readonly left: E0 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: E5 | undefined; readonly right: E2 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly body: E5 | undefined; readonly left: E3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: E2 | undefined; readonly next: E1 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly left: E0 | undefined; readonly right: E3 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly next: E1 | undefined; readonly right: E4 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly left: E2 | undefined; readonly next: E0 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly body: E5 | undefined; readonly right: E0 | undefined }
export type F0 =
  | { readonly k: "v0"; readonly n: number; readonly left: F0 | undefined; readonly next: F2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: F5 | undefined; readonly body: F2 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly body: F1 | undefined; readonly next: F4 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: F5 | undefined; readonly body: F1 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly next: F3 | undefined; readonly body: F5 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: F3 | undefined; readonly next: F4 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly body: F0 | undefined; readonly left: F2 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly next: F3 | undefined; readonly right: F3 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly right: F1 | undefined; readonly body: F1 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly right: F1 | undefined; readonly left: F2 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly right: F4 | undefined; readonly left: F4 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly body: F5 | undefined; readonly next: F4 | undefined }
export type F1 =
  | { readonly k: "v0"; readonly n: number; readonly right: F3 | undefined; readonly next: F5 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly body: F2 | undefined; readonly next: F2 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: F3 | undefined; readonly left: F5 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly next: F4 | undefined; readonly body: F1 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly next: F3 | undefined; readonly right: F4 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: F3 | undefined; readonly next: F3 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly body: F5 | undefined; readonly next: F4 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly next: F5 | undefined; readonly right: F1 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly body: F1 | undefined; readonly next: F4 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly body: F2 | undefined; readonly right: F2 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly next: F5 | undefined; readonly right: F1 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly next: F2 | undefined; readonly body: F5 | undefined }
export type F2 =
  | { readonly k: "v0"; readonly n: number; readonly left: F5 | undefined; readonly right: F0 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly right: F0 | undefined; readonly body: F0 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly left: F4 | undefined; readonly right: F1 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: F1 | undefined; readonly body: F2 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly right: F0 | undefined; readonly left: F3 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly left: F2 | undefined; readonly next: F2 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly right: F5 | undefined; readonly left: F0 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: F0 | undefined; readonly next: F0 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly left: F0 | undefined; readonly body: F2 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly body: F1 | undefined; readonly left: F5 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly right: F5 | undefined; readonly body: F0 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly next: F0 | undefined; readonly body: F1 | undefined }
export type F3 =
  | { readonly k: "v0"; readonly n: number; readonly right: F0 | undefined; readonly left: F2 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly left: F2 | undefined; readonly right: F3 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly left: F3 | undefined; readonly right: F4 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly left: F3 | undefined; readonly right: F4 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly right: F1 | undefined; readonly next: F0 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: F0 | undefined; readonly left: F3 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly right: F4 | undefined; readonly body: F3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly next: F2 | undefined; readonly body: F1 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly body: F2 | undefined; readonly right: F4 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly next: F0 | undefined; readonly body: F5 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly right: F0 | undefined; readonly body: F2 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly left: F1 | undefined; readonly next: F1 | undefined }
export type F4 =
  | { readonly k: "v0"; readonly n: number; readonly left: F5 | undefined; readonly right: F1 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly left: F1 | undefined; readonly next: F5 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly next: F2 | undefined; readonly left: F0 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly right: F4 | undefined; readonly body: F5 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly body: F5 | undefined; readonly right: F3 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: F0 | undefined; readonly next: F1 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly left: F3 | undefined; readonly right: F1 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: F5 | undefined; readonly body: F0 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly right: F0 | undefined; readonly left: F0 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly right: F0 | undefined; readonly left: F1 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly left: F5 | undefined; readonly body: F3 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly next: F4 | undefined; readonly right: F5 | undefined }
export type F5 =
  | { readonly k: "v0"; readonly n: number; readonly next: F5 | undefined; readonly left: F1 | undefined }
  | { readonly k: "v1"; readonly n: number; readonly next: F4 | undefined; readonly right: F0 | undefined }
  | { readonly k: "v2"; readonly n: number; readonly left: F4 | undefined; readonly right: F4 | undefined }
  | { readonly k: "v3"; readonly n: number; readonly right: F5 | undefined; readonly left: F3 | undefined }
  | { readonly k: "v4"; readonly n: number; readonly body: F4 | undefined; readonly left: F0 | undefined }
  | { readonly k: "v5"; readonly n: number; readonly body: F5 | undefined; readonly right: F2 | undefined }
  | { readonly k: "v6"; readonly n: number; readonly body: F5 | undefined; readonly left: F3 | undefined }
  | { readonly k: "v7"; readonly n: number; readonly left: F2 | undefined; readonly next: F1 | undefined }
  | { readonly k: "v8"; readonly n: number; readonly left: F0 | undefined; readonly right: F3 | undefined }
  | { readonly k: "v9"; readonly n: number; readonly next: F1 | undefined; readonly right: F4 | undefined }
  | { readonly k: "v10"; readonly n: number; readonly left: F2 | undefined; readonly next: F0 | undefined }
  | { readonly k: "v11"; readonly n: number; readonly body: F5 | undefined; readonly right: F0 | undefined }
export function large(x: E0): F0 {
  return x
}

/** Into a record: the variants land in one declaration. */
export type G0 =
  | { readonly k: "v0"; readonly next: G0 | undefined }
  | { readonly k: "v1"; readonly next: G1 | undefined }
export type G1 =
  | { readonly k: "v0"; readonly next: G1 | undefined }
  | { readonly k: "v1"; readonly next: G0 | undefined }
export interface Link {
  readonly next: Link | undefined
}
export function linked(x: G0): Link {
  return x
}
