import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertRenderedHtml,
  buildHtmlDocument,
  findUnresolvedCssVars,
  evaluateSnapshotFindings,
} from '../tools/ui-render-guard/renderInChromium.mjs';

function makeMockPage({ snapshotByWidth = {}, emitPageError = null, emitConsoleError = null } = {}) {
  const listeners = new Map();
  const detached = [];
  let currentWidth = 1440;
  return {
    detached,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    off(event, fn) {
      detached.push(event);
      listeners.get(event)?.delete(fn);
    },
    async setViewportSize({ width }) {
      currentWidth = width;
    },
    async setContent() {
      if (emitPageError && currentWidth === 1440) {
        for (const fn of listeners.get('pageerror') || []) fn(new Error(emitPageError));
      }
      if (emitConsoleError && currentWidth === 1440) {
        for (const fn of listeners.get('console') || []) {
          fn({ type: () => 'error', text: () => emitConsoleError });
        }
      }
    },
    async evaluate() {
      return snapshotByWidth[currentWidth] || {
        scrollWidth: currentWidth,
        innerWidth: currentWidth,
        definedVars: ['--brand', '--surface'],
        unresolvedStyleRefs: [],
        closedDialogs: [],
        closedInvisibleClickables: [],
      };
    },
  };
}

test('buildHtmlDocument injects CSS into both fragments and full HTML documents', () => {
  const frag = buildHtmlDocument('<main>Hi</main>', '.x { color: red; }');
  assert.match(frag, /<!doctype html>/i);
  assert.match(frag, /\.x \{ color: red; \}/);
  assert.match(frag, /<main>Hi<\/main>/);

  const full = buildHtmlDocument('<!doctype html><html><head><title>T</title></head><body>Ok</body></html>', 'body { margin: 0; }');
  assert.match(full, /<style>body \{ margin: 0; \}<\/style><\/head>/);
});

test('findUnresolvedCssVars flags missing tokens without fallback and allows defined or fallback tokens', () => {
  const css = ':root { --brand: #111; } .a { color: var(--brand); background: var(--missing-bg); border-color: var(--opt, #ccc); }';
  const unresolved = findUnresolvedCssVars(css, ['--brand']);
  assert.deepEqual(unresolved, ['--missing-bg']);
});

test('assertRenderedHtml passes on clean render across [1440, 390] and cleans up listeners', async () => {
  const page = makeMockPage();
  const report = await assertRenderedHtml(page, {
    html: '<div class="card">Hello</div>',
    css: ':root { --brand: #222; } .card { color: var(--brand); }',
  });
  assert.equal(report.ok, true);
  assert.deepEqual(report.viewports, [1440, 390]);
  assert.deepEqual(report.violations, []);
  assert.ok(page.detached.includes('pageerror'));
  assert.ok(page.detached.includes('console'));
});

test('assertRenderedHtml rejects pageerror and console.error', async () => {
  const page = makeMockPage({ emitPageError: 'ReferenceError: boom', emitConsoleError: 'Failed to load font' });
  await assert.rejects(
    () => assertRenderedHtml(page, { html: '<div>Hi</div>' }),
    (err) => {
      assert.match(err.message, /pageerror: ReferenceError: boom/);
      assert.match(err.message, /console\.error: Failed to load font/);
      assert.ok(page.detached.includes('pageerror'));
      assert.ok(page.detached.includes('console'));
      return true;
    },
  );
});

test('assertRenderedHtml rejects horizontal overflow at 390px and unresolved CSS vars', async () => {
  const page = makeMockPage({
    snapshotByWidth: {
      390: {
        scrollWidth: 428,
        innerWidth: 390,
        definedVars: ['--brand'],
        unresolvedStyleRefs: ['--ghost-token'],
        closedDialogs: [],
        closedInvisibleClickables: [],
      },
    },
  });
  await assert.rejects(
    () => assertRenderedHtml(page, { html: '<div style="width:428px">Wide</div>', css: '.a { color: var(--ghost-token); }' }),
    (err) => {
      assert.match(err.message, /390px.*overflow.*428/i);
      assert.match(err.message, /--ghost-token/);
      return true;
    },
  );
});

test('evaluateSnapshotFindings rejects closed dialogs and invisible clickable closed elements', () => {
  const violations = evaluateSnapshotFindings({
    scrollWidth: 1440,
    innerWidth: 1440,
    definedVars: [],
    unresolvedStyleRefs: [],
    closedDialogs: ['div#modal-1'],
    closedInvisibleClickables: ['button#ghost-cta'],
  }, 1440);
  assert.equal(violations.length, 2);
  assert.match(violations[0], /data-state="closed".*role="dialog".*div#modal-1/);
  assert.match(violations[1], /data-state="closed".*opacity: 0.*button#ghost-cta/);
});
