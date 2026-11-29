// T-CHK-29 (C09.29): callable interfaces declared in ANOTHER module than their use (input.ts). A declared interface is read as a
// record wherever it is mapped, so its use is refused like the same-module `C2`, never mapped to a `fn` of its signature.

export interface Remote { (a: number): number }

export interface RemoteProps { (a: number): number; k: number }

export interface RemoteExt extends Remote { z: number }
