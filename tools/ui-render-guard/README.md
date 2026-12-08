# ui-render-guard

Zero-backend Playwright Chromium render-assertion helper that catches silent UI regressions in milliseconds before booting a full app server.

## Assertions enforced

`assertRenderedHtml(page, { html, css, viewports })` checks every viewport (default `[1440, 390]`):

1. Zero `pageerror` exceptions.
2. Zero `console.error` messages.
3. Zero horizontal overflow (`scrollWidth <= innerWidth`).
4. Zero unresolved `var(--...)` CSS custom properties (tokens without a definition or fallback).
5. Zero `[data-state="closed"]` elements still holding an active `role="dialog"` or remaining clickable at `opacity: 0`.

## Usage with Playwright

```js
import { test } from '@playwright/test';
import { assertRenderedHtml } from './tools/ui-render-guard/renderInChromium.mjs';

test('card component renders cleanly at desktop and mobile', async ({ page }) => {
  await assertRenderedHtml(page, {
    html: '<main class="card">Hello</main>',
    css: ':root { --ink: #111; } .card { color: var(--ink); max-width: 100%; }',
    viewports: [1440, 390],
  });
});
```

Listeners are always detached in `finally`, so `assertRenderedHtml` can safely run multiple times on the same `page` instance.
