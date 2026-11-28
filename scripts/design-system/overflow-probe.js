/**
 * Overflow probe for horizon-blog-02f: run it in the browser on the built
 * /ui-kit.html (console, or a browser driver), once per width: set the window to
 * 320 and then 1440 px and pick the matching gallery viewport.
 *
 * It replaces the text of every h1-h6, a, p, span, li, td, th, button, label
 * and div leaf with a 120-character unbroken token, then reports each replaced
 * leaf whose rendered text ends past the content box that holds it (the leaf's
 * own for block-level elements, its nearest block ancestor for inline ones), or
 * past the gallery's preview frame. The text extent is measured with a Range
 * (a block's border box never grows with its text) and cross-checked against
 * the leaf's scrollWidth and clientWidth. That is the defect itself: text that
 * did not stay inside the container it was written into.
 *
 * Excluded, on purpose (each is a design decision, not a defect):
 *  - `pre` and anything inside it: code scrolls horizontally by design.
 *  - nowrap + text-overflow: ellipsis: a component that truncates keeps truncating.
 *  - line-clamp / -webkit-box: clamped text is cut by design.
 *  - the visually-hidden clip pattern (1px box, clip): not rendered.
 *  - the leaf, or an ancestor, that scrolls horizontally on purpose (overflow-x auto/scroll).
 *
 * Returns { token, replaced, frameRight, findings }; each finding names the
 * gallery entry, the element, and by how many pixels it overshoots.
 */
;(() => {
  // Same token as `unbreakableCopy` in src/design-system/gallery/content.ts (a browser script cannot import it).
  const TOKEN =
    'https://example.com/a/very/long/unbroken/path/with/no/spaces/at/all-a-very-long-tag-name-with-no-breaks-pneumonoultramic';
  const TEXT_SELECTOR = 'h1,h2,h3,h4,h5,h6,a,p,span,li,td,th,button,label,div';

  const leaves = [];
  for (const el of document.querySelectorAll(TEXT_SELECTOR)) {
    if (el.closest('pre, script, style, [data-probe-skip]')) continue;
    if (el.children.length > 0) continue;
    if (!el.textContent || !el.textContent.trim()) continue;
    if (el.getAttribute('aria-hidden') === 'true') continue;
    el.textContent = TOKEN;
    leaves.push(el);
  }

  const isHiddenClip = (style, box) =>
    (style.clip && style.clip !== 'auto') ||
    style.clipPath === 'inset(50%)' ||
    (box.width <= 1 && box.height <= 1);
  const isTruncating = (style) => style.textOverflow === 'ellipsis' && style.whiteSpace === 'nowrap';
  const isClamped = (style) =>
    (style.webkitLineClamp && style.webkitLineClamp !== 'none') || style.display === '-webkit-box';

  const blockAncestor = (el) => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (getComputedStyle(node).display !== 'inline') return node;
    }
    return document.body;
  };
  const scrollsOnPurpose = (el) => {
    for (let node = el; node; node = node.parentElement) {
      const overflowX = getComputedStyle(node).overflowX;
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
    return false;
  };
  const contentRight = (node) => {
    const style = getComputedStyle(node);
    return (
      node.getBoundingClientRect().right -
      parseFloat(style.paddingRight) -
      parseFloat(style.borderRightWidth)
    );
  };
  const path = (el) => {
    const parts = [];
    for (
      let node = el;
      node && node !== document.body && parts.length < 4;
      node = node.parentElement
    ) {
      const cls = (node.getAttribute('class') || '').split(' ').find((c) => c.startsWith('css-'));
      parts.unshift(`${node.tagName.toLowerCase()}${cls ? '.' + cls : ''}`);
    }
    return parts.join(' > ');
  };

  // The gallery's preview frame is the container under test: the page chrome
  // around it is wider than 320 px, so the window edge would flag everything.
  const frame = document.querySelector('[data-gallery-motion]');
  const frameRight = frame
    ? frame.getBoundingClientRect().right
    : document.documentElement.clientWidth;

  const findings = [];
  for (const el of leaves) {
    if (frame && !frame.contains(el)) continue;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (style.display === 'none' || isHiddenClip(style, box)) continue;
    if (isTruncating(style) || isClamped(style)) continue;
    if (scrollsOnPurpose(el)) continue;

    // A block's border box never grows with its text, so measure the text itself.
    const range = document.createRange();
    range.selectNodeContents(el);
    const textRight = range.getBoundingClientRect().right;
    const isInline = style.display === 'inline';
    const holder = isInline ? blockAncestor(el) : el;
    const limit = Math.min(contentRight(holder), frameRight);
    const scrollOvershoot = isInline || el.clientWidth === 0 ? 0 : el.scrollWidth - el.clientWidth;
    const overshoot = Math.round(Math.max(textRight - limit, scrollOvershoot));
    if (overshoot > 1) {
      const entryEl = el.closest('[id^="gallery-entry-"]');
      findings.push({
        entry: entryEl ? entryEl.id.replace('gallery-entry-', '') : 'outside-entry',
        path: path(el),
        whiteSpace: style.whiteSpace,
        overshoot,
      });
    }
  }

  return { token: TOKEN.length, replaced: leaves.length, frameRight, findings };
})();
