# danswebsite.com

A showcase site built entirely with Claude Code from plain-English requests: an animated
hero, four interactive demos (Shark Dash game, color palette generator, reaction-time test,
loan calculator)
and the story of how the site was made.

Plain HTML, CSS and vanilla JavaScript: no build step and no dependencies.

| File | Purpose |
|---|---|
| `index.html` | Page content |
| `styles.css` | Styles, dark/light themes, responsive layout |
| `script.js` | Theme toggle, typing animation, palette, reaction and loan demos |
| `shark.js` | Shark Dash, the underwater side-scrolling game (canvas) |

## Cloudflare Pages settings

- Production branch: `main`
- Framework preset: None
- Build command: *(leave empty)*
- Build output directory: `/`

## Updating

When you change `styles.css`, `script.js` or `shark.js`, bump the `?v=` number on its link in
`index.html` (e.g. `?v=6` to `?v=7`) so phones download the new version instead of a cached one.
