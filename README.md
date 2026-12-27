# Trust Issues

A troll platformer in the style of Level Devil: 40 rooms in 8 worlds, and every room lies to you.
Plain JavaScript and canvas, with no build step and no dependencies.

Play: https://level-devil.game.byap.dev

- **Run it:** open `index.html` in a browser.
- **Edit rooms:** they are all data in `js/levels.js`.
- **Check rooms:** `node tools/solve.js` searches every room for a way to finish it. Add room numbers (`3-4 5-1`) to check only those.
- **Deploy:** `npx wrangler deploy`. Only `index.html`, `css/` and `js/` are uploaded.

| File | What it does |
|---|---|
| `js/engine.js` | Physics, traps and triggers. No drawing, so it also runs in Node. |
| `js/levels.js` | Every room |
| `js/render.js` | Drawing |
| `js/audio.js` | Synthesised sound effects |
| `js/main.js` | Input, door hub, saving, menus |
| `media/` | Gameplay videos |
