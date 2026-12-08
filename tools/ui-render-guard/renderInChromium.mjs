// Zero-backend Playwright Chromium render assertion helper (Node 22 built-ins only).

const DEFAULT_VIEWPORTS = [1440, 390];
const DEFAULT_HEIGHT = 900;

export function buildHtmlDocument(html, css = '') {
  const styleTag = css ? `<style>${css}</style>` : '';
  if (/<html[\s>]/i.test(html)) {
    if (!styleTag) return html;
    if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${styleTag}</head>`);
    return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${styleTag}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${styleTag}</head><body>${html}</body></html>`;
}

export function findUnresolvedCssVars(cssText, definedVars = []) {
  const defined = new Set(definedVars);
  for (const match of cssText.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) {
    defined.add(match[1]);
  }
  const unresolved = new Set();
  for (const match of cssText.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)\s*(,)?/g)) {
    const [, token, hasFallback] = match;
    if (!hasFallback && !defined.has(token)) unresolved.add(token);
  }
  return [...unresolved].sort();
}

export function evaluateSnapshotFindings(snapshot, width) {
  const violations = [];
  if (snapshot.scrollWidth > snapshot.innerWidth) {
    violations.push(`viewport ${width}px: horizontal overflow (scrollWidth ${snapshot.scrollWidth} > innerWidth ${snapshot.innerWidth})`);
  }
  for (const token of snapshot.unresolvedStyleRefs || []) {
    violations.push(`viewport ${width}px: unresolved CSS custom property ${token}`);
  }
  for (const el of snapshot.closedDialogs || []) {
    violations.push(`viewport ${width}px: element with [data-state="closed"] holds role="dialog" (${el})`);
  }
  for (const el of snapshot.closedInvisibleClickables || []) {
    violations.push(`viewport ${width}px: element with [data-state="closed"] is clickable at opacity: 0 (${el})`);
  }
  return violations;
}

// Executed inside Playwright's browser context via page.evaluate().
export function collectDomAudit() {
  const label = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls}`;
  };
  const defined = new Set();
  const refs = new Set();
  const rootStyle = getComputedStyle(document.documentElement);
  for (let i = 0; i < rootStyle.length; i++) if (rootStyle[i].startsWith('--')) defined.add(rootStyle[i]);
  const scanCss = (txt) => {
    for (const m of txt.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) defined.add(m[1]);
    for (const m of txt.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)\s*(,)?/g)) if (!m[2]) refs.add(m[1]);
  };
  for (const sheet of [...document.styleSheets]) {
    try { for (const r of [...sheet.cssRules]) scanCss(r.cssText || ''); } catch { /* cross-origin */ }
  }
  for (const el of document.querySelectorAll('[style]')) scanCss(el.getAttribute('style') || '');

  const closedDialogs = [];
  const closedInvisibleClickables = [];
  for (const el of document.querySelectorAll('[data-state="closed"]')) {
    const cs = getComputedStyle(el);
    if (el.getAttribute('role') === 'dialog' && cs.display !== 'none' && !el.hidden) closedDialogs.push(label(el));
    if (cs.opacity === '0' && cs.pointerEvents !== 'none' && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.hidden) {
      closedInvisibleClickables.push(label(el));
    }
  }
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    definedVars: [...defined].sort(),
    unresolvedStyleRefs: [...refs].filter((v) => !defined.has(v)).sort(),
    closedDialogs,
    closedInvisibleClickables,
  };
}

export async function assertRenderedHtml(page, { html, css = '', viewports = DEFAULT_VIEWPORTS, height = DEFAULT_HEIGHT } = {}) {
  const pageErrors = [];
  const consoleErrors = [];
  const onPageError = (err) => pageErrors.push(err?.message || String(err));
  const onConsole = (msg) => {
    if (msg?.type?.() === 'error') consoleErrors.push(msg.text());
  };

  page.on('pageerror', onPageError);
  page.on('console', onConsole);
  const violations = [];
  const doc = buildHtmlDocument(html || '', css);

  try {
    for (const width of viewports) {
      await page.setViewportSize({ width, height });
      await page.setContent(doc, { waitUntil: 'load' });
      const snapshot = await page.evaluate(collectDomAudit);
      const staticUnresolved = findUnresolvedCssVars(css, snapshot.definedVars || []);
      const merged = {
        ...snapshot,
        unresolvedStyleRefs: [...new Set([...(snapshot.unresolvedStyleRefs || []), ...staticUnresolved])].sort(),
      };
      violations.push(...evaluateSnapshotFindings(merged, width));
    }
  } finally {
    page.off('pageerror', onPageError);
    page.off('console', onConsole);
  }

  for (const msg of pageErrors) violations.push(`pageerror: ${msg}`);
  for (const msg of consoleErrors) violations.push(`console.error: ${msg}`);

  if (violations.length > 0) {
    const error = new Error(`UI render guard failed (${violations.length} violation(s)):\n- ${violations.join('\n- ')}`);
    error.report = { ok: false, viewports, violations };
    throw error;
  }
  return { ok: true, viewports, violations: [] };
}
