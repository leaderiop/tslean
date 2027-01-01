---
date: 2027-01-01
task: T-P6-342
---

CCR-EL-824 — T-P6-342 (TSL-C3): the values that a row of `Effect` is given, and those it hands to a function, are at flow sites. A conversion there that fills an optional field or lands in a union was refused, `TSL-E500` for the argument of `Effect.succeed` and `Effect.fail` and `TSL-E512` for a callback, since nothing looked for a further key of the value. It is now translated where the value is exact, and refused `TSL-E305` where it is not. `Effect.fail<Fault>({ _tag: "Gone", id })` is translated. An object of a class on a channel is asked for the methods and get accessors of its class too, as CCR-EL-829 does outside the rows. `tsir/0.21` is kept: no key, node or kind changes.

## spec/components/005-tsir-v0.md

CCR-EL-824 — T-P6-342: §6.1, two rows of the rule `parameter` for the rows of `Effect`, and `handed`.

## spec/components/007-ownership-tier1.md

CCR-EL-824 — T-P6-342: *What a row of `Effect` hands over*, when the value on a channel of a computation is exact, and the classes that can have built it.

## spec/components/011-effect-adapter.md

CCR-EL-824 — T-P6-342: §10, the conversions of `succeed`, `fail`, `sync`, `map`, `flatMap` and `catch`, and of the parameter of a callback.
