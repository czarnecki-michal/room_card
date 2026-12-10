// Furniture from Sweet Home 3D: what a piece is (from its name / catalog id),
// a simple top-view symbol for the 2D plan and a box for the 3D view.
// Plan units are cm; a piece is centred on (x, y), `width` runs along its own x
// axis and `depth` along its y axis, its back is at -depth/2 (Sweet Home convention).

const KINDS = [
  ['lamp', /lamp|light|lampk|kinkiet|żyrandol|zyrandol|spot|halogen/i],
  ['bed', /\bbed|łóżk|lozk|łoże/i],
  ['sofa', /sofa|kanap|canap|couch|settee|narożnik/i],
  ['armchair', /armchair|fotel(?!\s*biur)|pouf|pufa/i],
  ['chair', /chair|krzes|stool|taboret|fotel\s*biur/i],
  ['desk', /desk|biurk/i],
  ['table', /table|stół|stol(?!ec)|stolik|vangsta/i],
  ['bath', /bath(?!room)|wann/i],
  ['shower', /shower|prysznic|kabin/i],
  ['toilet', /toilet|\bwc\b|sedes|muszl|bidet/i],
  ['sink', /sink|umywal|zlew|lavabo|washbasin/i],
  ['hob', /hob|płyt|plyt|cooktop|kuchenk/i],
  ['appliance', /fridge|frigo|lodówk|lodowk|oven|piekarn|dishwasher|zmywark|washing|pralk|dryer|suszark|microwave|mikrofal/i],
  ['tv', /\btv\b|telewiz|ecran|screen|monitor|ekran/i],
  ['plant', /plant|roślin|roslin|kwiat|flower|palm/i],
  ['curtain', /curtain|zasłon|zaslon|firan|blind|roleta/i],
  ['radiator', /radiator|kaloryfer|grzejnik/i],
  ['rug', /rug|carpet|dywan/i],
  ['storage', /wardrobe|szaf|armoire|garderob|cabinet|dresser|komod|bookcase|regał|regal|shelf|półk|polk|besta|cucina|kitchen|szuflad|cassett|counter|blat|drawer/i],
];

export function furnitureKind(f) {
  if (f.light) return 'lamp';
  const text = `${f.name || ''} ${f.catalog || ''}`;
  for (const [kind, re] of KINDS) if (re.test(text)) return kind;
  return 'other';
}

// Heights for plans imported before heights were kept.
const DEFAULT_HEIGHT = {
  bed: 55, sofa: 85, armchair: 85, chair: 85, desk: 75, table: 75, bath: 60, shower: 200,
  toilet: 75, sink: 85, hob: 2, appliance: 90, tv: 60, plant: 90, curtain: 220, radiator: 60,
  rug: 1, storage: 200, lamp: 40, other: 70,
};

const n = (v) => Math.round(v * 10) / 10;

// Too small to see on a flat plan (mouse, keyboard, …).
export function isTiny(f) {
  return (f.width || 0) * (f.depth || 0) < 200;
}

// Top-view symbol, in the piece's own frame (centre at 0,0).
function symbol(kind, w, d) {
  const x0 = n(-w / 2), y0 = n(-d / 2);
  const box = (cls = 'f-base', rx = 2) => `<rect class="${cls}" x="${x0}" y="${y0}" width="${n(w)}" height="${n(d)}" rx="${rx}"/>`;
  const line = (ax, ay, bx, by) => `<line class="f-line" x1="${n(ax)}" y1="${n(ay)}" x2="${n(bx)}" y2="${n(by)}"/>`;
  const rect = (x, y, rw, rh, rx = 3) => `<rect class="f-line" x="${n(x)}" y="${n(y)}" width="${n(rw)}" height="${n(rh)}" rx="${rx}"/>`;
  switch (kind) {
    case 'bed': {
      const two = w >= 120;
      const pw = two ? w / 2 - 9 : w - 12;
      const ph = Math.min(28, d * 0.16);
      const pillows = (two ? [-w / 2 + 6, 3] : [-w / 2 + 6]).map((x) => rect(x, -d / 2 + 6, pw, ph, 5)).join('');
      return box() + pillows + line(-w / 2, -d / 2 + ph + 14, w / 2, -d / 2 + ph + 14);
    }
    case 'sofa':
    case 'armchair': {
      const back = Math.min(22, d * 0.3);
      const arm = Math.min(18, w * 0.14);
      return box('f-base', 6) + rect(-w / 2, -d / 2, w, back, 5) + rect(-w / 2, -d / 2, arm, d, 5) + rect(w / 2 - arm, -d / 2, arm, d, 5);
    }
    case 'chair':
      return box('f-base', 5) + line(-w / 2 + 3, -d / 2 + 5, w / 2 - 3, -d / 2 + 5);
    case 'bath':
      return box('f-base', 4) + rect(-w / 2 + 7, -d / 2 + 7, w - 14, d - 14, Math.min(w, d) / 3);
    case 'shower':
      return box() + line(-w / 2, -d / 2, w / 2, d / 2) + line(w / 2, -d / 2, -w / 2, d / 2);
    case 'toilet': {
      const tank = Math.min(18, d * 0.3);
      return rect(-w / 2, -d / 2, w, tank, 2).replace('f-line', 'f-base')
        + `<ellipse class="f-base" cx="0" cy="${n(tank / 2)}" rx="${n(w * 0.38)}" ry="${n((d - tank) / 2)}"/>`;
    }
    case 'sink':
      return box('f-base', 4) + `<ellipse class="f-line" cx="0" cy="${n(d * 0.05)}" rx="${n(w * 0.34)}" ry="${n(d * 0.3)}"/>`;
    case 'hob': {
      const r = Math.min(w, d) * 0.16;
      return box('f-base', 2) + [[-1, -1], [1, -1], [-1, 1], [1, 1]]
        .map(([sx, sy]) => `<circle class="f-line" cx="${n((sx * w) / 4)}" cy="${n((sy * d) / 4)}" r="${n(r)}"/>`).join('');
    }
    case 'appliance':
      return box() + rect(-w / 2 + 5, -d / 2 + 5, w - 10, d - 10, 2);
    case 'tv':
      return box('f-solid', 1);
    case 'lamp': {
      const r = Math.min(w, d) / 2;
      return `<circle class="f-base" r="${n(r)}"/><circle class="f-line" r="${n(r * 0.4)}"/>`;
    }
    case 'plant': {
      const r = Math.min(w, d) / 2;
      return `<circle class="f-base" r="${n(r)}"/>` + [0, 1, 2, 3, 4]
        .map((i) => `<circle class="f-line" cx="${n(Math.cos(i * 1.257) * r * 0.45)}" cy="${n(Math.sin(i * 1.257) * r * 0.45)}" r="${n(r * 0.32)}"/>`).join('');
    }
    case 'curtain': {
      const k = Math.max(2, Math.round(w / 12));
      const pts = Array.from({ length: k + 1 }, (_, i) => `${n(-w / 2 + (w * i) / k)},${n(i % 2 ? d / 4 : -d / 4)}`).join(' ');
      return `<polyline class="f-line" points="${pts}"/>`;
    }
    case 'radiator': {
      const k = Math.max(2, Math.round(w / 10));
      return box() + Array.from({ length: k - 1 }, (_, i) => line(-w / 2 + (w * (i + 1)) / k, -d / 2, -w / 2 + (w * (i + 1)) / k, d / 2)).join('');
    }
    case 'rug':
      return box('f-rug', 2);
    case 'storage':
      // Doors are on the front (+depth/2).
      return box() + line(-w / 2, d / 2 - 4, w / 2, d / 2 - 4);
    default:
      return box();
  }
}

