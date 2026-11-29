---
title: Help while typing
---

You don't need to know LaTeX by heart. Three helpers type it for you.

## 1. Suggestions

Type a backslash and the first letters of a command, for example `\fr`. A list appears
with the command and a preview. Press **Enter**: Type-o-maths writes `\frac{}{}`.
**Tab** then jumps from one box to the next.

**Try it** at the end of the formula below: type `\sq`, pick `\sqrt`, then type `2`.

$$
x =
$$

## 2. The Symbols palette

Click **Symbols** at the bottom right (⌘⇧P on a Mac, Ctrl+Shift+P on Windows). Its tabs
hold Greek letters, operators, vectors, derivatives, units… One click inserts the
symbol. If you selected some text first, it goes into the symbol's first box.

## 3. The Insert menu

| Menu item                 | Mac  | Windows        |
|---------------------------|------|----------------|
| Inline Math `$…$`         | ⌘M   | Ctrl+M         |
| Display Math `$$…$$`      | ⌘⇧M  | Ctrl+Shift+M   |
| Numbered Equation         | ⌘⌥M  | Ctrl+Alt+M     |
| Graph                     | ⌘⇧G  | Ctrl+Shift+G   |
| Image…                    | ⌘⇧I  | Ctrl+Shift+I   |

Select a formula you typed without dollars and press ⌘M (Ctrl+M): it becomes maths.

## 4. Tidy source

Press ⌘S (Ctrl+S): before saving, Type-o-maths tidies the source of the exercise. It
puts spaces around `=`, `+` and `-` in formulas, indents equations and aligns the `&`
of `aligned` blocks, and leaves a blank line around titles and equations. What you see
on the right does not change, and ⌘Z (Ctrl+Z) undoes it. *Edit → Format Document*
(⌘⇧F, Ctrl+Shift+F) does the same without saving; `format: manual` in the settings
block turns it off for ⌘S.
