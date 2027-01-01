import TsLeanCarry.Give
import TsLeanCarry.Take

/-! `tsl-carry`: brings the declarations of a proof library to the program that judges them, as plain data (T-P6-474).

A compiled file of Lean is an image of its memory, and whoever opens it follows the pointers in it. The code of a library makes its
files, so a program that has opened one says nothing that is believed. Two programs stand between (`packages/cli/src/lean/carry.ts`):

- `tsl-carry give` opens the files, behind the wall, and writes what follows here;
- `tsl-carry take` reads that and writes compiled files of its own, which the judge opens in the place of the library's.

The form. It begins with `TsLeanCarry.form`. Then come entries: a byte that says the kind, and its fields. A number has seven bits in
each byte, the lowest first, and the highest bit of a byte says that another follows. A text is the number of its bytes and its UTF-8. A
list is the number of its elements and these. Names, levels and terms are numbered in the order in which they come, each of the three by
itself, and are meant by that number. So an entry names only what stands before it, and no number can be given twice. The name 0 is the
empty one, and the level 0 is `0`.

    1 name text · 2 name number             a name, a part longer
    3 level · 4 level level · 5 level level · 6 name
                                            `succ`, `max`, `imax`, a parameter
    10 number · 11 level · 12 name levels · 13 term term
                                            a bound variable, a sort, a constant, an application
    14-17 name term term · 18-21 name term term
                                            `fun` and `∀`, for the four kinds of arguments
    22 name term term term · 23 …           `let`, and one that does not depend on its value
    24 name number term · 25 number · 26 text
                                            a projection, a number, a text
    27 term (name value)*                   a term with metadata
    30-33, 35-37                            an axiom, a definition, a theorem, an opaque constant, a type, a constructor, a recursor
    40 name names                           a module with its imports; what follows is of it
    45-47                                   which constant is a matcher, which a structure, where a declaration stands in its source
    48 name number                          an extension that the module fills, and with how many entries
    50 number number number number          the end: how many modules, names, levels and terms there were

Of metadata, syntax is only marked. A term with a hole, and quotients of a library's own, have no form: the giver ends there. -/

unsafe def main : List String → IO UInt32
  | ["give", modules] => do TsLeanCarry.Give.run modules; return 0
  | ["take", data, request, out] => TsLeanCarry.Take.run data request out
  | _ => do IO.eprintln "tsl-carry give <modules> | tsl-carry take <data> <request> <folder>"; return 2
