---
title: Settings and PDF
subtitle: The block at the top of the file
date: today
paper: A4
---

## The settings block

The lines between the two `---` at the top of this file are its **settings**:

- `title`, `subtitle` and `date` make the title block of the first page
  (`date: today` writes today's date);
- `paper` chooses the page format: `A4` (the default), `A5`, `A3`, `Letter`, `Legal`,
  or `A4 landscape`.

**Try it:** change `paper: A4` to `paper: A5` and look at the page on the right.

## Settings shared by a whole library

This library has a file named `typeomaths.yaml` in its main folder. It gives the
author, the class, and the **header and footer** of every page:

```yaml
author: Your Name
class: MPSI 2
header:
  left: "{author} — {class}"
  right: "{title}"
footer:
  center: "{page} / {pages}"
```

Open it with any text editor and put your own name: every exercise of the library
follows. An exercise can still override any of these lines in its own settings block.

## Pages

The preview shows the pages as they will be printed, each with its header and footer.
To start a new page, for example before the next exercise, write `\newpage` alone on
its line.

## Export to PDF

*File → Export PDF…* (⌘E on a Mac, Ctrl+E on Windows), or the **Export PDF** button
at the bottom right. If a formula has a mistake, Type-o-maths shows it first.