// Kinds whose drawn symbol says more than the model's silhouette.
const SYMBOL_KINDS = new Set(['bed', 'bath', 'hob', 'sink', 'lamp', 'curtain', 'radiator', 'rug']);

function shapeOf(plan, f) {
  return (f.shape && plan.shapes && plan.shapes[f.shape]) || null;
}

const ringsPath = (rings, w, d) => rings
  .map((r) => `M${r.map(([u, v]) => `${n(u * w)} ${n(v * d)}`).join(' L')}Z`).join(' ');

export function furnitureSvg(plan) {
  return (plan.furniture || [])
    .filter((f) => f.width > 0 && f.depth > 0 && !isTiny(f))
    .map((f) => {
      const kind = furnitureKind(f);
      const deg = n(((f.angle || 0) * 180) / Math.PI);
      // Hanging things (wall cabinets, pendant lamps) are drawn dashed.
      const high = (f.elevation || 0) >= 140 ? ' high' : '';
      const shape = shapeOf(plan, f);
      // The model's own silhouette (from Sweet Home) when it is more than a rectangle.
      const body = shape && Array.isArray(shape.top) && shape.top.length && !SYMBOL_KINDS.has(kind)
        ? `<path class="f-base" fill-rule="evenodd" d="${ringsPath(shape.top, f.width, f.depth)}"/>`
        : symbol(kind, f.width, f.depth);
      return `<g class="furn k-${kind}${high}" transform="translate(${n(f.x)} ${n(f.y)})${deg ? ` rotate(${deg})` : ''}">${body}</g>`;
    })
    .join('');
}

// Solids for the 3D view, optionally cut at a height (the card passes Infinity: whole pieces).
// A piece with a model shape becomes up to three slabs (bottom / middle / top third
// of its height), each a prism of that slice's outline; others are one box.
// Returns [{ x, y, angle, w, d, z0, z1, kind, color, rings }] (cm); rings null = box.
export function furnitureBoxes(plan, cut) {
  const out = [];
  for (const f of plan.furniture || []) {
    const kind = furnitureKind(f);
    if (!(f.width > 0 && f.depth > 0) || isTiny(f)) continue;
    if (kind === 'curtain' || (kind === 'lamp' && (f.elevation || 0) > 60)) continue; // hanging, would only clutter
    const z0 = f.elevation || 0;
    const h = f.height || DEFAULT_HEIGHT[kind] || 70;
    const base = { x: f.x, y: f.y, angle: f.angle || 0, w: f.width, d: f.depth, kind, color: f.color || null };
    const shape = shapeOf(plan, f);
    const bands = shape && Array.isArray(shape.bands) && shape.bands.length === 3 ? shape.bands : ['box', 'box', 'box'];
    // Neighbouring box slabs merge into one.
    const slabs = [];
    bands.forEach((b, i) => {
      if (Array.isArray(b) && !b.length) return;
      const lo = z0 + (h * i) / 3;
      const hi = z0 + (h * (i + 1)) / 3;
      const last = slabs[slabs.length - 1];
      if (b === 'box' && last && last.rings === null && Math.abs(last.z1 - lo) < 1e-6) last.z1 = hi;
      else slabs.push({ z0: lo, z1: hi, rings: b === 'box' ? null : b });
    });
    for (const s of slabs) {
      const z1 = Math.min(s.z1, cut);
      if (z1 - s.z0 < 0.5) continue;
      out.push({ ...base, z0: s.z0, z1, rings: s.rings });
    }
  }
  // Lower pieces first: things standing on a counter are drawn after it.
  return out.sort((a, b) => a.z0 - b.z0);
}
