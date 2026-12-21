# Phone top bar: a "More" menu

## Why
On a phone the top bar holds six buttons, which squeeze the pattern name to about 23 px (one letter). Alissa wants to see the name.

## Goals
- At phone widths (under 600 px) the pattern name gets at least 120 px.
- Knit, the action used most on a phone, stays one tap away.
- Nothing becomes unreachable: 3D view, Print / PDF, Export PNG and Settings stay available.

## Non-goals
- No change above 600 px.
- No change to knit mode itself or to the 3D pane.

## Anti-goals
- Taking chart height away on a phone.
- A menu that lists actions that wouldn't work right now.

## Approaches
- **A. A "More" (⋯) menu** holding 3D view, Print / PDF, Export PNG, Settings. Most room for the name, no height lost; those four cost two taps. **Picked by Alissa.**
- B. Two rows: name row plus a button row. Everything one tap, but about 44 px less chart.
- C. Icons, with Print in the Settings panel. Name gets only about 110 px.

## Design
- Under 600 px the bar shows Home, Patterns, the name (takes the spare room), the filled Knit button, and a ⋯ button (`aria-label="More"`, `aria-haspopup="menu"`, `aria-expanded`). 3D, Print, Export and Settings buttons are hidden there.
- The ⋯ menu drops down under the button. Items: 3D view, Print / PDF, Export PNG, Settings. Each runs its desktop button's action (it clicks that button). An item shows only when its desktop button isn't `hidden`.
- Closes on picking an item, tapping outside, or Escape (focus returns to ⋯). Arrow keys move between items; rows are at least 44 px. It rises in like other pop-ups, with no motion under reduced motion.

## Left to the builder
- Markup and file placement (a small `js/topmenu.js`), styles in `css/app.css`.
