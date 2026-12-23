---
category: Actions
---

The primary action. Full width, square corners, and it grows rather than clips.

Two rules are built into it rather than left to discipline:

- **CTAs are square.** `--ds-radius-cta` is 0. That is the look, not an
  oversight — do not add a radius.
- **CTAs grow, they never clip.** There is no `height`, no `nowrap` and no
  ellipsis anywhere in it, only `min-height`. Catalan runs 15–20% longer than
  English, so a label wraps to two lines and the button gets taller. Never
  constrain its height or truncate its label.

`variant`: `primary` (cream on official red), `secondary` (outline in the text
colour), `ghost` (text only), `destructive` (same outline as `secondary`; the
confirmation says what is lost).

`size`: `md` is the body face at `text-xl`, `sm` sits in a row next to what it
acts on, and `hero` is the display face, uppercase, for the one decision on an
entry screen.

Everything else is a plain `<button>` prop, `disabled` included.

```tsx
<Button size="hero">Entra</Button>
<Button variant="secondary" onClick={change}>Canvia la resposta</Button>
```

For a row of them — sí / potser / no — use `ButtonGroup`, which keeps them all
as tall as the tallest.
