// Pure positioning of a popover next to an anchor rectangle (viewport coordinates).
// Returns { left, top, side: 'top'|'bottom'|'left'|'right', arrow } where `arrow` is the
// arrow offset along the popover edge facing the anchor.

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export function placePopover(a, size, vp, { margin = 8, gap = 12 } = {}) {
  const cx = (a.left + a.right) / 2;
  const cy = (a.top + a.bottom) / 2;
  const { width: w, height: h } = size;
  const horizontal = (top, side) => {
    const left = clamp(cx - w / 2, margin, vp.width - w - margin);
    return { left, top, side, arrow: clamp(cx - left, 16, w - 16) };
  };
  const vertical = (left, side) => {
    const top = clamp(cy - h / 2, margin, vp.height - h - margin);
    return { left, top, side, arrow: clamp(cy - top, 16, h - 16) };
  };
  const above = a.top - gap - h;
  if (above >= margin) return horizontal(above, 'top');
  const below = a.bottom + gap;
  if (below + h <= vp.height - margin) return horizontal(below, 'bottom');
  if (a.right + gap + w <= vp.width - margin) return vertical(a.right + gap, 'right');
  if (a.left - gap - w >= margin) return vertical(a.left - gap - w, 'left');
  return horizontal(clamp(below, margin, vp.height - h - margin), 'bottom');
}
