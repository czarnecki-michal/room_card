var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// www/floorplan/labels.js
function pointInPolygon([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function rayDistance(p, d, pts) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0], ay = pts[j][1];
    const ex = pts[i][0] - ax, ey = pts[i][1] - ay;
    const den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const wx = ax - p[0], wy = ay - p[1];
    const t = (wx * ey - wy * ex) / den;
    const u = (wx * d[1] - wy * d[0]) / den;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}
function segmentsCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}
function boxFits(p, u, hw, hh, pts) {
  const v = [-u[1], u[0]];
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [p[0] + u[0] * hw * a + v[0] * hh * b, p[1] + u[1] * hw * a + v[1] * hh * b]);
  if (!c.every((q) => pointInPolygon(q, pts))) return false;
  for (let k = 0; k < 4; k++) {
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      if (segmentsCross(c[k], c[(k + 1) % 4], pts[j], pts[i])) return false;
    }
  }
  return true;
}
function labelLines(name) {
  const words = String(name).trim().split(/\s+/);
  const out = [[words.join(" ")]];
  for (let i = 1; i < words.length; i++) out.push([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
  return out;
}
function roomLabelLayout(room, { max = 26, min = 11, margin = 14 } = {}) {
  const pts = room.points;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const centre = room.center || [(x0 + x1) / 2, (y0 + y1) / 2];
  const N = 14;
  const cands = [];
  if (pointInPolygon(centre, pts)) cands.push(centre);
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const p = [x0 + (x1 - x0) * i / N, y0 + (y1 - y0) * j / N];
      if (pointInPolygon(p, pts)) cands.push(p);
    }
  }
  const diag = Math.hypot(x1 - x0, y1 - y0) || 1;
  let best = null;
  for (const angle of [0, -90]) {
    const u = angle ? [0, -1] : [1, 0];
    const v = [-u[1], u[0]];
    for (const lines of labelLines(room.name || "")) {
      const chars = Math.max(...lines.map((l) => l.length), 1);
      for (const p of cands) {
        const hw = Math.min(rayDistance(p, u, pts), rayDistance(p, [-u[0], -u[1]], pts)) - margin;
        const hh = Math.min(rayDistance(p, v, pts), rayDistance(p, [-v[0], -v[1]], pts)) - margin;
        if (hw <= 0 || hh <= 0) continue;
        let size = Math.min(max, 2 * hw / (chars * CHAR_W), 2 * hh / (lines.length * LINE_H));
        while (size > min * 0.6 && !boxFits(p, u, size * chars * CHAR_W / 2 + margin * 0.5, size * lines.length * LINE_H / 2 + margin * 0.5, pts)) size *= 0.9;
        const score = size * (angle ? 0.8 : 1) * (lines.length > 1 ? 0.85 : 1) - Math.hypot(p[0] - centre[0], p[1] - centre[1]) / diag * 3;
        if (!best || score > best.score) best = { score, x: p[0], y: p[1], size, angle, lines };
      }
    }
  }
  if (!best) return { x: centre[0], y: centre[1], size: min, angle: 0, lines: [room.name || ""] };
  return {
    x: Math.round(best.x * 10) / 10,
    y: Math.round(best.y * 10) / 10,
    size: Math.round(Math.max(min, Math.min(max, best.size)) * 10) / 10,
    angle: best.angle,
    lines: best.lines
  };
}
function wallHitsBox(w, [bx0, by0, bx1, by1]) {
  const t = (w.thickness || 10) / 2;
  const x0 = bx0 - t, y0 = by0 - t, x1 = bx1 + t, y1 = by1 + t;
  let a = 0, b = 1;
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
  for (const [p, q] of [[-dx, w.x1 - x0], [dx, x1 - w.x1], [-dy, w.y1 - y0], [dy, y1 - w.y1]]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) a = Math.max(a, r);
      else b = Math.min(b, r);
      if (a > b) return false;
    }
  }
  return true;
}
function badgeLabelSide({ x, y, r, w, h, gap }, walls, bounds) {
  const boxes = {
    below: [x - w / 2, y + r + gap, x + w / 2, y + r + gap + h],
    above: [x - w / 2, y - r - gap - h, x + w / 2, y - r - gap],
    right: [x + r + gap, y - h / 2, x + r + gap + w, y + h / 2],
    left: [x - r - gap - w, y - h / 2, x - r - gap, y + h / 2]
  };
  const inside = ([x0, y0, x1, y1]) => !bounds || x0 >= bounds.x && y0 >= bounds.y && x1 <= bounds.x + bounds.w && y1 <= bounds.y + bounds.h;
  for (const side of Object.keys(boxes)) {
    if (inside(boxes[side]) && !(walls || []).some((wall) => wallHitsBox(wall, boxes[side]))) return side;
  }
  return "below";
}
var CHAR_W, LINE_H;
var init_labels = __esm({
  "www/floorplan/labels.js"() {
    CHAR_W = 0.6;
    LINE_H = 1.2;
  }
});

// www/floorplan/furniture.js
function furnitureKind(f) {
  if (f.light) return "lamp";
  const text = `${f.name || ""} ${f.catalog || ""}`;
  for (const [kind, re] of KINDS) if (re.test(text)) return kind;
  return "other";
}
function isTiny(f) {
  return (f.width || 0) * (f.depth || 0) < 200;
}
function symbol(kind, w, d) {
  const x0 = n(-w / 2), y0 = n(-d / 2);
  const box = (cls = "f-base", rx = 2) => `<rect class="${cls}" x="${x0}" y="${y0}" width="${n(w)}" height="${n(d)}" rx="${rx}"/>`;
  const line = (ax, ay, bx, by) => `<line class="f-line" x1="${n(ax)}" y1="${n(ay)}" x2="${n(bx)}" y2="${n(by)}"/>`;
  const rect = (x, y, rw, rh, rx = 3) => `<rect class="f-line" x="${n(x)}" y="${n(y)}" width="${n(rw)}" height="${n(rh)}" rx="${rx}"/>`;
  switch (kind) {
    case "bed": {
      const two = w >= 120;
      const pw = two ? w / 2 - 9 : w - 12;
      const ph = Math.min(28, d * 0.16);
      const pillows = (two ? [-w / 2 + 6, 3] : [-w / 2 + 6]).map((x) => rect(x, -d / 2 + 6, pw, ph, 5)).join("");
      return box() + pillows + line(-w / 2, -d / 2 + ph + 14, w / 2, -d / 2 + ph + 14);
    }
    case "sofa":
    case "armchair": {
      const back = Math.min(22, d * 0.3);
      const arm = Math.min(18, w * 0.14);
      return box("f-base", 6) + rect(-w / 2, -d / 2, w, back, 5) + rect(-w / 2, -d / 2, arm, d, 5) + rect(w / 2 - arm, -d / 2, arm, d, 5);
    }
    case "chair":
      return box("f-base", 5) + line(-w / 2 + 3, -d / 2 + 5, w / 2 - 3, -d / 2 + 5);
    case "bath":
      return box("f-base", 4) + rect(-w / 2 + 7, -d / 2 + 7, w - 14, d - 14, Math.min(w, d) / 3);
    case "shower":
      return box() + line(-w / 2, -d / 2, w / 2, d / 2) + line(w / 2, -d / 2, -w / 2, d / 2);
    case "toilet": {
      const tank = Math.min(18, d * 0.3);
      return rect(-w / 2, -d / 2, w, tank, 2).replace("f-line", "f-base") + `<ellipse class="f-base" cx="0" cy="${n(tank / 2)}" rx="${n(w * 0.38)}" ry="${n((d - tank) / 2)}"/>`;
    }
    case "sink":
      return box("f-base", 4) + `<ellipse class="f-line" cx="0" cy="${n(d * 0.05)}" rx="${n(w * 0.34)}" ry="${n(d * 0.3)}"/>`;
    case "hob": {
      const r = Math.min(w, d) * 0.16;
      return box("f-base", 2) + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => `<circle class="f-line" cx="${n(sx * w / 4)}" cy="${n(sy * d / 4)}" r="${n(r)}"/>`).join("");
    }
    case "appliance":
      return box() + rect(-w / 2 + 5, -d / 2 + 5, w - 10, d - 10, 2);
    case "tv":
      return box("f-solid", 1);
    case "lamp": {
      const r = Math.min(w, d) / 2;
      return `<circle class="f-base" r="${n(r)}"/><circle class="f-line" r="${n(r * 0.4)}"/>`;
    }
    case "plant": {
      const r = Math.min(w, d) / 2;
      return `<circle class="f-base" r="${n(r)}"/>` + [0, 1, 2, 3, 4].map((i) => `<circle class="f-line" cx="${n(Math.cos(i * 1.257) * r * 0.45)}" cy="${n(Math.sin(i * 1.257) * r * 0.45)}" r="${n(r * 0.32)}"/>`).join("");
    }
    case "curtain": {
      const k = Math.max(2, Math.round(w / 12));
      const pts = Array.from({ length: k + 1 }, (_, i) => `${n(-w / 2 + w * i / k)},${n(i % 2 ? d / 4 : -d / 4)}`).join(" ");
      return `<polyline class="f-line" points="${pts}"/>`;
    }
    case "radiator": {
      const k = Math.max(2, Math.round(w / 10));
      return box() + Array.from({ length: k - 1 }, (_, i) => line(-w / 2 + w * (i + 1) / k, -d / 2, -w / 2 + w * (i + 1) / k, d / 2)).join("");
    }
    case "rug":
      return box("f-rug", 2);
    case "storage":
      return box() + line(-w / 2, d / 2 - 4, w / 2, d / 2 - 4);
    default:
      return box();
  }
}
function shapeOf(plan, f) {
  return f.shape && plan.shapes && plan.shapes[f.shape] || null;
}
function furnitureSvg(plan) {
  return (plan.furniture || []).filter((f) => f.width > 0 && f.depth > 0 && !isTiny(f)).map((f) => {
    const kind = furnitureKind(f);
    const deg = n((f.angle || 0) * 180 / Math.PI);
    const high = (f.elevation || 0) >= 140 ? " high" : "";
    const shape = shapeOf(plan, f);
    const body = shape && Array.isArray(shape.top) && shape.top.length && !SYMBOL_KINDS.has(kind) ? `<path class="f-base" fill-rule="evenodd" d="${ringsPath(shape.top, f.width, f.depth)}"/>` : symbol(kind, f.width, f.depth);
    return `<g class="furn k-${kind}${high}" transform="translate(${n(f.x)} ${n(f.y)})${deg ? ` rotate(${deg})` : ""}">${body}</g>`;
  }).join("");
}
function furnitureBoxes(plan, cut) {
  const out = [];
  for (const f of plan.furniture || []) {
    const kind = furnitureKind(f);
    if (!(f.width > 0 && f.depth > 0) || isTiny(f)) continue;
    if (kind === "curtain" || kind === "lamp" && (f.elevation || 0) > 60) continue;
    const z0 = f.elevation || 0;
    const h = f.height || DEFAULT_HEIGHT[kind] || 70;
    const base = { x: f.x, y: f.y, angle: f.angle || 0, w: f.width, d: f.depth, kind, color: f.color || null };
    const shape = shapeOf(plan, f);
    const bands = shape && Array.isArray(shape.bands) && shape.bands.length === 3 ? shape.bands : ["box", "box", "box"];
    const slabs = [];
    bands.forEach((b, i) => {
      if (Array.isArray(b) && !b.length) return;
      const lo = z0 + h * i / 3;
      const hi = z0 + h * (i + 1) / 3;
      const last = slabs[slabs.length - 1];
      if (b === "box" && last && last.rings === null && Math.abs(last.z1 - lo) < 1e-6) last.z1 = hi;
      else slabs.push({ z0: lo, z1: hi, rings: b === "box" ? null : b });
    });
    for (const s of slabs) {
      const z1 = Math.min(s.z1, cut);
      if (z1 - s.z0 < 0.5) continue;
      out.push({ ...base, z0: s.z0, z1, rings: s.rings });
    }
  }
  return out.sort((a, b) => a.z0 - b.z0);
}
var KINDS, DEFAULT_HEIGHT, n, SYMBOL_KINDS, ringsPath;
var init_furniture = __esm({
  "www/floorplan/furniture.js"() {
    KINDS = [
      ["lamp", /lamp|light|lampk|kinkiet|żyrandol|zyrandol|spot|halogen/i],
      ["bed", /\bbed|łóżk|lozk|łoże/i],
      ["sofa", /sofa|kanap|canap|couch|settee|narożnik/i],
      ["armchair", /armchair|fotel(?!\s*biur)|pouf|pufa/i],
      ["chair", /chair|krzes|stool|taboret|fotel\s*biur/i],
      ["desk", /desk|biurk/i],
      ["table", /table|stół|stol(?!ec)|stolik|vangsta/i],
      ["bath", /bath(?!room)|wann/i],
      ["shower", /shower|prysznic|kabin/i],
      ["toilet", /toilet|\bwc\b|sedes|muszl|bidet/i],
      ["sink", /sink|umywal|zlew|lavabo|washbasin/i],
      ["hob", /hob|płyt|plyt|cooktop|kuchenk/i],
      ["appliance", /fridge|frigo|lodówk|lodowk|oven|piekarn|dishwasher|zmywark|washing|pralk|dryer|suszark|microwave|mikrofal/i],
      ["tv", /\btv\b|telewiz|ecran|screen|monitor|ekran/i],
      ["plant", /plant|roślin|roslin|kwiat|flower|palm/i],
      ["curtain", /curtain|zasłon|zaslon|firan|blind|roleta/i],
      ["radiator", /radiator|kaloryfer|grzejnik/i],
      ["rug", /rug|carpet|dywan/i],
      ["storage", /wardrobe|szaf|armoire|garderob|cabinet|dresser|komod|bookcase|regał|regal|shelf|półk|polk|besta|cucina|kitchen|szuflad|cassett|counter|blat|drawer/i]
    ];
    DEFAULT_HEIGHT = {
      bed: 55,
      sofa: 85,
      armchair: 85,
      chair: 85,
      desk: 75,
      table: 75,
      bath: 60,
      shower: 200,
      toilet: 75,
      sink: 85,
      hob: 2,
      appliance: 90,
      tv: 60,
      plant: 90,
      curtain: 220,
      radiator: 60,
      rug: 1,
      storage: 200,
      lamp: 40,
      other: 70
    };
    n = (v) => Math.round(v * 10) / 10;
    SYMBOL_KINDS = /* @__PURE__ */ new Set(["bed", "bath", "hob", "sink", "lamp", "curtain", "radiator", "rug"]);
    ringsPath = (rings, w, d) => rings.map((r) => `M${r.map(([u, v]) => `${n(u * w)} ${n(v * d)}`).join(" L")}Z`).join(" ");
  }
});

// www/floorplan/plan-render.js
function viewBox(plan, padding = 30) {
  const b = plan.bounds;
  return {
    x: b.minX - padding,
    y: b.minY - padding,
    w: b.maxX - b.minX + 2 * padding,
    h: b.maxY - b.minY + 2 * padding
  };
}
function toPercent(vb, x, y) {
  return { left: (x - vb.x) / vb.w * 100, top: (y - vb.y) / vb.h * 100 };
}
function wallPath(wall) {
  const start = `M${n2(wall.x1)} ${n2(wall.y1)}`;
  if (!wall.arc) return `${start} L${n2(wall.x2)} ${n2(wall.y2)}`;
  const chord = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
  const radius = chord / (2 * Math.sin(Math.abs(wall.arc) / 2));
  const large = Math.abs(wall.arc) > Math.PI ? 1 : 0;
  const sweep = wall.arc > 0 ? 1 : 0;
  return `${start} A${n2(radius)} ${n2(radius)} 0 ${large} ${sweep} ${n2(wall.x2)} ${n2(wall.y2)}`;
}
function escapeHtml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function openingLine(o) {
  const dx = Math.cos(o.angle || 0) * o.width / 2;
  const dy = Math.sin(o.angle || 0) * o.width / 2;
  return `<line class="${o.kind === "window" ? "window" : "door"}" x1="${n2(o.x - dx)}" y1="${n2(o.y - dy)}" x2="${n2(o.x + dx)}" y2="${n2(o.y + dy)}"/>`;
}
function pointInPolygon2(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function findRoom(plan, x, y) {
  return plan.rooms.find((r) => pointInPolygon2(r.points, x, y)) || null;
}
function roomPath(r) {
  return "M" + r.points.map(([x, y]) => `${n2(x)} ${n2(y)}`).join(" L") + " Z";
}
function renderGlows(plan, glows) {
  const defs = [];
  const clips = /* @__PURE__ */ new Set();
  const circles = glows.map((g, i) => {
    const room = findRoom(plan, g.x, g.y);
    let r = 250;
    let clip = "";
    if (room) {
      const xs = room.points.map((p) => p[0]);
      const ys = room.points.map((p) => p[1]);
      r = Math.max(150, Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.75);
      if (!clips.has(room.id)) {
        clips.add(room.id);
        defs.push(`<clipPath id="clip-${escapeHtml(room.id)}"><path d="${roomPath(room)}"/></clipPath>`);
      }
      clip = ` clip-path="url(#clip-${escapeHtml(room.id)})"`;
    }
    defs.push(
      `<radialGradient id="glow-${i}"><stop offset="0" stop-color="rgb(255,196,107)" stop-opacity="1"/><stop offset="1" stop-color="rgb(255,196,107)" stop-opacity="0"/></radialGradient>`
    );
    return `<circle class="glow" data-entity="${escapeHtml(g.id)}" cx="${n2(g.x)}" cy="${n2(g.y)}" r="${n2(r)}" fill="url(#glow-${i})" opacity="0"${clip}/>`;
  });
  return { defs: defs.join(""), circles: circles.join("") };
}
function renderPlanSvg(plan, { padding = 30, glows = [], furniture: showFurniture = true } = {}) {
  const vb = viewBox(plan, padding);
  const rooms = plan.rooms.map((r) => `<path class="room" data-room-id="${escapeHtml(r.id)}" d="${roomPath(r)}"/>`).join("");
  const glow = renderGlows(plan, glows);
  const furniture = showFurniture ? furnitureSvg(plan) : "";
  const walls = (plan.walls || []).map((w) => `<path class="wall" d="${wallPath(w)}" stroke-width="${n2(w.thickness)}"/>`).join("");
  const openings = (plan.openings || []).map(openingLine).join("");
  const labels = plan.rooms.filter((r) => r.name).map((r) => {
    const l = roomLabelLayout(r);
    const rot = l.angle ? ` transform="rotate(${l.angle} ${n2(l.x)} ${n2(l.y)})"` : "";
    const first = -((l.lines.length - 1) * 1.2) / 2;
    const text = l.lines.length === 1 ? escapeHtml(l.lines[0]) : l.lines.map((line, i) => `<tspan x="${n2(l.x)}" dy="${i ? 1.2 : first}em">${escapeHtml(line)}</tspan>`).join("");
    return `<text class="room-label" data-room-id="${escapeHtml(r.id)}" x="${n2(l.x)}" y="${n2(l.y)}" style="font-size:${l.size}px"${rot}>${text}</text>`;
  }).join("");
  return `<svg class="plan" xmlns="http://www.w3.org/2000/svg" viewBox="${n2(vb.x)} ${n2(vb.y)} ${n2(vb.w)} ${n2(vb.h)}" preserveAspectRatio="xMidYMid meet">` + (glow.defs ? `<defs>${glow.defs}</defs>` : "") + `<g class="rooms">${rooms}</g><g class="glows">${glow.circles}</g><g class="furniture">${furniture}</g><g class="walls">${walls}</g><g class="openings">${openings}</g><g class="labels">${labels}</g></svg>`;
}
var n2;
var init_plan_render = __esm({
  "www/floorplan/plan-render.js"() {
    init_labels();
    init_furniture();
    n2 = (v) => Math.round(v * 10) / 10;
  }
});

// www/floorplan/modules/default.js
var TOGGLE_DOMAINS, DOMAIN_ICONS, domainOf, defaultModule;
var init_default = __esm({
  "www/floorplan/modules/default.js"() {
    TOGGLE_DOMAINS = ["light", "switch", "fan", "humidifier", "input_boolean"];
    DOMAIN_ICONS = {
      light: "mdi:lightbulb",
      fan: "mdi:fan",
      humidifier: "mdi:air-humidifier",
      vacuum: "mdi:robot-vacuum",
      switch: "mdi:power-plug",
      media_player: "mdi:speaker"
    };
    domainOf = (entityId) => String(entityId).split(".")[0];
    defaultModule = {
      badge(stateObj, conf) {
        if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
        const icon = conf.icon || stateObj.attributes.icon || DOMAIN_ICONS[domainOf(conf.entity)] || "mdi:circle";
        return {
          icon,
          active: stateObj.state === "on" || stateObj.state === "cleaning",
          pulse: false,
          unavailable: stateObj.state === "unavailable"
        };
      },
      tap({ hass, card, conf }) {
        if (TOGGLE_DOMAINS.includes(domainOf(conf.entity))) {
          hass.callService("homeassistant", "toggle", { entity_id: conf.entity });
        } else {
          card.fireMoreInfo(conf.entity);
        }
      }
    };
  }
});

// www/floorplan/modules/registry.js
function registerModule(name, mod) {
  modules.set(name, mod);
}
function moduleFor(conf) {
  if (conf.type && modules.has(conf.type)) return modules.get(conf.type);
  if (conf.type) return defaultModule;
  const domain = String(conf.entity).split(".")[0];
  const byDomain = DOMAIN_MODULES[domain];
  return byDomain && modules.get(byDomain) || defaultModule;
}
var modules, DOMAIN_MODULES;
var init_registry = __esm({
  "www/floorplan/modules/registry.js"() {
    init_default();
    modules = /* @__PURE__ */ new Map([["default", defaultModule]]);
    DOMAIN_MODULES = { media_player: "speaker", light: "light", vacuum: "vacuum", climate: "climate", fan: "fan", humidifier: "humidifier" };
  }
});

// www/floorplan/version.js
var CARD_VERSION;
var init_version = __esm({
  "www/floorplan/version.js"() {
    CARD_VERSION = "0.5.0";
  }
});

// www/floorplan/rooms.js
function segDist([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function roomAt(rooms, x, y, tol = 60) {
  let best = null;
  let bestD = tol;
  for (const r of rooms || []) {
    if (!r.points || r.points.length < 3) continue;
    if (pointInPolygon([x, y], r.points)) return r.id;
    for (let i = 0; i < r.points.length; i++) {
      const d = segDist([x, y], r.points[i], r.points[(i + 1) % r.points.length]);
      if (d < bestD) {
        bestD = d;
        best = r.id;
      }
    }
  }
  return best;
}
function temperatureText(stateObj) {
  if (!stateObj) return null;
  const a = stateObj.attributes || {};
  const raw = stateObj.entity_id && stateObj.entity_id.startsWith("climate.") ? a.current_temperature : stateObj.state;
  const t = Number(raw);
  if (raw === null || raw === void 0 || raw === "" || !Number.isFinite(t)) return null;
  return `${Math.round(t * 10) / 10}\xB0`;
}
function temperatureEntities(states) {
  return Object.values(states || {}).filter((s) => s.entity_id.startsWith("climate.") || s.entity_id.startsWith("sensor.") && s.attributes && s.attributes.device_class === "temperature").map((s) => s.entity_id).sort();
}
var init_rooms = __esm({
  "www/floorplan/rooms.js"() {
    init_labels();
  }
});

// www/floorplan/modules/popup-style.js
var BASE_STYLE;
var init_popup_style = __esm({
  "www/floorplan/modules/popup-style.js"() {
    BASE_STYLE = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); }
  .head { display:flex; align-items:center; gap:10px; margin-right:36px; }
  .head h2 { flex:1; margin:0; font-size:1rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sub { font-size:.8rem; opacity:.65; font-weight:400; }
  .label { font-size:.72rem; text-transform:uppercase; letter-spacing:.08em; opacity:.6; margin:14px 0 6px; }
  .btns { display:grid; grid-template-columns: repeat(auto-fit, minmax(68px, 1fr)); gap:8px; }
  .btns button, .chips button { font:inherit; color:inherit; border:0; cursor:pointer; border-radius:12px;
         background: rgba(255,255,255,.07); padding:10px 4px 8px; display:flex; flex-direction:column; align-items:center;
         gap:4px; font-size:.75rem; }
  .btns button:hover, .chips button:hover { background: rgba(255,255,255,.12); }
  .btns button.primary { background: var(--primary-color, #4fa3ff); color:#fff; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; }
  .chips button { flex-direction:row; padding:6px 12px; border-radius:16px; font-size:.8rem; }
  .power { width:48px; height:28px; border-radius:14px; border:0; cursor:pointer; position:relative; flex:none;
           background: rgba(255,255,255,.15); transition: background .2s; padding:0; }
  .power::after { content:''; position:absolute; top:3px; left:3px; width:22px; height:22px; border-radius:50%;
                  background:#fff; transition: transform .2s; }
  .power.on { background: var(--accent, var(--primary-color, #4fa3ff)); }
  .power.on::after { transform: translateX(20px); }
  .chips button.on { background: var(--accent, var(--primary-color, #4fa3ff)); color:#fff; }
`;
  }
});

// www/floorplan/modules/vacuum.js
function vacuumInfo(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  const state = stateObj ? stateObj.state : "unavailable";
  return {
    status: STATUS[state] || state,
    battery: typeof a.battery_level === "number" ? a.battery_level : null,
    cleaning: state === "cleaning",
    docked: state === "docked",
    fanSpeed: a.fan_speed || null,
    fanSpeeds: a.fan_speed_list || []
  };
}
function parseMaps(response, entity) {
  const r = response && (response[entity] || response) || {};
  const out = [];
  for (const m of r.maps || []) {
    for (const [seg, name] of Object.entries(m.rooms || {})) out.push({ segment: Number(seg), name, map: m.name || "" });
  }
  return out;
}
function vacuumRooms(planRooms, conf, segments = []) {
  const byId = new Map(planRooms.map((r) => [r.id, r]));
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const [roomId, seg] of Object.entries(conf.rooms || {})) {
    const segment = Number(seg);
    if (!Number.isFinite(segment) || seen.has(segment)) continue;
    seen.add(segment);
    const room = byId.get(roomId);
    out.push({ segment, roomId: room ? roomId : null, name: room ? room.name : roomId });
  }
  const taken = new Set(out.map((r) => r.roomId));
  const rest = segments.filter((x) => !seen.has(x.segment) && seen.add(x.segment));
  const match = /* @__PURE__ */ new Map();
  const passes = [(a, b) => a === b, (a, b) => a.startsWith(b + " ") || b.startsWith(a + " ")];
  for (const same of passes) {
    for (const x of rest) {
      if (match.has(x.segment)) continue;
      const room = planRooms.find((r) => !taken.has(r.id) && r.name && same(normName(r.name), normName(x.name)));
      if (room) {
        taken.add(room.id);
        match.set(x.segment, room);
      }
    }
  }
  for (const x of rest) {
    const room = match.get(x.segment);
    out.push({ segment: x.segment, roomId: room ? room.id : null, name: room ? room.name : x.name });
  }
  const order = (r) => r.roomId ? planRooms.findIndex((p) => p.id === r.roomId) : 1e6;
  return out.sort((a, b) => order(a) - order(b));
}
function segmentCleanCall(entity, segments, repeat = 1) {
  const params = { segments: [...segments] };
  if (repeat > 1) params.repeat = repeat;
  return ["vacuum", "send_command", { entity_id: entity, command: "app_segment_clean", params: [params] }];
}
async function fetchSegments(hass, entity, timeoutMs = 1e4) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`brak odpowiedzi po ${Math.round(timeoutMs / 1e3)} s`)), timeoutMs);
  });
  let res;
  try {
    res = await Promise.race([hass.callWS({
      type: "call_service",
      domain: "roborock",
      service: "get_maps",
      target: { entity_id: entity },
      return_response: true
    }), timeout]);
  } finally {
    clearTimeout(timer);
  }
  return parseMaps(res && res.response, entity);
}
var STATUS, normName, vacuumModule, STYLE3;
var init_vacuum = __esm({
  "www/floorplan/modules/vacuum.js"() {
    init_registry();
    init_plan_render();
    init_popup_style();
    STATUS = {
      cleaning: "Sprz\u0105ta",
      docked: "W stacji",
      returning: "Wraca do stacji",
      paused: "Pauza",
      idle: "Bezczynny",
      error: "B\u0142\u0105d",
      unavailable: "Niedost\u0119pny"
    };
    normName = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/Ł/g, "l").toLowerCase().replace(/\s+/g, " ").trim();
    vacuumModule = {
      badge(stateObj, conf) {
        if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
        const info = vacuumInfo(stateObj);
        return {
          icon: conf.icon || "mdi:robot-vacuum",
          active: info.cleaning || stateObj.state === "returning",
          pulse: false,
          unavailable: stateObj.state === "unavailable",
          anim: info.cleaning ? "clean" : null,
          label: info.battery === null ? null : `${info.battery}%`
        };
      },
      tap(ctx) {
        const el = document.createElement("floorplan-vacuum-popup");
        el.conf = ctx.conf;
        el.card = ctx.card;
        el.hass = ctx.hass;
        if (ctx.card.openPopup(el, ctx.anchor)) el.load();
      }
    };
    registerModule("vacuum", vacuumModule);
    STYLE3 = BASE_STYLE + `
  .bat { display:flex; align-items:center; gap:6px; font-size:.8rem; opacity:.8; }
  .bat .bar { width:28px; height:12px; border:1.5px solid currentColor; border-radius:3px; position:relative; }
  .bat .bar i { position:absolute; left:1px; top:1px; bottom:1px; background:#4ade80; border-radius:1px; }
  .bat .bar.low i { background:#f87171; }
  .hint { font-size:.75rem; opacity:.55; margin:-2px 0 8px; }
  .rooms-row { display:flex; gap:8px; margin-top:10px; align-items:center; }
  .rooms-row .go { flex:1; font:inherit; border:0; border-radius:12px; padding:10px; cursor:pointer;
                   background: var(--primary-color, #4fa3ff); color:#fff; font-size:.85rem; }
  .rooms-row .go:disabled { opacity:.35; cursor:default; }
  .chips button.rep { padding:6px 10px; }
  .msg { font-size:.8rem; opacity:.6; }
`;
    if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-vacuum-popup")) {
      class FloorplanVacuumPopup extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" });
          this._segments = null;
          this._sel = /* @__PURE__ */ new Set();
          this._repeat = 1;
        }
        set hass(hass) {
          this._hass = hass;
          this._render();
        }
        async load() {
          if (this.card && this.card.setRoomPicker) {
            this.card.setRoomPicker((roomId) => {
              const r = this._rooms().find((x) => x.roomId === roomId);
              if (r) this._toggle(r.segment);
            });
          }
          try {
            this._segments = await fetchSegments(this._hass, this.conf.entity);
          } catch (err) {
            console.info("floorplan-card: roborock.get_maps unavailable", err);
            this._segments = [];
            this._segError = err && (err.message || err.code) || String(err);
          }
          this._key = null;
          this._render();
        }
        onPopupClose() {
          if (this.card && this.card.setRoomPicker) {
            this.card.setRoomPicker(null);
            this.card.highlightRooms([]);
          }
        }
        _rooms() {
          return vacuumRooms(this.card && this.card.planRooms || [], this.conf, this._segments || []);
        }
        _toggle(segment) {
          if (this._sel.has(segment)) this._sel.delete(segment);
          else this._sel.add(segment);
          this._key = null;
          this._render();
        }
        _call(service, data = {}) {
          Promise.resolve(this._hass.callService("vacuum", service, { entity_id: this.conf.entity, ...data })).catch((err) => console.warn("floorplan-card: vacuum call failed", err));
        }
        _roomsHtml() {
          const rooms = this._rooms();
          if (this._segments === null && !rooms.length) return '<div class="label">Sprz\u0105taj pokoje</div><div class="msg">\u0141adowanie pokoi\u2026</div>';
          if (!rooms.length) {
            const why = this._segError ? `Nie uda\u0142o si\u0119 pobra\u0107 pokoi z odkurzacza (roborock.get_maps: ${escapeHtml(this._segError)}).` : "Odkurzacz nie zwr\xF3ci\u0142 \u017Cadnych pokoi \u2013 czy mapa w aplikacji Roborock ma podzielone pokoje?";
            return `<div class="label">Sprz\u0105taj pokoje</div><div class="msg rooms-msg">${why}
          Mo\u017Cesz przypisa\u0107 pokoje r\u0119cznie w edytorze karty: wiersz odkurzacza \u2192 \u201EPokoje do sprz\u0105tania\u201D.</div>`;
          }
          const n3 = this._sel.size;
          return `<div class="label">Sprz\u0105taj pokoje</div>
        <div class="hint">Kliknij pokoje tutaj albo na planie.</div>
        <div class="chips rooms">${rooms.map((r) => `<button data-seg="${r.segment}" class="${this._sel.has(r.segment) ? "on" : ""}">${escapeHtml(r.name)}</button>`).join("")}</div>
        <div class="rooms-row">
          <div class="chips"><button class="rep ${this._repeat > 1 ? "on" : ""}" title="Dwa przej\u015Bcia">2\xD7</button></div>
          <button class="go" ${n3 ? "" : "disabled"}>${n3 ? `Sprz\u0105taj zaznaczone (${n3})` : "Zaznacz pokoje"}</button>
        </div>`;
        }
        _render() {
          const st = this._hass.states[this.conf.entity];
          const info = vacuumInfo(st);
          const key = JSON.stringify(info);
          if (key === this._key) return;
          const rooms = this._rooms();
          if (this.card && this.card.highlightRooms) {
            this.card.highlightRooms(rooms.filter((r) => this._sel.has(r.segment) && r.roomId).map((r) => r.roomId));
          }
          this._key = key;
          const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
          const b = (svc, icon, label, primary = false) => `<button data-svc="${svc}" class="${primary ? "primary" : ""}"><ha-icon icon="${icon}"></ha-icon>${label}</button>`;
          this.shadowRoot.innerHTML = `<style>${STYLE3}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub status">${escapeHtml(info.status)}</div></h2>
          ${info.battery === null ? "" : `<span class="bat"><span class="bar ${info.battery < 20 ? "low" : ""}"><i style="width:${Math.max(2, info.battery * 0.24)}px"></i></span>${info.battery}%</span>`}
        </div>
        <div class="label">Sterowanie</div>
        <div class="btns">
          ${info.cleaning ? b("pause", "mdi:pause", "Pauza", true) : b("start", "mdi:play", "Start", true)}
          ${b("stop", "mdi:stop", "Stop")}
          ${b("return_to_base", "mdi:home-import-outline", "Do stacji")}
          ${b("locate", "mdi:map-marker-radius", "Zlokalizuj")}
        </div>
        ${info.fanSpeeds.length ? `<div class="label">Moc ssania</div><div class="chips">${info.fanSpeeds.map((f) => `<button data-fan="${escapeHtml(f)}" class="${f === info.fanSpeed ? "on" : ""}">${escapeHtml(f)}</button>`).join("")}</div>` : ""}
        ${this._roomsHtml()}`;
          this.shadowRoot.querySelectorAll("button[data-svc]").forEach((btn) => btn.addEventListener("click", () => this._call(btn.dataset.svc)));
          this.shadowRoot.querySelectorAll("button[data-seg]").forEach((btn) => btn.addEventListener("click", () => this._toggle(Number(btn.dataset.seg))));
          const rep = this.shadowRoot.querySelector(".rep");
          if (rep) rep.addEventListener("click", () => {
            this._repeat = this._repeat > 1 ? 1 : 2;
            this._key = null;
            this._render();
          });
          const go = this.shadowRoot.querySelector(".go");
          if (go) go.addEventListener("click", () => {
            const segs = rooms.filter((r) => this._sel.has(r.segment)).map((r) => r.segment);
            const [d, svc, data] = segmentCleanCall(this.conf.entity, segs, this._repeat);
            Promise.resolve(this._hass.callService(d, svc, data)).catch((err) => console.warn("floorplan-card: segment clean failed", err));
            this._sel.clear();
            this._key = null;
            this._render();
          });
          this.shadowRoot.querySelectorAll("button[data-fan]").forEach((btn) => btn.addEventListener("click", () => this._call("set_fan_speed", { fan_speed: btn.dataset.fan })));
        }
      }
      customElements.define("floorplan-vacuum-popup", FloorplanVacuumPopup);
    }
  }
});

// www/floorplan/model-outline.js
function parseObj(text) {
  const pos = [];
  const tris = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("v ")) {
      const p = line.trim().split(/\s+/);
      pos.push(Number(p[1]), Number(p[2]), Number(p[3]));
    } else if (line.startsWith("f ")) {
      const n3 = pos.length / 3;
      const idx = line.trim().split(/\s+/).slice(1).map((t) => {
        const i = parseInt(t, 10);
        return i < 0 ? n3 + i : i - 1;
      });
      for (let k = 1; k + 1 < idx.length; k++) tris.push(idx[0], idx[k], idx[k + 1]);
    }
  }
  return { pos, tris };
}
function parseXml(text) {
  const root = { tag: "#root", attrs: {}, children: [], text: "" };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<(\/?)([\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;
  for (const m of text.matchAll(re)) {
    const top = stack[stack.length - 1];
    if (m[5] !== void 0) {
      top.text += m[5];
      continue;
    }
    if (m[2] === void 0) continue;
    if (m[1]) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs2 = {};
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs2[a[1]] = a[2] ?? a[3];
    const node = { tag: m[2].replace(/^.*:/, ""), attrs: attrs2, children: [], text: "" };
    top.children.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}
function* walk(n3) {
  yield n3;
  for (const c of n3.children) yield* walk(c);
}
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c];
  return o;
}
function nodeMatrix(node) {
  let m = IDENTITY;
  for (const c of node.children) {
    const v = nums(c.text || "");
    if (c.tag === "matrix" && v.length === 16) m = mul(m, v);
    else if (c.tag === "translate" && v.length === 3) m = mul(m, [1, 0, 0, v[0], 0, 1, 0, v[1], 0, 0, 1, v[2], 0, 0, 0, 1]);
    else if (c.tag === "scale" && v.length === 3) m = mul(m, [v[0], 0, 0, 0, 0, v[1], 0, 0, 0, 0, v[2], 0, 0, 0, 0, 1]);
    else if (c.tag === "rotate" && v.length === 4) {
      const [x, y, z] = v;
      const len = Math.hypot(x, y, z) || 1;
      const [ux, uy, uz] = [x / len, y / len, z / len];
      const a = v[3] * Math.PI / 180;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const t = 1 - cs;
      m = mul(m, [
        t * ux * ux + cs,
        t * ux * uy - sn * uz,
        t * ux * uz + sn * uy,
        0,
        t * ux * uy + sn * uz,
        t * uy * uy + cs,
        t * uy * uz - sn * ux,
        0,
        t * ux * uz - sn * uy,
        t * uy * uz + sn * ux,
        t * uz * uz + cs,
        0,
        0,
        0,
        0,
        1
      ]);
    }
  }
  return m;
}
function meshTriangles(mesh) {
  const sources = /* @__PURE__ */ new Map();
  for (const s of kids(mesh, "source")) {
    const fa = kid(s, "float_array");
    const acc = kid(kid(s, "technique_common") || { children: [] }, "accessor");
    if (fa) sources.set(s.attrs.id, { data: nums(fa.text), stride: Number(acc && acc.attrs.stride || 3) });
  }
  const vertices = /* @__PURE__ */ new Map();
  for (const v of kids(mesh, "vertices")) {
    const inp = kids(v, "input").find((i) => i.attrs.semantic === "POSITION");
    if (inp) vertices.set(v.attrs.id, inp.attrs.source.slice(1));
  }
  const pos = [];
  const tris = [];
  for (const prim of mesh.children) {
    if (!["triangles", "polylist", "polygons", "trifans", "tristrips"].includes(prim.tag)) continue;
    const inputs = kids(prim, "input");
    const stride = Math.max(...inputs.map((i) => Number(i.attrs.offset || 0))) + 1;
    const vin = inputs.find((i) => i.attrs.semantic === "VERTEX");
    if (!vin) continue;
    const src = sources.get(vertices.get(vin.attrs.source.slice(1)) || vin.attrs.source.slice(1));
    if (!src) continue;
    const off = Number(vin.attrs.offset || 0);
    const base = pos.length / 3;
    for (let i = 0; i + 2 < src.data.length; i += src.stride) pos.push(src.data[i], src.data[i + 1], src.data[i + 2]);
    const polys = [];
    const ps = kids(prim, "p").map((p) => nums(p.text));
    if (prim.tag === "triangles") {
      const p = ps[0] || [];
      for (let i = 0; i + stride * 3 <= p.length; i += stride * 3) polys.push([p[i + off], p[i + stride + off], p[i + 2 * stride + off]]);
    } else if (prim.tag === "polylist") {
      const vc = nums((kid(prim, "vcount") || { text: "" }).text);
      const p = ps[0] || [];
      let at = 0;
      for (const n3 of vc) {
        polys.push(Array.from({ length: n3 }, (_, k) => p[at + k * stride + off]));
        at += n3 * stride;
      }
    } else {
      for (const p of ps) polys.push(Array.from({ length: Math.floor(p.length / stride) }, (_, k) => p[k * stride + off]));
    }
    for (const poly of polys) {
      if (prim.tag === "tristrips") {
        for (let k = 0; k + 2 < poly.length; k++) tris.push(base + poly[k], base + poly[k + 1], base + poly[k + 2]);
      } else {
        for (let k = 1; k + 1 < poly.length; k++) tris.push(base + poly[0], base + poly[k], base + poly[k + 1]);
      }
    }
  }
  return { pos, tris };
}
function parseCollada(text) {
  const doc = parseXml(text);
  const all = [...walk(doc)];
  const byId = new Map(all.filter((n3) => n3.attrs.id).map((n3) => [n3.attrs.id, n3]));
  const upNode = all.find((n3) => n3.tag === "up_axis");
  const up = upNode ? upNode.text.trim() : "Y_UP";
  const meshes = /* @__PURE__ */ new Map();
  const meshOf = (id) => {
    if (!meshes.has(id)) {
      const g = byId.get(id);
      const mesh = g && kid(g, "mesh");
      meshes.set(id, mesh ? meshTriangles(mesh) : null);
    }
    return meshes.get(id);
  };
  const pos = [];
  const tris = [];
  const addMesh = (m, mat) => {
    const base = pos.length / 3;
    for (let i = 0; i < m.pos.length; i += 3) {
      const [x, y, z] = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
      pos.push(mat[0] * x + mat[1] * y + mat[2] * z + mat[3], mat[4] * x + mat[5] * y + mat[6] * z + mat[7], mat[8] * x + mat[9] * y + mat[10] * z + mat[11]);
    }
    for (const t of m.tris) tris.push(base + t);
  };
  const visit = (node, parent, depth) => {
    if (depth > 32) return;
    const mat = mul(parent, nodeMatrix(node));
    for (const c of node.children) {
      if (c.tag === "instance_geometry") {
        const m = meshOf((c.attrs.url || "").slice(1));
        if (m) addMesh(m, mat);
      } else if (c.tag === "instance_node") {
        const n3 = byId.get((c.attrs.url || "").slice(1));
        if (n3) visit(n3, mat, depth + 1);
      } else if (c.tag === "node") visit(c, mat, depth + 1);
    }
  };
  const sceneRef = all.find((n3) => n3.tag === "instance_visual_scene");
  const scene = sceneRef && byId.get((sceneRef.attrs.url || "").slice(1)) || all.find((n3) => n3.tag === "visual_scene");
  if (scene) for (const n3 of kids(scene, "node")) visit(n3, IDENTITY, 0);
  if (!tris.length) {
    for (const g of all.filter((n3) => n3.tag === "geometry")) {
      const m = meshOf(g.attrs.id);
      if (m) addMesh(m, IDENTITY);
    }
  }
  if (up === "Z_UP") {
    for (let i = 0; i < pos.length; i += 3) {
      const y = pos[i + 1];
      pos[i + 1] = pos[i + 2];
      pos[i + 2] = -y;
    }
  } else if (up === "X_UP") {
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i];
      pos[i] = -pos[i + 1];
      pos[i + 1] = x;
    }
  }
  return { pos, tris };
}
function parseModel(text) {
  return /<COLLADA[\s>]/.test(text.slice(0, 4e3)) ? parseCollada(text) : parseObj(text);
}
function simplify(ring, tol) {
  if (ring.length < 4) return ring;
  const rdp = (pts) => {
    if (pts.length < 3) return pts;
    const [a2, b2] = [pts[0], pts[pts.length - 1]];
    const len = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]) || 1;
    let best = -1;
    let idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((b2[0] - a2[0]) * (a2[1] - pts[i][1]) - (a2[0] - pts[i][0]) * (b2[1] - a2[1])) / len;
      if (d > best) {
        best = d;
        idx = i;
      }
    }
    if (best <= tol) return [a2, b2];
    return [...rdp(pts.slice(0, idx + 1)).slice(0, -1), ...rdp(pts.slice(idx))];
  };
  let far = 0;
  let fd = -1;
  ring.forEach((p, i) => {
    const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]);
    if (d > fd) {
      fd = d;
      far = i;
    }
  });
  const a = rdp(ring.slice(0, far + 1));
  const b = rdp([...ring.slice(far), ring[0]]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}
function ringArea(r) {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return s / 2;
}
function modelShape(model, opts = {}) {
  const top = outline(model, { ...opts, maxPoints: 40 });
  if (top === null) return null;
  const bands = [[0, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 1]].map((band) => outline(model, { ...opts, band, tol: 1.6, maxPoints: 12 }) ?? []);
  if (top === "box" && bands.every((b) => b === "box")) return null;
  return { top, bands };
}
function outline(model, { rotation = null, mirrored = false, aspect = 1, grid = 56, maxFill = 0.95, band = null, tol = 0.7, maxPoints = 40 } = {}) {
  const { pos, tris } = model;
  if (!tris.length) return null;
  const R = rotation && rotation.length === 9 ? rotation : null;
  const n3 = pos.length / 3;
  const xs = new Float64Array(n3);
  const ys = new Float64Array(n3);
  const zs = new Float64Array(n3);
  for (let i = 0; i < n3; i++) {
    let x = pos[i * 3];
    let y = pos[i * 3 + 1];
    let z = pos[i * 3 + 2];
    if (R) [x, y, z] = [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
    xs[i] = mirrored ? -x : x;
    ys[i] = y;
    zs[i] = z;
  }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const t of tris) {
    if (ys[t] < y0) y0 = ys[t];
    if (ys[t] > y1) y1 = ys[t];
    if (xs[t] < x0) x0 = xs[t];
    if (xs[t] > x1) x1 = xs[t];
    if (zs[t] < z0) z0 = zs[t];
    if (zs[t] > z1) z1 = zs[t];
  }
  if (!(x1 > x0) || !(z1 > z0)) return null;
  const W = aspect >= 1 ? grid : Math.max(10, Math.round(grid * aspect));
  const H = aspect >= 1 ? Math.max(10, Math.round(grid / aspect)) : grid;
  const gx = (x) => (x - x0) / (x1 - x0) * W;
  const gy = (z) => (z - z0) / (z1 - z0) * H;
  const cells = new Uint8Array(W * H);
  const mark = (cx, cy) => {
    const i = Math.min(W - 1, Math.max(0, Math.floor(cx)));
    const j = Math.min(H - 1, Math.max(0, Math.floor(cy)));
    cells[j * W + i] = 1;
  };
  const lo = band ? y0 + (y1 - y0) * band[0] + 1e-9 * (y1 - y0) : -Infinity;
  const hi = band ? y0 + (y1 - y0) * band[1] - 1e-9 * (y1 - y0) : Infinity;
  let used = 0;
  for (let t = 0; t + 2 < tris.length; t += 3) {
    if (band) {
      const ta = ys[tris[t]], tb = ys[tris[t + 1]], tc = ys[tris[t + 2]];
      if (Math.max(ta, tb, tc) < lo || Math.min(ta, tb, tc) > hi) continue;
    }
    used++;
    const ax = gx(xs[tris[t]]), ay = gy(zs[tris[t]]);
    const bx = gx(xs[tris[t + 1]]), by = gy(zs[tris[t + 1]]);
    const cx = gx(xs[tris[t + 2]]), cy = gy(zs[tris[t + 2]]);
    for (const [px, py, qx, qy] of [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]]) {
      const steps = Math.ceil(Math.max(Math.abs(qx - px), Math.abs(qy - py)) * 2) + 1;
      for (let s = 0; s <= steps; s++) mark(px + (qx - px) * s / steps, py + (qy - py) * s / steps);
    }
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const i1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const j0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const j1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const px = i + 0.5, py = j + 0.5;
        const w0 = (bx - ax) * (py - ay) - (px - ax) * (by - ay);
        const w1 = (cx - bx) * (py - by) - (px - bx) * (cy - by);
        const w2 = (ax - cx) * (py - cy) - (px - cx) * (ay - cy);
        if (w0 >= 0 && w1 >= 0 && w2 >= 0 || w0 <= 0 && w1 <= 0 && w2 <= 0) cells[j * W + i] = 1;
      }
    }
  }
  const at = (g, i, j) => i < 0 || j < 0 || i >= W || j >= H ? 0 : g[j * W + i];
  const dil = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    dil[j * W + i] = at(cells, i, j) || at(cells, i - 1, j) || at(cells, i + 1, j) || at(cells, i, j - 1) || at(cells, i, j + 1) ? 1 : 0;
  }
  const inDil = (i, j) => i < 0 || j < 0 || i >= W || j >= H ? 1 : dil[j * W + i];
  const solid = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    solid[j * W + i] = dil[j * W + i] && inDil(i - 1, j) && inDil(i + 1, j) && inDil(i, j - 1) && inDil(i, j + 1) ? 1 : 0;
  }
  const outside = new Uint8Array(W * H);
  const queue = [];
  for (let i = 0; i < W; i++) queue.push([i, 0], [i, H - 1]);
  for (let j = 0; j < H; j++) queue.push([0, j], [W - 1, j]);
  while (queue.length) {
    const [i, j] = queue.pop();
    if (i < 0 || j < 0 || i >= W || j >= H) continue;
    const k = j * W + i;
    if (outside[k] || solid[k]) continue;
    outside[k] = 1;
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  let filled = 0;
  for (let k = 0; k < W * H; k++) {
    solid[k] = outside[k] ? 0 : 1;
    filled += solid[k];
  }
  if (!used) return [];
  if (filled > maxFill * W * H) return "box";
  const next = /* @__PURE__ */ new Map();
  const key = (x, y) => y * (W + 1) + x;
  const add = (ax, ay, bx, by) => {
    const k = key(ax, ay);
    if (!next.has(k)) next.set(k, []);
    next.get(k).push([bx, by]);
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!solid[j * W + i]) continue;
    if (!at(solid, i, j - 1)) add(i, j, i + 1, j);
    if (!at(solid, i + 1, j)) add(i + 1, j, i + 1, j + 1);
    if (!at(solid, i, j + 1)) add(i + 1, j + 1, i, j + 1);
    if (!at(solid, i - 1, j)) add(i, j + 1, i, j);
  }
  const rings = [];
  for (const [k0, list] of next) {
    while (list.length) {
      const ring = [[k0 % (W + 1), Math.floor(k0 / (W + 1))]];
      let [x, y] = list.pop();
      let guard = 0;
      while (key(x, y) !== k0 && guard++ < 2e4) {
        ring.push([x, y]);
        const out = next.get(key(x, y));
        if (!out || !out.length) break;
        [x, y] = out.pop();
      }
      if (ring.length >= 4 && Math.abs(ringArea(ring)) >= 0.015 * W * H) rings.push(ring);
    }
  }
  if (!rings.length) return [];
  const r3 = (v) => Math.round(v * 1e3) / 1e3;
  return rings.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a))).slice(0, 6).map((ring) => {
    let s = simplify(ring, tol);
    for (let t = tol * 1.5; s.length > maxPoints; t *= 1.5) s = simplify(ring, t);
    return s.map(([x, y]) => [r3(x / W - 0.5), r3(y / H - 0.5)]);
  });
}
var kids, kid, nums, IDENTITY;
var init_model_outline = __esm({
  "www/floorplan/model-outline.js"() {
    kids = (n3, tag) => n3.children.filter((c) => c.tag === tag);
    kid = (n3, tag) => n3.children.find((c) => c.tag === tag);
    nums = (s) => s.trim().split(/\s+/).filter(Boolean).map(Number);
    IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
});

// www/floorplan/sh3d.js
async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function zipIndex(buffer) {
  if (ZIP_INDEX.has(buffer)) return ZIP_INDEX.get(buffer);
  const index = /* @__PURE__ */ new Map();
  ZIP_INDEX.set(buffer, index);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 22) return index;
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 101010256) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return index;
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let i = 0; i < count && p + 46 <= bytes.length; i++) {
    if (view.getUint32(p, true) !== 33639248) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    index.set(decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen)), { method, compSize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return index;
}
async function readZipEntry(buffer, name) {
  const e = zipIndex(buffer).get(name);
  if (!e) return null;
  const view = new DataView(buffer);
  const start = e.local + 30 + view.getUint16(e.local + 26, true) + view.getUint16(e.local + 28, true);
  const data = new Uint8Array(buffer, start, e.compSize);
  if (e.method === 0) return data.slice();
  if (e.method === 8) return inflateRaw(data);
  throw new Error(`Nieobs\u0142ugiwana kompresja ZIP (${e.method})`);
}
function decodeXml(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENTITIES[e] ?? m;
  });
}
function attrs(src) {
  const out = {};
  for (const m of src.matchAll(/([\w:-]+)\s*=\s*(?:'([^']*)'|"([^"]*)")/g)) {
    out[m[1]] = decodeXml(m[2] ?? m[3]);
  }
  return out;
}
function polygonCentroid(points) {
  let area = 0;
  let cx = 0;
  let cy = 0;
  const n3 = points.length;
  for (let i = 0; i < n3; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % n3];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(area) < 1e-9) {
    return [points.reduce((s, p) => s + p[0], 0) / n3, points.reduce((s, p) => s + p[1], 0) / n3];
  }
  area *= 0.5;
  return [cx / (6 * area), cy / (6 * area)];
}
function rgb(argb) {
  return /^[0-9a-f]{8}$/i.test(argb || "") ? `#${argb.slice(2).toLowerCase()}` : null;
}
function furniturePiece(a, light) {
  const piece = {
    name: a.name ?? null,
    x: r12(num(a, "x")),
    y: r12(num(a, "y")),
    width: r12(num(a, "width")),
    depth: r12(num(a, "depth")),
    height: r12(num(a, "height")),
    elevation: r12(num(a, "elevation")),
    angle: num(a, "angle")
  };
  if (a.catalogId) piece.catalog = a.catalogId;
  const color = rgb(a.color);
  if (color) piece.color = color;
  if (light) piece.light = true;
  return piece;
}
function extractPlan(xml, names = {}) {
  let wallHeight = 250;
  const rawRooms = [];
  const walls = [];
  const openings = [];
  const furniture = [];
  const xs = [];
  const ys = [];
  let room = null;
  for (const m of xml.matchAll(/<(\/?)([A-Za-z]+)\b([^>]*?)(\/?)>/g)) {
    const [, closing, tag, body, selfClosing] = m;
    if (closing) {
      if (tag === "room" && room) {
        rawRooms.push(room);
        room = null;
      }
      continue;
    }
    const a = attrs(body);
    if (tag === "home") wallHeight = num(a, "wallHeight", 250);
    else if (tag === "room") {
      room = { a, pts: [] };
      if (selfClosing) {
        rawRooms.push(room);
        room = null;
      }
    } else if (tag === "point" && room) room.pts.push([Number(a.x), Number(a.y)]);
    else if (tag === "wall") {
      const [x1, y1, x2, y2] = [num(a, "xStart"), num(a, "yStart"), num(a, "xEnd"), num(a, "yEnd")];
      const thickness = num(a, "thickness", 10);
      const half = thickness / 2;
      xs.push(x1 - half, x1 + half, x2 - half, x2 + half);
      ys.push(y1 - half, y1 + half, y2 - half, y2 + half);
      walls.push({
        x1: r12(x1),
        y1: r12(y1),
        x2: r12(x2),
        y2: r12(y2),
        thickness: r12(thickness),
        height: r12(num(a, "height", wallHeight)),
        arc: a.arcExtent === void 0 ? null : Number(a.arcExtent)
      });
    } else if (tag === "doorOrWindow" && a.visible !== "false") {
      openings.push({
        kind: WINDOW_RE.test(`${a.name || ""} ${a.catalogId || ""}`) ? "window" : "door",
        name: a.name ?? null,
        x: r12(num(a, "x")),
        y: r12(num(a, "y")),
        width: r12(num(a, "width")),
        depth: r12(num(a, "depth")),
        angle: num(a, "angle")
      });
    } else if (FURNITURE_TAGS.has(tag) && a.visible !== "false") {
      furniture.push(furniturePiece(a, tag === "light"));
    }
  }
  const rooms = [];
  rawRooms.forEach((rr, i) => {
    const index = i + 1;
    if (rr.pts.length < 3) return;
    const id = rr.a.id || `room-${index}`;
    const [cx, cy] = polygonCentroid(rr.pts);
    rr.pts.forEach(([x, y]) => {
      xs.push(x);
      ys.push(y);
    });
    rooms.push({
      id,
      index,
      name: names[id] || names[String(index)] || rr.a.name || null,
      points: rr.pts.map(([x, y]) => [r12(x), r12(y)]),
      center: [r12(cx), r12(cy)]
    });
  });
  const bounds = xs.length ? { minX: r12(Math.min(...xs)), minY: r12(Math.min(...ys)), maxX: r12(Math.max(...xs)), maxY: r12(Math.max(...ys)) } : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { version: 1, unit: "cm", wallHeight, bounds, rooms, walls, openings, furniture };
}
function furnitureModels(xml) {
  const out = [];
  for (const m of xml.matchAll(/<(pieceOfFurniture|light|shelfUnit)\b([^>]*?)\/?>/g)) {
    const a = attrs(m[2]);
    if (a.visible === "false") continue;
    out.push({
      model: a.model || null,
      rotation: a.modelRotation ? a.modelRotation.trim().split(/\s+/).map(Number) : null,
      mirrored: a.modelMirrored === "true"
    });
  }
  return out;
}
async function addFurnitureShapes(plan, xml, buffer, { onProgress } = {}) {
  const refs = furnitureModels(xml);
  const cache = /* @__PURE__ */ new Map();
  const shapes = {};
  for (let i = 0; i < plan.furniture.length; i++) {
    const f = plan.furniture[i];
    const ref = refs[i];
    if (onProgress) onProgress(i + 1, plan.furniture.length);
    if (!ref || !ref.model || !(f.width > 0 && f.depth > 0)) continue;
    const key = `${ref.model}|${ref.rotation || ""}|${ref.mirrored}|${(f.width / f.depth).toFixed(2)}`;
    if (!cache.has(key)) {
      let shape = null;
      try {
        const bytes = await readZipEntry(buffer, ref.model);
        if (bytes) {
          shape = modelShape(parseModel(new TextDecoder().decode(bytes)), {
            rotation: ref.rotation,
            mirrored: ref.mirrored,
            aspect: f.width / f.depth
          });
        }
      } catch (err) {
        shape = null;
      }
      const id2 = shape ? `s${Object.keys(shapes).length + 1}` : null;
      if (id2) shapes[id2] = shape;
      cache.set(key, id2);
    }
    const id = cache.get(key);
    if (id) f.shape = id;
    await new Promise((r) => setTimeout(r, 0));
  }
  if (Object.keys(shapes).length) plan.shapes = shapes;
  return plan;
}
async function sh3dToPlan(buffer, names = {}, { shapes = false, onProgress } = {}) {
  let data = null;
  try {
    data = await readZipEntry(buffer, "Home.xml");
  } catch (err) {
    throw new Error(`${NOT_SH3D}: ${err.message}`);
  }
  if (!data) throw new Error(NOT_SH3D);
  const xml = new TextDecoder().decode(data);
  const plan = extractPlan(xml, names);
  if (shapes) await addFurnitureShapes(plan, xml, buffer, { onProgress });
  return plan;
}
var NOT_SH3D, ZIP_INDEX, ENTITIES, num, r12, WINDOW_RE, FURNITURE_TAGS;
var init_sh3d = __esm({
  "www/floorplan/sh3d.js"() {
    init_model_outline();
    NOT_SH3D = "To nie jest plik Sweet Home 3D (brak Home.xml)";
    ZIP_INDEX = /* @__PURE__ */ new WeakMap();
    ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    num = (a, key, def = 0) => a[key] === void 0 ? def : Number(a[key]);
    r12 = (v) => Math.round(v * 10) / 10;
    WINDOW_RE = /okno|window/i;
    FURNITURE_TAGS = /* @__PURE__ */ new Set(["pieceOfFurniture", "light", "shelfUnit"]);
  }
});

// www/floorplan/floorplan-card-editor.js
var floorplan_card_editor_exports = {};
__export(floorplan_card_editor_exports, {
  addEntity: () => addEntity,
  applyPlan: () => applyPlan,
  moveEntity: () => moveEntity,
  plural: () => plural,
  removeEntity: () => removeEntity,
  renameRoom: () => renameRoom,
  setRoomTemperature: () => setRoomTemperature,
  setVacuumRoom: () => setVacuumRoom,
  updateEntity: () => updateEntity
});
function applyPlan(config, plan) {
  const oldNames = new Map(
    (config.plan_data && config.plan_data.rooms || []).filter((r) => r.name).map((r) => [r.id, r.name])
  );
  const rooms = plan.rooms.map((r) => ({ ...r, name: oldNames.get(r.id) || r.name || null }));
  const next = clone(config);
  delete next.plan;
  next.plan_data = { ...plan, rooms };
  return next;
}
function renameRoom(config, roomId, name) {
  const next = clone(config);
  next.plan_data = {
    ...config.plan_data,
    rooms: config.plan_data.rooms.map((r) => r.id === roomId ? { ...r, name: name.trim() || null } : r)
  };
  return next;
}
function setRoomTemperature(config, roomId, entityId) {
  const next = clone(config);
  const map = { ...config.room_temperatures || {} };
  const id = String(entityId || "").trim();
  if (id) map[roomId] = id;
  else delete map[roomId];
  if (Object.keys(map).length) next.room_temperatures = map;
  else delete next.room_temperatures;
  return next;
}
function addEntity(config, entityId) {
  if ((config.entities || []).some((e) => e.entity === entityId)) return config;
  const b = config.plan_data ? config.plan_data.bounds : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const next = clone(config);
  next.entities.push({
    entity: entityId,
    x: Math.round((b.minX + b.maxX) / 2),
    y: Math.round((b.minY + b.maxY) / 2)
  });
  return next;
}
function moveEntity(config, index, x, y) {
  const b = config.plan_data.bounds;
  const clamp2 = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const next = clone(config);
  next.entities[index] = {
    ...next.entities[index],
    x: Math.round(clamp2(x, b.minX, b.maxX)),
    y: Math.round(clamp2(y, b.minY, b.maxY))
  };
  return next;
}
function setVacuumRoom(config, index, roomId, segment) {
  const rooms = { ...config.entities[index].rooms || {} };
  if (segment === "" || segment === null || segment === void 0) delete rooms[roomId];
  else rooms[roomId] = Number(segment);
  return updateEntity(config, index, { rooms: Object.keys(rooms).length ? rooms : null });
}
function updateEntity(config, index, patch) {
  const next = clone(config);
  const ent = { ...next.entities[index] };
  for (const [key, value] of Object.entries(patch)) {
    if (value === "" || value === null || value === void 0) delete ent[key];
    else ent[key] = value;
  }
  next.entities[index] = ent;
  return next;
}
function removeEntity(config, index) {
  const next = clone(config);
  next.entities.splice(index, 1);
  return next;
}
function plural(n3, [one, few, many]) {
  if (n3 === 1) return `${n3} ${one}`;
  const d = n3 % 10;
  const dd = n3 % 100;
  return `${n3} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
}
var clone, STYLE6;
var init_floorplan_card_editor = __esm({
  "www/floorplan/floorplan-card-editor.js"() {
    init_plan_render();
    init_sh3d();
    init_registry();
    init_vacuum();
    init_version();
    init_rooms();
    clone = (config) => ({ ...config, entities: [...config.entities || []] });
    STYLE6 = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); }
  .bar { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:12px; }
  .upload { display:inline-flex; align-items:center; gap:8px; padding:8px 14px; border-radius:20px; cursor:pointer;
            background: var(--primary-color, #4fa3ff); color:#fff; font-weight:500; font-size:.9rem; }
  .upload input { display:none; }
  .status { opacity:.7; font-size:.9rem; }
  .ver { margin-left:auto; opacity:.45; font-size:.75rem; }
  .opt { display:flex; align-items:center; gap:8px; font-size:.9rem; cursor:pointer; }
  .twin-opt { margin-top:8px; }
  .twin-opt input { flex:1; min-width:0; }
  .error { color: var(--error-color, #ff6b6b); font-size:.9rem; }
  .preview { position:relative; border-radius:12px; overflow:hidden; background:#1b2027; touch-action:none; }
  .preview svg { display:block; width:100%; height:auto; }
  .room { fill:#232a33; stroke:#2c343f; stroke-width:2; cursor:pointer; }
  .room:hover { fill:#28313b; }
  .room.selected { fill:#2e3b4c; stroke: var(--primary-color, #4fa3ff); stroke-width:4; }
  .furniture { fill:none; stroke:rgba(255,255,255,.1); stroke-width:1.5; pointer-events:none; }
  .furn .f-base { fill:rgba(255,255,255,.04); stroke:rgba(255,255,255,.16); stroke-width:1.5; }
  .furn .f-line { fill:none; stroke:rgba(255,255,255,.14); stroke-width:1.5; }
  .furn .f-solid { fill:rgba(255,255,255,.25); stroke:none; }
  .furn.high .f-base, .furn.high .f-line { fill:none; stroke-dasharray:5 4; opacity:.7; }
  .wall { fill:none; stroke:#c9d1d9; pointer-events:none; }
  .window { stroke:#7fb2e5; stroke-width:6; }
  .door { stroke:#1b2027; stroke-width:9; }
  .room-label { fill:rgba(255,255,255,.5); font:500 26px system-ui, sans-serif; text-anchor:middle;
                dominant-baseline:middle; pointer-events:none; }
  .drag-badge { position:absolute; transform:translate(-50%,-50%); width:36px; height:36px; border-radius:50%;
                display:flex; align-items:center; justify-content:center; cursor:grab; user-select:none;
                background: var(--primary-color, #4fa3ff); color:#fff; box-shadow:0 2px 8px rgba(0,0,0,.5);
                border:2px solid rgba(255,255,255,.85); touch-action:none; }
  .drag-badge.dragging { cursor:grabbing; transform:translate(-50%,-50%) scale(1.15); z-index:2; }
  .drag-badge.hl { outline:3px solid #ffd166; }
  .hint { font-size:.8rem; opacity:.6; margin:6px 2px 0; }
  h4 { margin:18px 0 8px; font-size:.8rem; text-transform:uppercase; letter-spacing:.08em; opacity:.65; font-weight:500; }
  .rooms { display:grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap:8px; }
  .rooms .room-temp { flex:.8; }
  .rooms label { display:flex; align-items:center; gap:6px; font-size:.85rem; }
  .rooms label span { opacity:.6; width:1.5em; text-align:right; }
  input[type=text] { flex:1; min-width:0; box-sizing:border-box; padding:7px 9px; border-radius:8px; font:inherit;
                     border:1px solid rgba(255,255,255,.15); background: rgba(255,255,255,.04); color:inherit; }
  input[type=text]:focus { outline:none; border-color: var(--primary-color, #4fa3ff); }
  .ent { display:grid; grid-template-columns: 28px 1fr 1fr 1fr 32px; gap:6px; align-items:center; margin-bottom:6px; }
  .ent .id { font-size:.8rem; opacity:.75; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .ent button.remove { background:none; border:0; color:inherit; cursor:pointer; opacity:.6; border-radius:50%; height:32px; }
  .ent button.remove:hover { opacity:1; background:rgba(255,255,255,.08); }
  .add { display:flex; gap:8px; margin-top:8px; align-items:center; }
  .add button { padding:7px 14px; border-radius:8px; border:0; cursor:pointer; font:inherit;
                background: rgba(255,255,255,.1); color:inherit; }
  .add ha-form { flex:1; }
  .ent .ent-power, .ent .vac-rooms { grid-column: 2 / -1; }
  .vac-rooms summary { cursor:pointer; font-size:.85rem; opacity:.8; }
  .vac-rooms label { display:grid; grid-template-columns: 1fr 1fr; gap:6px; align-items:center; font-size:.85rem; margin:4px 0; }
  .vac-rooms select, .vac-rooms input { font:inherit; padding:5px 6px; border-radius:8px; color:inherit;
    background: var(--card-background-color, #1f2630); border:1px solid var(--divider-color, rgba(255,255,255,.15)); }
  @media (max-width: 500px) { .ent { grid-template-columns: 28px minmax(0,1fr) minmax(0,1fr) 32px; } .ent .ent-icon { display:none; } }
`;
    if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-card-editor")) {
      class FloorplanCardEditor extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" });
          this._config = { entities: [] };
          this._status = "";
          this._error = "";
          this._selectedRoom = null;
        }
        setConfig(config) {
          if (config === this._lastFired) return;
          this._config = { ...config, entities: config.entities || [] };
          this._render();
        }
        set hass(hass) {
          const first = !this._hass;
          this._hass = hass;
          if (this._form) this._form.hass = hass;
          if (first) this._render();
        }
        _fire(config, rerender = true) {
          this._config = config;
          this._lastFired = config;
          this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
          if (rerender) this._render();
        }
        _render() {
          const cfg = this._config;
          const plan = cfg.plan_data;
          const rooms = plan ? plan.rooms : [];
          const summary = plan ? `${plural(rooms.length, ["pok\xF3j", "pokoje", "pokoi"])} \xB7 ${plural((plan.furniture || []).length, ["mebel", "meble", "mebli"])}` : cfg.plan ? `Plan z pliku: ${cfg.plan}` : "Brak planu \u2014 wczytaj plik .sh3d";
          this.shadowRoot.innerHTML = `
        <style>${STYLE6}</style>
        <div class="bar">
          <label class="upload"><input type="file" accept=".sh3d,application/zip">\u{1F4C1} ${plan ? "Wczytaj nowy plik .sh3d" : "Wczytaj plik .sh3d"}</label>
          <span class="status">${escapeHtml(this._status || summary)}</span>
          <span class="ver">v${CARD_VERSION}</span>
          ${this._error ? `<span class="error">${escapeHtml(this._error)}</span>` : ""}
        </div>
        ${plan ? `<div class="preview">${renderPlanSvg(plan)}</div>
          <p class="hint">Przeci\u0105gnij ikony w miejsca, gdzie stoj\u0105 urz\u0105dzenia. Kliknij pok\xF3j, aby zmieni\u0107 jego nazw\u0119.</p>` : ""}
        ${plan ? `<h4>Pokoje</h4><div class="rooms">${rooms.map((r) => `<label><span>${r.index}</span><input type="text" class="room-name" data-room-id="${escapeHtml(r.id)}"
              value="${escapeHtml(r.name || "")}" placeholder="Pok\xF3j ${r.index}"><input type="text" class="room-temp"
              data-room-id="${escapeHtml(r.id)}" list="fp-temp-entities" title="Temperatura w pokoju"
              value="${escapeHtml((cfg.room_temperatures || {})[r.id] || "")}" placeholder="\u{1F321} sensor.\u2026 / climate.\u2026"></label>`).join("")}</div>
          <datalist id="fp-temp-entities">${temperatureEntities(this._hass && this._hass.states).map((id) => `<option value="${escapeHtml(id)}"></option>`).join("")}</datalist>
          <p class="hint">\u{1F321} Temperatura pokoju (czujnik albo termostat) pokazuje si\u0119 przy nazwie pokoju.</p>` : ""}
        <h4>Opcje</h4>
        <label class="opt"><input type="checkbox" class="opt-group" ${cfg.group ? "checked" : ""}>
          Grupuj ikony le\u017C\u0105ce blisko siebie (klikni\u0119cie rozwija grup\u0119)</label>
        <label class="opt twin-opt"><span>Bli\u017Aniak 3D</span><input type="text" class="opt-twin" value="${escapeHtml(cfg.twin || "")}"
          placeholder="/local/mieszkanie.sh3d (plik z Sweet Home w /config/www)"></label>
        <h4>Encje</h4>
        <div class="ents">${cfg.entities.map((e, i) => `<div class="ent" data-i="${i}">
              <ha-icon icon="${escapeHtml(this._iconFor(e))}"></ha-icon>
              <span class="id" title="${escapeHtml(e.entity)}">${escapeHtml(e.entity)}</span>
              <input type="text" class="ent-name" placeholder="Nazwa" value="${escapeHtml(e.name || "")}">
              <input type="text" class="ent-icon" placeholder="Ikona (mdi:\u2026)" value="${escapeHtml(e.icon || "")}">
              <button class="remove" title="Usu\u0144">\u2715</button>
              ${e.entity.startsWith("vacuum.") && plan ? this._vacRoomsHtml(e, plan) : ""}
              ${e.entity.startsWith("media_player.") ? `<input type="text" class="ent-power" value="${escapeHtml(e.power_entity || "")}"
                placeholder="Blokada / zasilanie: input_boolean.\u2026 albo switch.\u2026 (opcjonalnie)">` : ""}
            </div>`).join("")}</div>
        <div class="add"></div>`;
          this._bind();
        }
        // Plan room → Roborock room. "auto" matches by name in the card.
        _vacRoomsHtml(conf, plan) {
          this._vacSegs = this._vacSegs || {};
          const segs = this._vacSegs[conf.entity];
          if (segs === void 0 && this._hass) {
            this._vacSegs[conf.entity] = null;
            fetchSegments(this._hass, conf.entity).catch(() => []).then((list) => {
              this._vacSegs[conf.entity] = list;
              this._render();
            });
          }
          const auto = new Map(vacuumRooms(plan.rooms, { entity: conf.entity }, segs || []).filter((r) => r.roomId).map((r) => [r.roomId, r]));
          const rows = plan.rooms.map((r) => {
            const val = conf.rooms && conf.rooms[r.id] !== void 0 ? String(conf.rooms[r.id]) : "";
            const a = auto.get(r.id);
            const input = segs && segs.length ? `<select class="vac-room" data-room-id="${escapeHtml(r.id)}">
              <option value="">${a ? `auto: ${escapeHtml(a.name)} (${a.segment})` : "\u2014 brak \u2014"}</option>
              ${segs.map((g) => `<option value="${g.segment}" ${val === String(g.segment) ? "selected" : ""}>${escapeHtml(g.name)} (${g.segment})</option>`).join("")}
            </select>` : `<input class="vac-room" type="number" data-room-id="${escapeHtml(r.id)}" value="${escapeHtml(val)}" placeholder="id segmentu">`;
            return `<label><span>${escapeHtml(r.name || r.id)}</span>${input}</label>`;
          }).join("");
          const note = segs === null || segs === void 0 ? "Pobieranie pokoi z odkurzacza\u2026" : segs.length ? "Pokoje z planu po\u0142\u0105czone z pokojami odkurzacza. \u201Eauto\u201D \u0142\u0105czy po nazwie." : "Nie uda\u0142o si\u0119 pobra\u0107 pokoi (roborock.get_maps). Wpisz id segment\xF3w r\u0119cznie.";
          return `<details class="vac-rooms"><summary>Pokoje do sprz\u0105tania</summary><p class="hint">${note}</p>${rows}</details>`;
        }
        _iconFor(conf) {
          const stateObj = this._hass && this._hass.states[conf.entity];
          return moduleFor(conf).badge(stateObj, conf, this._hass).icon;
        }
        _bind() {
          const root = this.shadowRoot;
          root.querySelector("input[type=file]").addEventListener("change", (e) => this._onFile(e.target.files[0]));
          root.querySelector(".opt-group").addEventListener("change", (e) => {
            const next = { ...this._config };
            if (e.target.checked) next.group = true;
            else delete next.group;
            this._fire(next, false);
          });
          root.querySelector(".opt-twin").addEventListener("change", (e) => {
            const next = { ...this._config };
            const v = e.target.value.trim();
            if (v) next.twin = v;
            else delete next.twin;
            this._fire(next, false);
          });
          root.querySelectorAll(".room-temp").forEach((input) => {
            input.addEventListener("change", () => {
              this._fire(setRoomTemperature(this._config, input.dataset.roomId, input.value), false);
            });
          });
          root.querySelectorAll(".room-name").forEach((input) => {
            input.addEventListener("change", () => {
              this._fire(renameRoom(this._config, input.dataset.roomId, input.value), false);
              this._refreshPreview();
            });
            input.addEventListener("focus", () => this._selectRoom(input.dataset.roomId, false));
          });
          root.querySelectorAll(".ent").forEach((row) => {
            const i = Number(row.dataset.i);
            row.querySelector(".ent-name").addEventListener("change", (e) => {
              this._fire(updateEntity(this._config, i, { name: e.target.value.trim() }), false);
              this._refreshPreview();
            });
            row.querySelector(".ent-icon").addEventListener("change", (e) => {
              this._fire(updateEntity(this._config, i, { icon: e.target.value.trim() }), false);
              row.querySelector("ha-icon").setAttribute("icon", this._iconFor(this._config.entities[i]));
              this._refreshPreview();
            });
            row.querySelectorAll(".vac-room").forEach((sel) => sel.addEventListener("change", () => {
              this._fire(setVacuumRoom(this._config, i, sel.dataset.roomId, sel.value), false);
            }));
            const vac = row.querySelector("details.vac-rooms");
            if (vac) {
              this._vacOpen = this._vacOpen || /* @__PURE__ */ new Set();
              if (this._vacOpen.has(i)) vac.open = true;
              vac.addEventListener("toggle", () => vac.open ? this._vacOpen.add(i) : this._vacOpen.delete(i));
            }
            const power = row.querySelector(".ent-power");
            if (power) power.addEventListener("change", (e) => {
              this._fire(updateEntity(this._config, i, { power_entity: e.target.value.trim() }), false);
              this._refreshPreview();
            });
            row.querySelector(".remove").addEventListener("click", () => this._fire(removeEntity(this._config, i)));
            row.addEventListener("mouseenter", () => this._highlight(i, true));
            row.addEventListener("mouseleave", () => this._highlight(i, false));
          });
          if (this._config.plan_data) this._bindPreview();
          this._renderAdd();
        }
        _bindPreview() {
          const preview = this.shadowRoot.querySelector(".preview");
          const svg = preview.querySelector("svg");
          const plan = this._config.plan_data;
          const vb = viewBox(plan);
          svg.querySelectorAll("path.room").forEach((p) => p.addEventListener("click", () => this._selectRoom(p.dataset.roomId, true)));
          if (this._selectedRoom) this._selectRoom(this._selectedRoom, false);
          this._config.entities.forEach((conf, i) => {
            const badge = document.createElement("div");
            badge.className = "drag-badge";
            badge.dataset.i = String(i);
            badge.dataset.entity = conf.entity;
            badge.title = conf.name || conf.entity;
            badge.innerHTML = `<ha-icon icon="${escapeHtml(this._iconFor(conf))}"></ha-icon>`;
            const place = (x, y) => {
              const { left, top } = toPercent(vb, x, y);
              badge.style.left = `${left}%`;
              badge.style.top = `${top}%`;
            };
            place(conf.x, conf.y);
            let pos = null;
            const toModel = (e) => {
              const pt = svg.createSVGPoint();
              pt.x = e.clientX;
              pt.y = e.clientY;
              const p = pt.matrixTransform(svg.getScreenCTM().inverse());
              const b = plan.bounds;
              return {
                x: Math.min(Math.max(p.x, b.minX), b.maxX),
                y: Math.min(Math.max(p.y, b.minY), b.maxY)
              };
            };
            badge.addEventListener("pointerdown", (e) => {
              e.preventDefault();
              badge.setPointerCapture(e.pointerId);
              badge.classList.add("dragging");
              pos = { x: conf.x, y: conf.y };
            });
            badge.addEventListener("pointermove", (e) => {
              if (!pos) return;
              pos = toModel(e);
              place(pos.x, pos.y);
            });
            const end = () => {
              if (!pos) return;
              badge.classList.remove("dragging");
              const { x, y } = pos;
              pos = null;
              if (Math.round(x) !== conf.x || Math.round(y) !== conf.y) {
                this._fire(moveEntity(this._config, i, x, y), false);
                conf = this._config.entities[i];
              }
            };
            badge.addEventListener("pointerup", end);
            badge.addEventListener("pointercancel", end);
            preview.appendChild(badge);
          });
        }
        _refreshPreview() {
          const preview = this.shadowRoot.querySelector(".preview");
          if (!preview || !this._config.plan_data) return;
          preview.innerHTML = renderPlanSvg(this._config.plan_data);
          this._bindPreview();
        }
        _selectRoom(roomId, focus) {
          this._selectedRoom = roomId;
          const root = this.shadowRoot;
          root.querySelectorAll("path.room").forEach((p) => p.classList.toggle("selected", p.dataset.roomId === roomId));
          if (focus) {
            const input = root.querySelector(`.room-name[data-room-id="${CSS.escape(roomId)}"]`);
            if (input) input.focus();
          }
        }
        _highlight(i, on) {
          const badge = this.shadowRoot.querySelector(`.drag-badge[data-i="${i}"]`);
          if (badge) badge.classList.toggle("hl", on);
        }
        _renderAdd() {
          const host = this.shadowRoot.querySelector(".add");
          const add = (entityId) => {
            const id = (entityId || "").trim();
            if (!id) return;
            if (this._hass && !this._hass.states[id]) {
              this._error = `Nie znaleziono encji ${id}`;
              this._render();
              return;
            }
            this._error = "";
            this._fire(addEntity(this._config, id));
          };
          if (customElements.get("ha-form")) {
            const form = document.createElement("ha-form");
            form.hass = this._hass;
            form.schema = [{ name: "entity", selector: { entity: {} } }];
            form.data = {};
            form.computeLabel = () => "Dodaj encj\u0119";
            form.addEventListener("value-changed", (e) => add(e.detail.value && e.detail.value.entity));
            this._form = form;
            host.appendChild(form);
            return;
          }
          this._form = null;
          const ids = this._hass ? Object.keys(this._hass.states).sort() : [];
          host.innerHTML = `<input type="text" class="add-entity" list="fp-entities" placeholder="Dodaj encj\u0119, np. light.salon">
        <datalist id="fp-entities">${ids.map((id) => `<option value="${escapeHtml(id)}">`).join("")}</datalist>
        <button class="add-btn">Dodaj</button>`;
          const input = host.querySelector(".add-entity");
          host.querySelector(".add-btn").addEventListener("click", () => add(input.value));
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") add(input.value);
          });
        }
        async _onFile(file) {
          if (!file) return;
          this._status = "Wczytywanie\u2026";
          this._error = "";
          this._render();
          try {
            const status = this.shadowRoot.querySelector(".status");
            const plan = await sh3dToPlan(await file.arrayBuffer(), {}, {
              shapes: true,
              onProgress: (i, n3) => {
                if (status) status.textContent = `Kszta\u0142ty mebli z modeli 3D: ${i}/${n3}\u2026`;
              }
            });
            this._status = "";
            this._fire(applyPlan(this._config, plan));
          } catch (err) {
            this._status = "";
            this._error = err.message;
            this._render();
          }
        }
      }
      customElements.define("floorplan-card-editor", FloorplanCardEditor);
    }
  }
});

// www/floorplan/floorplan-card.js
init_plan_render();
init_registry();

// www/floorplan/plan3d.js
var WALL_LEVELS = { high: 1, medium: 0.38, low: 0.12 };
var LEVEL_NAMES = { high: "Wysokie", medium: "\u015Arednie", low: "Niskie" };
function openingSpan(o, wallHeight) {
  if (typeof o.bottom === "number" && typeof o.top === "number") return { bottom: o.bottom, top: Math.min(o.top, wallHeight) };
  const name = String(o.name || "").toLowerCase();
  if (o.kind === "door" || /balkon|drzwi|door/.test(name)) return { bottom: 0, top: Math.min(210, wallHeight * 0.85) };
  return { bottom: 90, top: Math.min(220, wallHeight * 0.9) };
}
function wallOpenings(wall, openings, wallHeight) {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (!len) return [];
  const ux = dx / len;
  const uy = dy / len;
  const out = [];
  for (const o of openings || []) {
    const t = (o.x - wall.x1) * ux + (o.y - wall.y1) * uy;
    const dist = Math.abs((o.x - wall.x1) * -uy + (o.y - wall.y1) * ux);
    if (dist > Math.max(wall.thickness || 0, o.depth || 0) / 2 + 12) continue;
    if (t < -o.width / 2 || t > len + o.width / 2) continue;
    const from = Math.max(0, t - o.width / 2);
    const to = Math.min(len, t + o.width / 2);
    if (to - from < 5) continue;
    const span = openingSpan(o, wallHeight);
    out.push({ from, to, ...span, glass: o.kind === "window" });
  }
  return out.sort((a, b) => a.from - b.from);
}
var r1 = (v) => Math.round(v * 10) / 10;
function wallPieces(plan, level = "high") {
  const H = plan.wallHeight || 250;
  const cut = H * (WALL_LEVELS[level] || 1);
  const pieces = [];
  for (const w of plan.walls || []) {
    if (w.arc) continue;
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (len < 1) continue;
    const height = Math.min(w.height || H, H);
    const angle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
    const ux = (w.x2 - w.x1) / len;
    const uy = (w.y2 - w.y1) / len;
    const push = (from, to, z0, z1, glass = false) => {
      z1 = Math.min(z1, cut);
      if (to - from < 0.5 || z1 - z0 < 0.5) return;
      pieces.push({
        x: r1(w.x1 + ux * from),
        y: r1(w.y1 + uy * from),
        angle,
        length: r1(to - from),
        thickness: w.thickness || 10,
        z0: r1(z0),
        z1: r1(z1),
        glass
      });
    };
    let at = 0;
    for (const o of wallOpenings(w, plan.openings, height)) {
      if (o.from > at) push(at, o.from, 0, height);
      const from = Math.max(o.from, at);
      push(from, o.to, 0, o.bottom);
      push(from, o.to, o.top, height);
      if (o.glass) push(from, o.to, o.bottom, o.top, true);
      at = Math.max(at, o.to);
    }
    push(at, len, 0, height);
  }
  return pieces;
}
function faceShade(normal, rotDeg) {
  const screen = normal + rotDeg * Math.PI / 180;
  const light = -3 * Math.PI / 4;
  return 0.55 + 0.4 * Math.max(0, Math.cos(screen - light));
}
function fitView({ W, H, points, rot = 0, tilt = 50, persp = 1800, margin = 0.9 }) {
  const rz = rot * Math.PI / 180;
  const rx = tilt * Math.PI / 180;
  let s = 1;
  let tx = 0;
  let ty = 0;
  for (let i = 0; i < 6; i++) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y, z] of points) {
      const x1 = x * Math.cos(rz) - y * Math.sin(rz);
      const y1 = x * Math.sin(rz) + y * Math.cos(rz);
      const y2 = y1 * Math.cos(rx) - z * Math.sin(rx);
      const z2 = y1 * Math.sin(rx) + z * Math.cos(rx);
      const k = persp / (persp - z2 * s);
      const X = (x1 * s + tx) * k;
      const Y = (y2 * s + ty) * k;
      minX = Math.min(minX, X);
      maxX = Math.max(maxX, X);
      minY = Math.min(minY, Y);
      maxY = Math.max(maxY, Y);
    }
    const f = Math.min(W * margin / (maxX - minX || 1), H * margin / (maxY - minY || 1));
    s *= f;
    tx = (tx - (minX + maxX) / 2) * f;
    ty = (ty - (minY + maxY) / 2) * f;
  }
  return { s: Math.round(s * 1e3) / 1e3, tx: Math.round(tx), ty: Math.round(ty) };
}
function orbitFit({ W, H, points, tilt = 50, persp = 1800, margin = 0.9, step = 15 }) {
  const rx = tilt * Math.PI / 180;
  let s = 1;
  let ty = 0;
  for (let i = 0; i < 6; i++) {
    let halfX = 0, minY = Infinity, maxY = -Infinity;
    for (let rot = 0; rot < 360; rot += step) {
      const rz = rot * Math.PI / 180;
      for (const [x, y, z] of points) {
        const x1 = x * Math.cos(rz) - y * Math.sin(rz);
        const y1 = x * Math.sin(rz) + y * Math.cos(rz);
        const y2 = y1 * Math.cos(rx) - z * Math.sin(rx);
        const z2 = y1 * Math.sin(rx) + z * Math.cos(rx);
        const k = persp / (persp - z2 * s);
        halfX = Math.max(halfX, Math.abs(x1 * s * k));
        const Y = (y2 * s + ty) * k;
        minY = Math.min(minY, Y);
        maxY = Math.max(maxY, Y);
      }
    }
    const f = Math.min(W * margin / (2 * halfX || 1), H * margin / (maxY - minY || 1));
    s *= f;
    ty = (ty - (minY + maxY) / 2) * f;
  }
  return { s: Math.round(s * 1e3) / 1e3, tx: 0, ty: Math.round(ty) };
}

// www/floorplan/floorplan-card.js
init_version();
init_labels();
init_furniture();

// www/floorplan/cluster.js
function clusterPoints(points, dist) {
  const parent = points.map((_, i) => i);
  const find = (i) => parent[i] === i ? i : parent[i] = find(parent[i]);
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) < dist) {
        parent[find(j)] = find(i);
      }
    }
  }
  const groups = /* @__PURE__ */ new Map();
  points.forEach((p, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(p);
  });
  return [...groups.values()].map((members) => ({
    ids: members.map((p) => p.id),
    x: members.reduce((s, p) => s + p.x, 0) / members.length,
    y: members.reduce((s, p) => s + p.y, 0) / members.length
  }));
}
function ringRadius(n3, gap = 44, min = 40) {
  return Math.max(min, n3 * gap / (2 * Math.PI));
}
function ringPositions(members, cx, cy, r, bounds) {
  let ox = cx;
  let oy = cy;
  if (bounds) {
    const pad = bounds.pad || 0;
    ox = Math.min(Math.max(cx, r + pad), Math.max(r + pad, bounds.w - r - pad));
    oy = Math.min(Math.max(cy, r + pad), Math.max(r + pad, bounds.h - r - pad));
  }
  const angleOf = (m) => m.x === cx && m.y === cy ? -Math.PI / 2 : Math.atan2(m.y - cy, m.x - cx);
  const order = members.map((m, i) => ({ i, a: angleOf(m) })).sort((p, q) => p.a - q.a);
  const step = 2 * Math.PI / members.length;
  const start = members.length === 2 ? order[0].a : -Math.PI / 2;
  const out = new Array(members.length);
  order.forEach(({ i }, k) => {
    const a = start + k * step;
    out[i] = { x: ox + r * Math.cos(a), y: oy + r * Math.sin(a) };
  });
  return out;
}
function springStep(s, target, k = 0.14, damping = 0.76) {
  s.vx = (s.vx + (target.x - s.x) * k) * damping;
  s.vy = (s.vy + (target.y - s.y) * k) * damping;
  s.x += s.vx;
  s.y += s.vy;
  return Math.abs(s.vx) + Math.abs(s.vy) > 0.05 || Math.hypot(target.x - s.x, target.y - s.y) > 0.3;
}

// www/floorplan/popover.js
var clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
function placePopover(a, size, vp, { margin = 8, gap = 12 } = {}) {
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
  if (above >= margin) return horizontal(above, "top");
  const below = a.bottom + gap;
  if (below + h <= vp.height - margin) return horizontal(below, "bottom");
  if (a.right + gap + w <= vp.width - margin) return vertical(a.right + gap, "right");
  if (a.left - gap - w >= margin) return vertical(a.left - gap - w, "left");
  return horizontal(clamp(below, margin, vp.height - h - margin), "bottom");
}

// www/floorplan/floorplan-card.js
init_rooms();

// www/floorplan/mini-player.js
function miniPlayerRows(hass, entityConfs) {
  const confs = entityConfs.filter((c) => String(c.entity).startsWith("media_player.") && hass.states[c.entity]);
  const onCard = new Set(confs.map((c) => c.entity));
  const nameOf = (id) => {
    const conf = confs.find((c) => c.entity === id);
    const st = hass.states[id];
    return conf && conf.name || st && st.attributes.friendly_name || id;
  };
  const rows = [];
  for (const c of confs) {
    const st = hass.states[c.entity];
    if (st.state !== "playing" && st.state !== "paused") continue;
    const members = st.attributes.group_members || [];
    const leader = members.length > 1 ? members[0] : c.entity;
    if (leader !== c.entity && onCard.has(leader)) continue;
    const a = st.attributes;
    rows.push({
      entity: c.entity,
      title: a.media_title || "Bez tytu\u0142u",
      artist: a.media_artist || "",
      picture: a.entity_picture || null,
      playing: st.state === "playing",
      speakers: (members.length > 1 ? members.filter((m) => onCard.has(m)) : [c.entity]).map(nameOf)
    });
  }
  return rows;
}

// www/floorplan/modules/speaker.js
init_popup_style();
init_registry();

// www/floorplan/ma-api.js
async function findMaEntryId(hass) {
  const entries = await hass.callWS({ type: "config_entries/get", domain: "music_assistant" });
  const loaded = (entries || []).find((e) => e.state === "loaded");
  return loaded ? loaded.entry_id : null;
}
async function recentPlaylists(hass, entryId, limit = 12) {
  const res = await hass.callWS({
    type: "call_service",
    domain: "music_assistant",
    service: "get_library",
    service_data: {
      config_entry_id: entryId,
      media_type: "playlist",
      order_by: "last_played_desc",
      limit
    },
    return_response: true
  });
  const items = res && res.response && res.response.items || [];
  return items.map((i) => ({ uri: i.uri, name: i.name, image: i.image || null }));
}

// www/floorplan/modules/speaker.js
init_plan_render();
function nowPlaying(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  return {
    title: a.media_title || "Nic nie gra",
    artist: a.media_artist || "",
    picture: a.entity_picture || null,
    playing: !!stateObj && stateObj.state === "playing",
    volume: typeof a.volume_level === "number" ? a.volume_level : 0
  };
}
function playlistViewState({ loading, error, items }) {
  if (loading) return "loading";
  if (error) return "error";
  return items.length ? "list" : "empty";
}
var GROUPING = 524288;
var STREAM_LIMIT_RE = /simultaneous streams|reached its limit/i;
function friendlyError(err) {
  const message = err && err.message || String(err);
  if (STREAM_LIMIT_RE.test(message)) {
    return {
      kind: "stream_limit",
      text: "Spotify pozwala na 1 strumie\u0144 naraz \u2013 muzyka gra ju\u017C na innym odtwarzaczu."
    };
  }
  return { kind: "generic", text: `Nie uda\u0142o si\u0119: ${message}` };
}
function groupCandidates(hass, selfId, entityConfs) {
  const self = hass.states[selfId];
  const members = self && self.attributes.group_members || [];
  const canSelf = !!self && (self.attributes.supported_features & GROUPING) !== 0;
  return entityConfs.filter((c) => c.entity !== selfId && String(c.entity).startsWith("media_player.") && hass.states[c.entity]).map((c) => {
    const st = hass.states[c.entity];
    return {
      entity: c.entity,
      name: c.name || st.attributes.friendly_name || c.entity,
      joined: members.includes(c.entity) || (st.attributes.group_members || []).includes(selfId),
      playing: st.state === "playing",
      title: st.attributes.media_title || "",
      canGroup: canSelf && (st.attributes.supported_features & GROUPING) !== 0
    };
  });
}
var round2 = (v) => Math.round(v * 100) / 100;
function volumeTargets(hass, selfId, entityConfs = []) {
  const nameOf = (id) => {
    const conf = entityConfs.find((c) => c.entity === id);
    const st = hass.states[id];
    return conf && conf.name || st && st.attributes.friendly_name || id;
  };
  const volOf = (id) => {
    const v = hass.states[id] && hass.states[id].attributes.volume_level;
    return typeof v === "number" ? v : 0;
  };
  const self = hass.states[selfId];
  const ids = (self && self.attributes.group_members || []).filter((id) => hass.states[id]);
  if (ids.length < 2) {
    return { grouped: false, volume: volOf(selfId), members: [{ entity: selfId, name: nameOf(selfId), volume: volOf(selfId) }] };
  }
  const members = ids.map((id) => ({ entity: id, name: nameOf(id), volume: volOf(id) }));
  return { grouped: true, volume: round2(members.reduce((s, m) => s + m.volume, 0) / members.length), members };
}
function playbackConflicts(hass, selfId, entityConfs) {
  return groupCandidates(hass, selfId, entityConfs).filter((c) => c.playing && !c.joined);
}
var TURN_ON_OFF = 128 | 256;
function speakerPower(hass, conf) {
  const st = hass && hass.states[conf.entity];
  if (conf.power_entity) {
    const lock = hass && hass.states[conf.power_entity];
    return { mode: "lock", entity: conf.power_entity, on: !!lock && lock.state === "on", missing: !lock };
  }
  if (st && st.attributes.supported_features & TURN_ON_OFF) {
    return { mode: "native", on: !["off", "unavailable"].includes(st.state) };
  }
  return { mode: "playback", on: !!st && st.state === "playing" };
}
function powerCalls(power, entity) {
  const me = { entity_id: entity };
  if (power.mode === "lock") {
    return power.on ? [["media_player", "media_stop", {}, me], ["homeassistant", "turn_off", {}, { entity_id: power.entity }]] : [["homeassistant", "turn_on", {}, { entity_id: power.entity }]];
  }
  if (power.mode === "native") return [["media_player", power.on ? "turn_off" : "turn_on", {}, me]];
  return [["media_player", power.on ? "media_stop" : "media_play", {}, me]];
}
var speakerModule = {
  badge(stateObj, conf, hass) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    const playing = stateObj.state === "playing";
    const locked = !!(conf.power_entity && hass && !speakerPower(hass, conf).on);
    if (locked) return { icon: "mdi:speaker-off", active: false, pulse: false, unavailable: false, muted: true };
    return {
      icon: conf.icon || "mdi:speaker",
      active: playing,
      pulse: playing,
      unavailable: stateObj.state === "unavailable"
    };
  },
  tap(ctx) {
    const el = document.createElement("floorplan-speaker-popup");
    el.conf = ctx.conf;
    el.entryId = ctx.card.maEntryId || null;
    el.speakers = ctx.card._config && ctx.card._config.entities || [];
    el.hass = ctx.hass;
    if (ctx.card.openPopup(el, ctx.anchor)) el.load();
  }
};
registerModule("speaker", speakerModule);
var STYLE = BASE_STYLE + `
  :host { font-family: var(--paper-font-body1_-_font-family, inherit); }
  .head { margin-bottom:12px; }
  .np { display:flex; gap:12px; align-items:center; padding:10px; border-radius:14px; background: rgba(255,255,255,.05); }
  .np .art { width:56px; height:56px; border-radius:10px; flex:none; background:#2b333e center/cover no-repeat;
             display:flex; align-items:center; justify-content:center; color:#7d8794; }
  .np .meta { flex:1; min-width:0; }
  .np .title { font-weight:500; font-size:.92rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .np .artist { opacity:.65; font-size:.8rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:2px; }
  .controls { display:flex; align-items:center; gap:4px; flex:none; }
  .controls button { border:0; color:inherit; cursor:pointer; border-radius:50%; display:flex; align-items:center;
                     justify-content:center; width:36px; height:36px; background:none; padding:0; }
  .controls button:hover { background: rgba(255,255,255,.08); }
  .controls .playpause { width:42px; height:42px; background: var(--primary-color, #4fa3ff); color:#fff; }
  .controls .playpause:hover { background: var(--primary-color, #4fa3ff); filter: brightness(1.1); }
  :host([data-off]) .np, :host([data-off]) .vol-host { opacity:.45; }
  .vol { display:flex; align-items:center; gap:10px; font-size:.8rem; margin-top:12px; }
  .vol ha-icon { --mdc-icon-size:18px; opacity:.7; flex:none; }
  .vol input { flex:1; min-width:0; accent-color: var(--primary-color, #4fa3ff); margin:0; }
  .vol .vl { flex:none; opacity:.7; font-size:.75rem; }
  .pct { width:34px; flex:none; text-align:right; opacity:.6; font-size:.75rem; }
  .grid { display:flex; gap:10px; overflow-x:auto; scroll-snap-type:x mandatory; padding-bottom:4px; scrollbar-width: thin; }
  .tile { flex:none; width:76px; scroll-snap-align:start; background:none; border:0; padding:0; color:inherit;
          cursor:pointer; text-align:left; font:inherit; }
  .tile .cover { width:76px; height:76px; border-radius:10px; background:#2b333e center/cover no-repeat;
                 display:flex; align-items:center; justify-content:center; color:#7d8794;
                 transition: transform .15s ease, box-shadow .15s ease; }
  .tile:hover .cover { transform: translateY(-2px); box-shadow: 0 6px 14px rgba(0,0,0,.35); }
  .tile.starting .cover { box-shadow: 0 0 0 3px var(--primary-color, #4fa3ff); }
  .tile .name { margin-top:5px; font-size:.72rem; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2;
                -webkit-box-orient:vertical; overflow:hidden; }
  .msg { opacity:.65; padding:8px 2px; font-size:.85rem; }
  .alert { margin-top:12px; padding:10px 12px; border-radius:12px; font-size:.82rem; line-height:1.35;
           background: rgba(255,107,107,.12); border:1px solid rgba(255,107,107,.35); }
  .alert .actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
  .alert button, .alert .x { font:inherit; font-size:.78rem; border:0; border-radius:14px; padding:5px 10px; cursor:pointer;
           background: rgba(255,255,255,.1); color:inherit; }
  .alert button.primary { background: var(--primary-color, #4fa3ff); color:#fff; }
  .alert-head { display:flex; gap:8px; align-items:flex-start; }
  .alert-head span { flex:1; }
  .alert .x { padding:0 6px; background:none; opacity:.7; }
  .label .n { text-transform:none; letter-spacing:0; color: var(--primary-color, #4fa3ff); opacity:1; }
  .group-host { margin-top:2px; }
  .pills { display:flex; flex-wrap:wrap; gap:8px; }
  .pill { font:inherit; font-size:.84rem; color:inherit; cursor:pointer; display:flex; align-items:center; gap:8px;
          padding:6px 14px 6px 6px; border-radius:20px; border:1px solid rgba(255,255,255,.12);
          background: rgba(255,255,255,.04); transition: background .15s, border-color .15s; }
  .pill:hover { background: rgba(255,255,255,.09); }
  .pill .mark { width:24px; height:24px; border-radius:50%; display:flex; align-items:center; justify-content:center;
                background: rgba(255,255,255,.1); font-size:.85rem; flex:none; }
  .pill.on { background: color-mix(in srgb, var(--primary-color, #4fa3ff) 22%, transparent);
             border-color: var(--primary-color, #4fa3ff); }
  .pill.on .mark { background: var(--primary-color, #4fa3ff); color:#fff; }
  .pill.busy { opacity:.6; pointer-events:none; }
  .pill:disabled { opacity:.4; cursor:not-allowed; }
  .pill .who { display:flex; align-items:center; gap:6px; }
  .eq { display:inline-flex; align-items:flex-end; gap:2px; height:10px; }
  .eq i { width:2px; background: var(--primary-color, #4fa3ff); animation: eq 1s ease-in-out infinite; }
  .eq i:nth-child(2) { animation-delay: -.3s; } .eq i:nth-child(3) { animation-delay: -.6s; }
  @keyframes eq { 0%,100% { height:3px; } 50% { height:10px; } }
`;
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-speaker-popup")) {
  class FloorplanSpeakerPopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._list = { loading: true, error: null, items: [] };
      this._starting = null;
      this._dragging = false;
      this._loaded = false;
    }
    set hass(hass) {
      this._hass = hass;
      if (!this.shadowRoot.firstChild) this._renderShell();
      this._updateNowPlaying();
    }
    get hass() {
      return this._hass;
    }
    async load() {
      if (this._loaded) return;
      this._loaded = true;
      this._list = { loading: true, error: null, items: [] };
      this._renderList();
      try {
        const entryId = this.conf.ma_config_entry_id || this.entryId || await findMaEntryId(this._hass);
        if (!entryId) throw new Error("Brak integracji Music Assistant");
        this._list = { loading: false, error: null, items: await recentPlaylists(this._hass, entryId) };
      } catch (err) {
        console.warn("floorplan-card: get_library failed", err);
        this._list = { loading: false, error: err, items: [] };
      }
      this._renderList();
    }
    get _stateObj() {
      return this._hass && this._hass.states[this.conf.entity];
    }
    _renderShell() {
      const name = this.conf.name || this._stateObj && this._stateObj.attributes.friendly_name || this.conf.entity;
      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub state"></div></h2>
          <button class="power" aria-label="W\u0142\u0105cz / wy\u0142\u0105cz"></button></div>
        <div class="np">
          <div class="art"><ha-icon icon="mdi:music"></ha-icon></div>
          <div class="meta"><div class="title"></div><div class="artist"></div></div>
          <div class="controls">
            <button class="playpause" title="Odtw\xF3rz / pauza"><ha-icon icon="mdi:play"></ha-icon></button>
            <button class="next" title="Nast\u0119pny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
          </div>
        </div>
        <div class="vol-host"></div>
        <div class="alert-host"></div>
        <div class="label">Ostatnio odtwarzane</div>
        <div class="list"></div>
        <div class="group-host"></div>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      const call = (service, data = {}) => this._call("media_player", service, { entity_id: this.conf.entity, ...data });
      $(".playpause").addEventListener("click", () => {
        const playing = nowPlaying(this._stateObj).playing;
        const run = () => this._call("media_player", "media_play_pause", { entity_id: this.conf.entity }, void 0, run);
        if (playing) run();
        else this._startPlayback(run, { resume: true });
      });
      $(".next").addEventListener("click", () => call("media_next_track"));
      $(".power").addEventListener("click", async () => {
        for (const [d, svc, data, target] of powerCalls(speakerPower(this._hass, this.conf), this.conf.entity)) {
          if (!await this._call(d, svc, data, target)) break;
        }
      });
      this._renderList();
    }
    // Calls a service; failures become an inline alert instead of an unhandled rejection.
    async _call(domain, service, data = {}, target, retry = null) {
      try {
        await this._hass.callService(domain, service, data, target, false);
        this._setAlert(null);
        return true;
      } catch (err) {
        console.warn(`floorplan-card: ${domain}.${service} failed`, err);
        this._setAlert({ ...friendlyError(err), retry });
        return false;
      }
    }
    // Starts playback via `run` (an async fn returning true/false), asking first when
    // another speaker on the card is already playing (Spotify allows one stream).
    _startPlayback(run, { resume = false } = {}) {
      const power = speakerPower(this._hass, this.conf);
      if (power.mode === "lock" && !power.on) {
        this._setAlert({ kind: "locked", text: "G\u0142o\u015Bnik jest wy\u0142\u0105czony (blokada). W\u0142\u0105czy\u0107 i zagra\u0107?", retry: run });
        return Promise.resolve(false);
      }
      const conflicts = playbackConflicts(this._hass, this.conf.entity, this.speakers || []);
      if (!conflicts.length) return run();
      const names = conflicts.map((c) => c.name).join(", ");
      this._setAlert({
        kind: "conflict",
        text: `${names} ju\u017C gra. Spotify pozwala na 1 strumie\u0144 naraz \u2013 co zrobi\u0107?`,
        retry: run,
        resume
      });
      return Promise.resolve(false);
    }
    async _stopOthersAndRun(sources, run) {
      for (const source of sources) {
        const ok = await this._call("media_player", "media_stop", {}, { entity_id: source });
        if (!ok) return false;
      }
      return run();
    }
    _setAlert(alert) {
      this._alert = alert;
      this._renderAlert();
    }
    _renderAlert() {
      const host = this.shadowRoot.querySelector(".alert-host");
      if (!host) return;
      const a = this._alert;
      if (!a) {
        host.innerHTML = "";
        this._alertKey = null;
        return;
      }
      const self = this.conf.entity;
      const others = a.kind === "stream_limit" || a.kind === "conflict" ? groupCandidates(this._hass, self, this.speakers || []).filter((c) => c.playing && !c.joined) : [];
      const btn = (action, o, label, primary = false) => `<button class="${primary ? "primary" : ""}" data-action="${action}" data-source="${escapeHtml(o ? o.entity : "")}">${escapeHtml(label)}</button>`;
      const actions = [
        ...others.map((o) => a.retry ? btn("stop-play", o, `Zatrzymaj ${o.name} i graj tutaj`, true) : ""),
        ...others.map((o) => !a.retry || a.resume ? btn("transfer", o, `Przenie\u015B z: ${o.name}`, !a.retry) : ""),
        ...others.map((o) => o.canGroup ? btn("join", o, `Graj razem z: ${o.name}`) : ""),
        a.kind === "conflict" ? btn("force", null, "Graj mimo to") : "",
        a.kind === "locked" ? btn("unlock", null, "W\u0142\u0105cz i graj", true) : ""
      ].join("");
      const key = a.text + actions;
      if (key === this._alertKey) return;
      this._alertKey = key;
      host.innerHTML = `<div class="alert" role="alert">
          <div class="alert-head"><span>${escapeHtml(a.text)}</span><button class="x" aria-label="Zamknij">\u2715</button></div>
          ${actions ? `<div class="actions">${actions}</div>` : ""}
        </div>`;
      host.querySelector(".x").addEventListener("click", () => this._setAlert(null));
      host.querySelectorAll("button[data-action]").forEach(
        (b) => b.addEventListener("click", () => {
          const source = b.dataset.source;
          const action = b.dataset.action;
          const retry = a.retry;
          if (action === "transfer") {
            this._call("music_assistant", "transfer_queue", { source_player: source, auto_play: true }, { entity_id: self });
          } else if (action === "join") {
            this._call("media_player", "join", { group_members: [self] }, { entity_id: source });
          } else if (action === "stop-play") {
            this._setAlert(null);
            this._stopOthersAndRun([source], retry);
          } else if (action === "unlock") {
            this._setAlert(null);
            this._call("homeassistant", "turn_on", {}, { entity_id: this.conf.power_entity }).then((ok) => ok && this._startPlayback(retry));
          } else if (action === "force") {
            this._setAlert(null);
            retry();
          }
        })
      );
    }
    _bindSlider(input) {
      const pct = input.parentElement.querySelector(".pct");
      input.addEventListener("pointerdown", () => this._dragging = input);
      input.addEventListener("input", () => pct.textContent = `${Math.round(input.value * 100)}%`);
      input.addEventListener("change", () => {
        this._dragging = null;
        const v = Number(input.value);
        this._call("media_player", "volume_set", { volume_level: v }, { entity_id: this.conf.entity });
      });
    }
    // One slider: always this speaker only, also when it plays in a group.
    _renderVolume() {
      const host = this.shadowRoot.querySelector(".vol-host");
      if (!host) return;
      const st = this._stateObj;
      const volume = st && typeof st.attributes.volume_level === "number" ? st.attributes.volume_level : 0;
      if (!this._volKey) {
        this._volKey = "single";
        host.innerHTML = `<div class="vol"><ha-icon icon="mdi:volume-medium"></ha-icon>
            <input class="volume" type="range" min="0" max="1" step="0.01" aria-label="G\u0142o\u015Bno\u015B\u0107"><span class="pct"></span></div>`;
        this._bindSlider(host.querySelector("input"));
      }
      const set = (input, v) => {
        if (!input || this._dragging === input || this.shadowRoot.activeElement === input) return;
        input.value = String(v);
        input.parentElement.querySelector(".pct").textContent = `${Math.round(v * 100)}%`;
      };
      set(host.querySelector(".volume"), volume);
    }
    // Collapsible "Graj też na" section: which other speakers play together with this one.
    _renderGroup() {
      const host = this.shadowRoot.querySelector(".group-host");
      if (!host) return;
      const list = groupCandidates(this._hass, this.conf.entity, this.speakers || []);
      if (!list.length) {
        host.innerHTML = "";
        this._groupKey = null;
        return;
      }
      const key = JSON.stringify(list);
      if (key === this._groupKey) return;
      this._groupKey = key;
      const joined = list.filter((c) => c.joined);
      host.innerHTML = `<div class="label">Graj te\u017C na${joined.length ? ` <span class="n">\xB7 razem ${joined.length + 1}</span>` : ""}</div>
        <div class="pills">${list.map((c) => `<button class="pill ${c.joined ? "on" : ""}" data-entity="${escapeHtml(c.entity)}" aria-pressed="${c.joined}"
              ${c.canGroup ? "" : 'disabled title="Ten odtwarzacz nie obs\u0142uguje grupowania"'}>
              <span class="mark">${c.joined ? "\u2713" : "+"}</span>
              <span class="who">${escapeHtml(c.name)}${!c.joined && c.playing ? '<span class="eq" title="Gra"><i></i><i></i><i></i></span>' : ""}</span>
            </button>`).join("")}</div>`;
      host.querySelectorAll(".pill[data-entity]").forEach(
        (pill) => pill.addEventListener("click", async () => {
          const other = pill.dataset.entity;
          const join = !pill.classList.contains("on");
          pill.classList.add("busy");
          const ok = join ? await this._call("media_player", "join", { group_members: [other] }, { entity_id: this.conf.entity }) : await this._call("media_player", "unjoin", {}, { entity_id: other });
          pill.classList.remove("busy");
          if (!ok) {
            this._groupKey = null;
            this._renderGroup();
          }
        })
      );
    }
    _updateNowPlaying() {
      const root = this.shadowRoot;
      if (!root.querySelector(".np")) return;
      const np = nowPlaying(this._stateObj);
      root.querySelector(".title").textContent = np.title;
      root.querySelector(".artist").textContent = np.artist;
      const art = root.querySelector(".art");
      art.style.backgroundImage = np.picture ? `url("${np.picture}")` : "";
      art.querySelector("ha-icon").style.display = np.picture ? "none" : "";
      root.querySelector(".playpause ha-icon").setAttribute("icon", np.playing ? "mdi:pause" : "mdi:play");
      const st = this._stateObj;
      const power = speakerPower(this._hass, this.conf);
      const off = power.mode !== "playback" && !power.on;
      this.toggleAttribute("data-off", off);
      const pw = root.querySelector(".power");
      pw.classList.toggle("on", power.on);
      pw.title = power.mode === "lock" ? "Blokada: wy\u0142\u0105czony nie zagra, nawet je\u015Bli co\u015B go uruchomi" : power.mode === "native" ? "W\u0142\u0105cz / wy\u0142\u0105cz" : "Graj / zatrzymaj";
      const group = volumeTargets(this._hass, this.conf.entity, this.speakers || []);
      const label = { playing: "Gra", paused: "Wstrzymany", idle: "Bezczynny", off: "Wy\u0142\u0105czony", unavailable: "Niedost\u0119pny" };
      const text = power.mode === "lock" && !power.on ? "\u{1F512} Wy\u0142\u0105czony (blokada)" : label[st ? st.state : "unavailable"] || st && st.state || "";
      root.querySelector(".state").textContent = text + (group.grouped ? ` \xB7 grupa ${group.members.length}` : "");
      this._renderGroup();
      this._renderVolume();
      if (this._alert && this._alert.kind === "stream_limit") this._renderAlert();
      if (this._starting && np.title !== this._starting.title) {
        this._starting = null;
        root.querySelectorAll(".tile.starting").forEach((t) => t.classList.remove("starting"));
      }
    }
    _renderList() {
      const host = this.shadowRoot.querySelector(".list");
      if (!host) return;
      const view = playlistViewState(this._list);
      if (view === "loading") host.innerHTML = '<div class="msg">\u0141adowanie\u2026</div>';
      else if (view === "error") host.innerHTML = '<div class="msg">Nie uda\u0142o si\u0119 pobra\u0107 playlist.</div>';
      else if (view === "empty") host.innerHTML = '<div class="msg">Brak ostatnio odtwarzanych playlist.</div>';
      else {
        host.innerHTML = `<div class="grid">${this._list.items.map(
          (p, i) => `
            <button class="tile" data-i="${i}" title="${escapeHtml(p.name)}">
              <div class="cover" ${p.image ? `style="background-image:url(&quot;${escapeHtml(p.image)}&quot;)"` : ""}>
                ${p.image ? "" : '<ha-icon icon="mdi:playlist-music"></ha-icon>'}
              </div>
              <div class="name">${escapeHtml(p.name)}</div>
            </button>`
        ).join("")}</div>`;
        host.querySelectorAll(".tile").forEach(
          (tile) => tile.addEventListener("click", () => {
            const item = this._list.items[Number(tile.dataset.i)];
            host.querySelectorAll(".tile.starting").forEach((t) => t.classList.remove("starting"));
            tile.classList.add("starting");
            this._starting = { uri: item.uri, title: nowPlaying(this._stateObj).title };
            const run = () => this._call(
              "music_assistant",
              "play_media",
              { media_id: item.uri, media_type: "playlist", enqueue: "replace" },
              { entity_id: this.conf.entity },
              run
            ).then((ok) => {
              if (!ok) {
                tile.classList.remove("starting");
                this._starting = null;
              }
              return ok;
            });
            this._startPlayback(run).then((started) => {
              if (started === false && this._alert && ["conflict", "locked"].includes(this._alert.kind)) {
                tile.classList.remove("starting");
                this._starting = null;
              }
            });
          })
        );
      }
    }
  }
  customElements.define("floorplan-speaker-popup", FloorplanSpeakerPopup);
}

// www/floorplan/modules/light.js
init_registry();
init_plan_render();
var WARM = [255, 196, 107];
var COLOR_MODES = ["hs", "rgb", "rgbw", "rgbww", "xy"];
var DIM_MODES = ["brightness", "color_temp", "white", ...COLOR_MODES];
var PRESETS = [
  [255, 147, 41],
  [255, 214, 170],
  [255, 255, 255],
  [255, 64, 64],
  [255, 140, 0],
  [255, 230, 60],
  [80, 220, 100],
  [0, 200, 255],
  [60, 90, 255],
  [190, 80, 255],
  [255, 70, 180]
];
function kelvinToRgb(kelvin) {
  const t = kelvin / 100;
  const clamp2 = (v) => Math.round(Math.min(255, Math.max(0, v)));
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [clamp2(r), clamp2(g), clamp2(b)];
}
function lightCaps(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  const modes = a.supported_color_modes || [];
  return {
    brightness: modes.some((m) => DIM_MODES.includes(m)),
    colorTemp: modes.includes("color_temp"),
    color: modes.some((m) => COLOR_MODES.includes(m)),
    minK: a.min_color_temp_kelvin || 2e3,
    maxK: a.max_color_temp_kelvin || 6500
  };
}
function lightRgb(a) {
  if (Array.isArray(a.rgb_color)) return a.rgb_color;
  if (a.color_temp_kelvin) return kelvinToRgb(a.color_temp_kelvin);
  return WARM;
}
var css = ([r, g, b]) => `rgb(${r},${g},${b})`;
function lightGlow(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  const on = !!stateObj && stateObj.state === "on";
  const brightness = typeof a.brightness === "number" ? a.brightness : 255;
  return {
    on,
    color: css(lightRgb(a)),
    opacity: on ? Math.round((0.12 + 0.28 * brightness / 255) * 1e3) / 1e3 : 0
  };
}
function powerAction(states, entities) {
  return entities.some((id) => states[id] && states[id].state === "on") ? "turn_off" : "turn_on";
}
var lightModule = {
  glow: lightGlow,
  badge(stateObj, conf) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    const on = stateObj.state === "on";
    return {
      icon: conf.icon || stateObj.attributes.icon || "mdi:lightbulb",
      active: on,
      pulse: false,
      unavailable: stateObj.state === "unavailable",
      color: on ? lightGlow(stateObj).color : null
    };
  },
  tap(ctx) {
    if (!lightCaps(ctx.stateObj).brightness) {
      ctx.hass.callService("homeassistant", "toggle", { entity_id: ctx.conf.entity });
      return;
    }
    const el = document.createElement("floorplan-light-popup");
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  }
};
registerModule("light", lightModule);
var STYLE2 = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); }
  .head { display:flex; align-items:center; gap:12px; margin-right:36px; }
  .head h2 { flex:1; margin:0; font-size:1rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .head .sub { font-size:.8rem; opacity:.65; }
  .power { width:52px; height:30px; border-radius:15px; border:0; cursor:pointer; position:relative; flex:none;
           background: rgba(255,255,255,.15); transition: background .2s; }
  .power::after { content:''; position:absolute; top:3px; left:3px; width:24px; height:24px; border-radius:50%;
                  background:#fff; transition: transform .2s; }
  .power.on { background: var(--light-color, #ffc46b); }
  .power.on::after { transform: translateX(22px); }
  .row { margin-top:14px; }
  .label { display:flex; justify-content:space-between; font-size:.75rem; text-transform:uppercase; letter-spacing:.08em;
           opacity:.6; margin-bottom:6px; }
  input[type=range] { -webkit-appearance:none; appearance:none; width:100%; height:28px; border-radius:14px; margin:0;
                      background: var(--track); cursor:pointer; outline:none; }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:24px; height:24px; border-radius:50%;
                      background:#fff; border:2px solid rgba(0,0,0,.25); box-shadow:0 1px 4px rgba(0,0,0,.4); }
  input[type=range]::-moz-range-thumb { width:22px; height:22px; border-radius:50%; background:#fff; border:2px solid rgba(0,0,0,.25); }
  .bri { --track: linear-gradient(90deg, #2a2f36, var(--light-color, #ffc46b)); }
  .temp { --track: linear-gradient(90deg, rgb(255,160,60), rgb(255,240,225), rgb(200,220,255)); }
  .swatches { display:flex; flex-wrap:wrap; gap:8px; }
  .sw { width:30px; height:30px; border-radius:50%; border:2px solid rgba(255,255,255,.15); cursor:pointer; padding:0; }
  .sw:hover { transform: scale(1.1); }
  .custom { position:relative; overflow:hidden;
            background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); }
  .custom input { position:absolute; inset:0; opacity:0; cursor:pointer; width:100%; height:100%; border:0; padding:0; }
  .off-note { margin-top:12px; font-size:.82rem; opacity:.6; }
`;
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-light-popup")) {
  class FloorplanLightPopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._busy = /* @__PURE__ */ new Set();
    }
    set hass(hass) {
      this._hass = hass;
      if (!this.shadowRoot.firstChild) this._renderShell();
      this._update();
    }
    get _ids() {
      return this.entities && this.entities.length ? this.entities : [this.conf.entity];
    }
    // State shown in the popup: the first light that is on, else the first one.
    get _stateObj() {
      if (!this._hass) return void 0;
      const states = this._ids.map((id) => this._hass.states[id]).filter(Boolean);
      return states.find((s) => s.state === "on") || states[0];
    }
    _call(service, data = {}) {
      const ids = this._ids;
      return Promise.resolve(
        this._hass.callService("light", service, { entity_id: ids.length === 1 ? ids[0] : ids, ...data })
      ).catch((err) => console.warn("floorplan-card: light call failed", err));
    }
    _renderShell() {
      const st = this._stateObj;
      const all = this._ids.map((id) => lightCaps(this._hass.states[id]));
      const caps = {
        brightness: all.some((c) => c.brightness),
        colorTemp: all.some((c) => c.colorTemp),
        color: all.some((c) => c.color),
        minK: Math.min(...all.map((c) => c.minK)),
        maxK: Math.max(...all.map((c) => c.maxK))
      };
      const multi = this._ids.length > 1;
      const name = multi ? `Zaznaczone \u015Bwiat\u0142a (${this._ids.length})` : this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
      this.shadowRoot.innerHTML = `<style>${STYLE2}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub"></div></h2><button class="power" aria-label="W\u0142\u0105cz / wy\u0142\u0105cz"></button></div>
        ${caps.brightness ? `<div class="row"><div class="label"><span>Jasno\u015B\u0107</span><span class="bri-val"></span></div>
          <input class="bri" type="range" min="1" max="100" step="1" aria-label="Jasno\u015B\u0107"></div>` : ""}
        ${caps.colorTemp ? `<div class="row"><div class="label"><span>Barwa bieli</span><span class="temp-val"></span></div>
          <input class="temp" type="range" min="${caps.minK}" max="${caps.maxK}" step="50" aria-label="Barwa bieli"></div>` : ""}
        ${caps.color ? `<div class="row"><div class="label"><span>Kolor</span></div><div class="swatches">
          ${PRESETS.map((c) => `<button class="sw" data-rgb="${c.join(",")}" style="background:${css(c)}" title="${css(c)}"></button>`).join("")}
          <label class="sw custom" title="W\u0142asny kolor"><input type="color" aria-label="W\u0142asny kolor"></label></div></div>` : ""}`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      $(".power").addEventListener("click", () => this._call(powerAction(this._hass.states, this._ids)));
      const slider = (sel, toData) => {
        const el = $(sel);
        if (!el) return;
        el.addEventListener("pointerdown", () => this._busy.add(sel));
        el.addEventListener("input", () => this._preview(sel, Number(el.value)));
        el.addEventListener("change", () => {
          this._busy.delete(sel);
          this._call("turn_on", toData(Number(el.value)));
        });
      };
      slider(".bri", (v) => ({ brightness_pct: v }));
      slider(".temp", (v) => ({ color_temp_kelvin: v }));
      this.shadowRoot.querySelectorAll(".sw[data-rgb]").forEach((b) => b.addEventListener("click", () => this._call("turn_on", { rgb_color: b.dataset.rgb.split(",").map(Number) })));
      const picker = $(".custom input");
      if (picker) {
        picker.addEventListener("change", () => {
          const h = picker.value;
          const rgb2 = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
          this._call("turn_on", { rgb_color: rgb2 });
        });
      }
    }
    _preview(sel, v) {
      if (sel === ".bri") this.shadowRoot.querySelector(".bri-val").textContent = `${v}%`;
      if (sel === ".temp") this.shadowRoot.querySelector(".temp-val").textContent = `${v} K`;
    }
    _update() {
      const st = this._stateObj;
      if (!st) return;
      const a = st.attributes;
      const on = this._ids.some((id) => this._hass.states[id] && this._hass.states[id].state === "on");
      const glow = lightGlow(st);
      this.style.setProperty("--light-color", glow.color);
      const root = this.shadowRoot;
      root.querySelector(".power").classList.toggle("on", on);
      const pct = on && typeof a.brightness === "number" ? Math.max(1, Math.round(a.brightness / 255 * 100)) : 0;
      const onCount = this._ids.filter((id) => this._hass.states[id] && this._hass.states[id].state === "on").length;
      root.querySelector(".sub").textContent = this._ids.length > 1 ? `W\u0142\u0105czone: ${onCount} z ${this._ids.length}` : on ? pct ? `W\u0142\u0105czone \xB7 ${pct}%` : "W\u0142\u0105czone" : "Wy\u0142\u0105czone";
      const bri = root.querySelector(".bri");
      if (bri && !this._busy.has(".bri") && root.activeElement !== bri) {
        bri.value = String(pct || 1);
        this._preview(".bri", pct);
      }
      const temp = root.querySelector(".temp");
      if (temp && a.color_temp_kelvin && !this._busy.has(".temp") && root.activeElement !== temp) {
        temp.value = String(a.color_temp_kelvin);
        this._preview(".temp", a.color_temp_kelvin);
      }
    }
  }
  customElements.define("floorplan-light-popup", FloorplanLightPopup);
}

// www/floorplan/floorplan-card.js
init_vacuum();

// www/floorplan/modules/climate.js
init_registry();
init_plan_render();
init_popup_style();
var MODE_NAMES = { off: "Wy\u0142.", heat: "Grzanie", auto: "Auto", heat_cool: "Auto", cool: "Ch\u0142odzenie", dry: "Osuszanie", fan_only: "Wentylator" };
var PRESET_NAMES = { eco: "Eco", comfort: "Komfort", away: "Poza domem", home: "W domu", sleep: "Sen", boost: "Boost", none: "Brak" };
function climateInfo(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  return {
    current: typeof a.current_temperature === "number" ? a.current_temperature : null,
    target: typeof a.temperature === "number" ? a.temperature : null,
    heating: a.hvac_action === "heating",
    mode: stateObj ? stateObj.state : "unavailable",
    modes: a.hvac_modes || [],
    step: a.target_temp_step || 0.5,
    min: typeof a.min_temp === "number" ? a.min_temp : 5,
    max: typeof a.max_temp === "number" ? a.max_temp : 30,
    presets: a.preset_modes || [],
    preset: a.preset_mode || null
  };
}
function stepTarget(info, target, dir) {
  const next = Math.round((target + dir * info.step) / info.step) * info.step;
  return Math.round(Math.min(info.max, Math.max(info.min, next)) * 10) / 10;
}
var fmt = (t) => t === null ? "\u2013" : `${Math.round(t * 10) / 10}\xB0`;
var climateModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    const info = climateInfo(stateObj);
    return {
      icon: conf.icon || "mdi:radiator",
      active: info.heating,
      pulse: false,
      unavailable: stateObj.state === "unavailable",
      flat: true,
      color: info.heating ? "rgb(255,120,60)" : null
    };
  },
  tap(ctx) {
    const el = document.createElement("floorplan-climate-popup");
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  }
};
registerModule("climate", climateModule);
var STYLE4 = BASE_STYLE + `
  :host { --accent: rgb(255,120,60); }
  .temps { display:flex; align-items:center; justify-content:space-between; margin-top:14px; gap:10px; }
  .cur { font-size:.8rem; opacity:.7; }
  .cur b { display:block; font-size:1.4rem; font-weight:500; opacity:1; }
  .set { display:flex; align-items:center; gap:10px; }
  .set button { width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; color:inherit; font-size:1.3rem;
                background: rgba(255,255,255,.08); }
  .set button:hover { background: rgba(255,255,255,.14); }
  :host([data-off]) .temps { opacity:.45; }
  .target { font-size:2rem; font-weight:300; min-width:3.2ch; text-align:center; }
  .heating { color: var(--accent); }
  .action { font-size:.8rem; margin-top:2px; }
`;
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-climate-popup")) {
  class FloorplanClimatePopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._pending = null;
    }
    set hass(hass) {
      this._hass = hass;
      this._render();
    }
    _call(service, data = {}) {
      Promise.resolve(this._hass.callService("climate", service, { entity_id: this.conf.entity, ...data })).catch((err) => console.warn("floorplan-card: climate call failed", err));
    }
    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = climateInfo(st);
      const shown = this._pending !== null ? this._pending : info.target;
      const key = JSON.stringify([info, shown]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute("data-off", info.mode === "off");
      const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
      this.shadowRoot.innerHTML = `<style>${STYLE4}</style>
        <div class="head"><h2>${escapeHtml(name)}
          <div class="sub action ${info.heating ? "heating" : ""}">${info.heating ? "\u{1F525} Grzeje" : info.mode === "off" ? "Wy\u0142\u0105czony" : "Nie grzeje"}</div></h2>
          <button class="power ${info.mode !== "off" && info.mode !== "unavailable" ? "on" : ""}" aria-label="W\u0142\u0105cz / wy\u0142\u0105cz"></button></div>
        <div class="temps">
          <div class="cur">Teraz<b>${fmt(info.current)}</b></div>
          ${info.target === null ? "" : `<div class="set">
            <button class="minus" aria-label="Zmniejsz">\u2212</button>
            <span class="target">${fmt(shown)}</span>
            <button class="plus" aria-label="Zwi\u0119ksz">+</button></div>`}
        </div>
        ${info.modes.length ? `<div class="label">Tryb</div><div class="chips">${info.modes.map((m) => `<button data-mode="${escapeHtml(m)}" class="${m === info.mode ? "on" : ""}">${escapeHtml(MODE_NAMES[m] || m)}</button>`).join("")}</div>` : ""}
        ${info.presets.length ? `<div class="label">Preset</div><div class="chips">${info.presets.map((p) => `<button data-preset="${escapeHtml(p)}" class="${p === info.preset ? "on" : ""}">${escapeHtml(PRESET_NAMES[p] || p)}</button>`).join("")}</div>` : ""}`;
      const root = this.shadowRoot;
      const bump = (dir) => {
        const base = this._pending !== null ? this._pending : info.target;
        this._pending = stepTarget(info, base, dir);
        this._render();
        clearTimeout(this._timer);
        this._timer = setTimeout(() => {
          const t = this._pending;
          this._pending = null;
          this._call("set_temperature", { temperature: t });
        }, 700);
      };
      const minus = root.querySelector(".minus");
      if (minus) {
        minus.addEventListener("click", () => bump(-1));
        root.querySelector(".plus").addEventListener("click", () => bump(1));
      }
      root.querySelector(".power").addEventListener("click", () => this._call(info.mode === "off" ? "turn_on" : "turn_off"));
      root.querySelectorAll("button[data-mode]").forEach((b) => b.addEventListener("click", () => this._call("set_hvac_mode", { hvac_mode: b.dataset.mode })));
      root.querySelectorAll("button[data-preset]").forEach((b) => b.addEventListener("click", () => this._call("set_preset_mode", { preset_mode: b.dataset.preset })));
    }
  }
  customElements.define("floorplan-climate-popup", FloorplanClimatePopup);
}

// www/floorplan/modules/air.js
init_registry();
init_plan_render();
init_popup_style();

// www/floorplan/modules/device.js
init_plan_render();
var SENSOR_ICONS = {
  pm25: "mdi:blur",
  pm10: "mdi:blur-linear",
  aqi: "mdi:air-filter",
  humidity: "mdi:water-percent",
  temperature: "mdi:thermometer",
  carbon_dioxide: "mdi:molecule-co2",
  volatile_organic_compounds: "mdi:chemical-weapon"
};
function deviceName(hass, entityId) {
  const reg = hass && hass.entities && hass.entities[entityId];
  const dev = reg && reg.device_id && hass.devices && hass.devices[reg.device_id];
  return dev ? dev.name_by_user || dev.name || "" : "";
}
function shortName(hass, entityId, devName) {
  const st = hass.states[entityId];
  const full = st && st.attributes.friendly_name || entityId;
  if (devName && full.toLowerCase().startsWith(devName.toLowerCase() + " ")) {
    const rest = full.slice(devName.length + 1);
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return full;
}
function deviceSiblings(hass, entityId, extra = []) {
  const out = { sensors: [], switches: [], selects: [] };
  if (!hass) return out;
  const reg = hass.entities || {};
  const mine = reg[entityId];
  const ids = new Set(extra || []);
  if (mine && mine.device_id) {
    for (const [id, e] of Object.entries(reg)) {
      if (id !== entityId && e.device_id === mine.device_id && !e.hidden) ids.add(id);
    }
  }
  const devName = deviceName(hass, entityId);
  const diag = (id) => reg[id] && reg[id].entity_category === "diagnostic" ? 1 : 0;
  for (const id of [...ids].sort((a, b) => diag(a) - diag(b) || a.localeCompare(b))) {
    const st = hass.states[id];
    if (!st || st.state === "unavailable") continue;
    const domain = id.split(".")[0];
    const name = shortName(hass, id, devName);
    if (domain === "sensor" || domain === "binary_sensor") {
      const dc = st.attributes.device_class;
      out.sensors.push({
        id,
        name,
        value: st.state,
        unit: st.attributes.unit_of_measurement || "",
        deviceClass: dc || null,
        icon: st.attributes.icon || SENSOR_ICONS[dc] || "mdi:information-outline"
      });
    } else if (domain === "switch") {
      out.switches.push({ id, name, on: st.state === "on" });
    } else if (domain === "select") {
      out.selects.push({ id, name, value: st.state, options: st.attributes.options || [] });
    }
  }
  return out;
}
var OPTION_NAMES = { bright: "Jasno", dim: "Przygaszone", off: "Wy\u0142.", on: "W\u0142.", low: "Niski", medium: "\u015Aredni", high: "Wysoki", auto: "Auto" };
var optionName = (o) => OPTION_NAMES[String(o).toLowerCase()] || o;
var findSensor = (sib, deviceClass) => sib.sensors.find((x) => x.deviceClass === deviceClass) || null;
var fmtValue = (s) => {
  const n3 = Number(s.value);
  const v = Number.isFinite(n3) && s.value !== "" ? String(Math.round(n3 * 10) / 10) : s.value;
  return `${escapeHtml(v)}${s.unit ? `<small>${s.unit === "%" ? "" : " "}${escapeHtml(s.unit)}</small>` : ""}`;
};
var SIBLING_STYLE = `
  .tiles { display:grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap:8px; }
  .tile { background: rgba(255,255,255,.05); border-radius:12px; padding:8px 10px; min-width:0; }
  .tile .v { font-size:1.05rem; font-weight:500; white-space:nowrap; }
  .tile .v small { font-size:.72rem; opacity:.7; font-weight:400; }
  .tile .n { font-size:.72rem; opacity:.6; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:flex; gap:4px; align-items:center; }
  .tile .n ha-icon { --mdc-icon-size:14px; }
  .opts { display:flex; flex-direction:column; gap:6px; }
  .opt { display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:.85rem; }
  .opt .power { transform: scale(.8); transform-origin: right center; }
  .sel { margin-top:4px; }
  .sel .nm { font-size:.8rem; opacity:.75; margin-bottom:4px; }
`;
function siblingsHtml(sib, { skipSensors = [] } = {}) {
  const sensors = sib.sensors.filter((s) => !skipSensors.includes(s.id)).slice(0, 6);
  const parts = [];
  if (sensors.length) {
    parts.push(`<div class="label">Odczyty</div><div class="tiles">${sensors.map((s) => `<div class="tile" data-sensor="${escapeHtml(s.id)}"><div class="v">${fmtValue(s)}</div>
        <div class="n"><ha-icon icon="${escapeHtml(s.icon)}"></ha-icon>${escapeHtml(s.name)}</div></div>`).join("")}</div>`);
  }
  if (sib.switches.length || sib.selects.length) {
    parts.push(`<div class="label">Ustawienia</div><div class="opts">${sib.switches.map((s) => `<div class="opt"><span>${escapeHtml(s.name)}</span>
        <button class="power ${s.on ? "on" : ""}" data-switch="${escapeHtml(s.id)}" aria-label="${escapeHtml(s.name)}"></button></div>`).join("")}${sib.selects.map((s) => `<div class="sel"><div class="nm">${escapeHtml(s.name)}</div><div class="chips">${s.options.map((o) => `<button data-select="${escapeHtml(s.id)}" data-option="${escapeHtml(o)}" class="${o === s.value ? "on" : ""}">${escapeHtml(optionName(o))}</button>`).join("")}</div></div>`).join("")}</div>`);
  }
  return parts.join("");
}
function bindSiblings(root, call) {
  root.querySelectorAll("button[data-switch]").forEach((b) => b.addEventListener("click", () => call("switch", b.classList.contains("on") ? "turn_off" : "turn_on", { entity_id: b.dataset.switch })));
  root.querySelectorAll("button[data-select]").forEach((b) => b.addEventListener("click", () => call("select", "select_option", { entity_id: b.dataset.select, option: b.dataset.option })));
}

// www/floorplan/modules/air.js
var FAN_SPEED = 1;
var FAN_OSCILLATE = 2;
var MODE_NAMES2 = {
  auto: "Auto",
  sleep: "Sen",
  silent: "Cichy",
  night: "Noc",
  manual: "R\u0119czny",
  favorite: "Ulubiony",
  turbo: "Turbo",
  low: "Niski",
  medium: "\u015Aredni",
  mid: "\u015Aredni",
  high: "Wysoki",
  strong: "Mocny",
  smart: "Smart",
  normal: "Normalny",
  baby: "Dziecko",
  comfort: "Komfort",
  eco: "Eco",
  boost: "Boost",
  away: "Poza domem",
  home: "W domu"
};
var modeName = (m) => MODE_NAMES2[String(m).toLowerCase()] || String(m).charAt(0).toUpperCase() + String(m).slice(1);
var isPurifier = (stateObj, conf) => /oczyszcz|purif|klarta|air ?pur|filtr/i.test(`${conf.name || ""} ${conf.entity} ${stateObj && stateObj.attributes.friendly_name || ""}`);
function fanInfo(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  const f = a.supported_features || 0;
  return {
    on: !!stateObj && stateObj.state === "on",
    percentage: typeof a.percentage === "number" ? a.percentage : null,
    step: a.percentage_step || 1,
    speed: !!(f & FAN_SPEED),
    oscillating: !!a.oscillating,
    canOscillate: !!(f & FAN_OSCILLATE),
    presets: a.preset_modes || [],
    preset: a.preset_mode || null
  };
}
function humidifierInfo(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  return {
    on: !!stateObj && stateObj.state === "on",
    current: typeof a.current_humidity === "number" ? a.current_humidity : null,
    target: typeof a.humidity === "number" ? a.humidity : null,
    min: typeof a.min_humidity === "number" ? a.min_humidity : 30,
    max: typeof a.max_humidity === "number" ? a.max_humidity : 80,
    modes: a.available_modes || [],
    mode: a.mode || null,
    action: a.action || null
  };
}
function currentHumidity(hass, conf) {
  const info = humidifierInfo(hass && hass.states[conf.entity]);
  if (info.current !== null) return { value: info.current, sensor: null };
  const s = findSensor(deviceSiblings(hass, conf.entity, conf.related), "humidity");
  return s && Number.isFinite(Number(s.value)) ? { value: Number(s.value), sensor: s.id } : { value: null, sensor: null };
}
var fanModule = {
  badge(stateObj, conf, hass) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    const purifier = isPurifier(stateObj, conf);
    const info = fanInfo(stateObj);
    const pm = purifier && hass ? findSensor(deviceSiblings(hass, conf.entity, conf.related), "pm25") : null;
    return {
      icon: conf.icon || (purifier ? "mdi:air-purifier" : "mdi:fan"),
      active: info.on,
      pulse: false,
      unavailable: stateObj.state === "unavailable",
      anim: info.on && !purifier ? "spin" : null,
      label: pm && pm.value !== "" ? `${Math.round(Number(pm.value))} \xB5g` : null
    };
  },
  tap(ctx) {
    const el = document.createElement("floorplan-fan-popup");
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  }
};
var humidifierModule = {
  badge(stateObj, conf, hass) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    const cur = hass ? currentHumidity(hass, conf).value : humidifierInfo(stateObj).current;
    return {
      icon: conf.icon || "mdi:air-humidifier",
      active: stateObj.state === "on",
      pulse: false,
      unavailable: stateObj.state === "unavailable",
      label: cur === null ? null : `${Math.round(cur)}%`
    };
  },
  tap(ctx) {
    const el = document.createElement("floorplan-humidifier-popup");
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  }
};
registerModule("fan", fanModule);
registerModule("humidifier", humidifierModule);
var STYLE5 = BASE_STYLE + SIBLING_STYLE + `
  .speed { display:flex; align-items:center; gap:10px; }
  .speed input { flex:1; accent-color: var(--primary-color, #4fa3ff); margin:0; }
  .speed .pct { width:38px; text-align:right; font-size:.8rem; opacity:.7; }
  .temps { display:flex; align-items:center; justify-content:space-between; margin-top:14px; gap:10px; }
  .cur { font-size:.8rem; opacity:.7; }
  .cur b { display:block; font-size:1.4rem; font-weight:500; opacity:1; }
  .set { display:flex; align-items:center; gap:10px; }
  .set button { width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; color:inherit; font-size:1.3rem;
                background: rgba(255,255,255,.08); }
  .target { font-size:2rem; font-weight:300; min-width:3.4ch; text-align:center; }
  :host([data-off]) .temps, :host([data-off]) .speed { opacity:.45; }
`;
var AirPopup = typeof HTMLElement === "undefined" ? null : class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  set hass(hass) {
    this._hass = hass;
    this._render();
  }
  _call(domain, service, data = {}) {
    Promise.resolve(this._hass.callService(domain, service, data)).catch((err) => console.warn(`floorplan-card: ${domain}.${service} failed`, err));
  }
  _head(name, sub, on) {
    return `<div class="head"><h2>${escapeHtml(name)}<div class="sub">${escapeHtml(sub)}</div></h2>
      <button class="power main ${on ? "on" : ""}" aria-label="W\u0142\u0105cz / wy\u0142\u0105cz"></button></div>`;
  }
  _bindCommon(domain, on) {
    const root = this.shadowRoot;
    root.querySelector(".power.main").addEventListener("click", () => this._call(domain, on ? "turn_off" : "turn_on", { entity_id: this.conf.entity }));
    bindSiblings(root, (d, s, data) => this._call(d, s, data));
  }
};
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-fan-popup")) {
  customElements.define("floorplan-fan-popup", class extends AirPopup {
    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = fanInfo(st);
      const sib = deviceSiblings(this._hass, this.conf.entity, this.conf.related);
      const key = JSON.stringify([info, sib, st && st.state]);
      if (key === this._key || this._dragging) return;
      this._key = key;
      this.toggleAttribute("data-off", !info.on);
      const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
      const sub = !st ? "Niedost\u0119pny" : !info.on ? "Wy\u0142\u0105czony" : [info.preset && modeName(info.preset), info.percentage !== null && info.speed ? `${info.percentage}%` : null].filter(Boolean).join(" \xB7 ") || "W\u0142\u0105czony";
      this.shadowRoot.innerHTML = `<style>${STYLE5}</style>
        ${this._head(name, sub, info.on)}
        ${info.presets.length ? `<div class="label">Tryb</div><div class="chips">${info.presets.map((p) => `<button data-preset="${escapeHtml(p)}" class="${info.on && p === info.preset ? "on" : ""}">${escapeHtml(modeName(p))}</button>`).join("")}</div>` : ""}
        ${info.speed ? `<div class="label">Pr\u0119dko\u015B\u0107</div><div class="speed">
          <input type="range" class="pct-in" min="0" max="100" step="${info.step}" value="${info.percentage || 0}" aria-label="Pr\u0119dko\u015B\u0107">
          <span class="pct">${info.percentage || 0}%</span></div>` : ""}
        ${info.canOscillate ? `<div class="label">Ruch</div><div class="opts"><div class="opt"><span>Oscylacja</span>
          <button class="power osc ${info.oscillating ? "on" : ""}" aria-label="Oscylacja"></button></div></div>` : ""}
        ${siblingsHtml(sib)}`;
      this._bindCommon("fan", info.on);
      const root = this.shadowRoot;
      root.querySelectorAll("button[data-preset]").forEach((b) => b.addEventListener("click", () => this._call("fan", "set_preset_mode", { entity_id: this.conf.entity, preset_mode: b.dataset.preset })));
      const range = root.querySelector(".pct-in");
      if (range) {
        range.addEventListener("pointerdown", () => this._dragging = true);
        range.addEventListener("input", () => root.querySelector(".pct").textContent = `${range.value}%`);
        range.addEventListener("change", () => {
          this._dragging = false;
          this._call("fan", "set_percentage", { entity_id: this.conf.entity, percentage: Number(range.value) });
        });
      }
      const osc = root.querySelector(".osc");
      if (osc) osc.addEventListener("click", () => this._call("fan", "oscillate", { entity_id: this.conf.entity, oscillating: !info.oscillating }));
    }
  });
}
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-humidifier-popup")) {
  customElements.define("floorplan-humidifier-popup", class extends AirPopup {
    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = humidifierInfo(st);
      const cur = currentHumidity(this._hass, this.conf);
      const sib = deviceSiblings(this._hass, this.conf.entity, this.conf.related);
      const shown = this._pending != null ? this._pending : info.target;
      const key = JSON.stringify([info, cur, sib, shown, st && st.state]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute("data-off", !info.on);
      const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
      const act = { humidifying: "Nawil\u017Ca", drying: "Osusza", idle: "Czeka", off: "Wy\u0142\u0105czony" };
      const sub = !st ? "Niedost\u0119pny" : !info.on ? "Wy\u0142\u0105czony" : [info.mode && modeName(info.mode), info.action && act[info.action]].filter(Boolean).join(" \xB7 ") || "W\u0142\u0105czony";
      this.shadowRoot.innerHTML = `<style>${STYLE5}</style>
        ${this._head(name, sub, info.on)}
        <div class="temps">
          <div class="cur">Wilgotno\u015B\u0107<b>${cur.value === null ? "\u2013" : `${Math.round(cur.value)}%`}</b></div>
          ${shown === null ? "" : `<div class="set">
            <button class="minus" aria-label="Mniej">\u2212</button><span class="target">${shown}%</span>
            <button class="plus" aria-label="Wi\u0119cej">+</button></div>`}
        </div>
        ${info.modes.length ? `<div class="label">Tryb</div><div class="chips">${info.modes.map((m) => `<button data-mode="${escapeHtml(m)}" class="${info.on && m === info.mode ? "on" : ""}">${escapeHtml(modeName(m))}</button>`).join("")}</div>` : ""}
        ${siblingsHtml(sib, { skipSensors: cur.sensor ? [cur.sensor] : [] })}`;
      this._bindCommon("humidifier", info.on);
      const root = this.shadowRoot;
      const bump = (dir) => {
        const base = this._pending != null ? this._pending : info.target;
        this._pending = Math.max(info.min, Math.min(info.max, base + dir * 5));
        this._render();
        clearTimeout(this._timer);
        this._timer = setTimeout(() => {
          const h = this._pending;
          this._pending = null;
          this._call("humidifier", "set_humidity", { entity_id: this.conf.entity, humidity: h });
        }, 700);
      };
      const minus = root.querySelector(".minus");
      if (minus) {
        minus.addEventListener("click", () => bump(-1));
        root.querySelector(".plus").addEventListener("click", () => bump(1));
      }
      root.querySelectorAll("button[data-mode]").forEach((b) => b.addEventListener("click", () => this._call("humidifier", "set_mode", { entity_id: this.conf.entity, mode: b.dataset.mode })));
    }
  });
}

// www/floorplan/floorplan-card.js
var HOLD_MS = 500;
var FURNITURE_COLORS = {
  bed: "#c9b9a6",
  sofa: "#7f91a8",
  armchair: "#7f91a8",
  chair: "#7d7368",
  desk: "#b59a7a",
  table: "#b59a7a",
  storage: "#d6d0c6",
  bath: "#e8eef2",
  shower: "#dfe8ee",
  toilet: "#eef2f5",
  sink: "#e8eef2",
  appliance: "#c9cfd4",
  hob: "#2b2f33",
  tv: "#23272c",
  plant: "#6f9a63",
  radiator: "#e3e6e8",
  rug: "#7d6a5a",
  lamp: "#f2d48a",
  other: "#a9a39a"
};
var CARD_STYLE = `
  :host { display:block; }
  ha-card { overflow:hidden; background: var(--ha-card-background, #1b2027); border-radius: var(--ha-card-border-radius, 12px); }
  .stage { position:relative; width:100%; }
  svg.plan { display:block; width:100%; height:auto; background:#1b2027; }
  .room { fill:#232a33; stroke:#2c343f; stroke-width:2; transition: fill .4s ease; }
  .stage.picking-rooms path.room { cursor:pointer; }
  .stage.picking-rooms svg g:not(.rooms) { pointer-events:none; }
  .stage.picking-rooms path.room:hover { fill:#2a3440; }
  path.room.vac-sel, .stage.picking-rooms path.room.vac-sel { fill: rgba(79,163,255,.30); stroke: #4fa3ff; stroke-width:4; }
  .furn .f-base { fill:rgba(255,255,255,.045); stroke:rgba(255,255,255,.2); stroke-width:1.5; }
  .furn .f-line { fill:none; stroke:rgba(255,255,255,.17); stroke-width:1.5; }
  .furn .f-solid { fill:rgba(255,255,255,.28); stroke:none; }
  .furn .f-rug { fill:rgba(255,255,255,.03); stroke:rgba(255,255,255,.1); stroke-width:1.5; stroke-dasharray:4 3; }
  .furn.high .f-base, .furn.high .f-line { fill:none; stroke-dasharray:5 4; opacity:.7; }
  .wall { fill:none; stroke:#c9d1d9; stroke-linecap:square; }
  .window { stroke:#7fb2e5; stroke-width:6; stroke-linecap:butt; }
  .door { stroke:#1b2027; stroke-width:9; }
  .room-label { fill:rgba(255,255,255,.55); font: 500 26px system-ui, sans-serif; text-anchor:middle;
                dominant-baseline:middle; pointer-events:none; letter-spacing:.5px; }
  .badge { position:absolute; transform:translate(-50%,-50%); width:38px; height:38px; border-radius:50%;
           border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0; padding:0;
           display:flex; align-items:center; justify-content:center; cursor:pointer;
           box-shadow:0 2px 8px rgba(0,0,0,.45); backdrop-filter: blur(4px); -webkit-tap-highlight-color: transparent;
           transition: background .2s ease, color .2s ease, transform .15s ease; touch-action: manipulation; }
  .badge:hover { transform:translate(-50%,-50%) scale(1.08); }
  .badge ha-icon { --mdc-icon-size:20px; pointer-events:none; }
  .badge.active { background: var(--primary-color, #4fa3ff); color:#fff; border-color: transparent; }
  .badge.active.colored { background: var(--on-color); color:#1b2027; box-shadow: 0 0 14px var(--on-color), 0 2px 8px rgba(0,0,0,.45); }
  .badge.active.colored.flat { box-shadow: 0 2px 8px rgba(0,0,0,.45); }
  .glow { transition: opacity .6s ease; pointer-events:none; mix-blend-mode: screen; transform-box: fill-box; transform-origin: center; }
  .glow.pulse { animation: fp-breathe 2.6s ease-in-out infinite; }
  @keyframes fp-breathe { 0%,100% { transform: scale(.85); } 50% { transform: scale(1.05); } }
  .badge .lbl { position:absolute; top:100%; left:50%; transform:translateX(-50%); margin-top:3px; padding:1px 6px;
                border-radius:8px; background:rgba(20,24,30,.88); color:#e6e9ee; font:600 11px/1.4 system-ui, sans-serif;
                white-space:nowrap; pointer-events:none; }
  .badge.lbl-above .lbl { top:auto; bottom:100%; margin:0 0 3px; }
  .badge.lbl-right .lbl { top:50%; left:100%; transform:translateY(-50%); margin:0 0 0 4px; }
  .badge.lbl-left .lbl { top:50%; left:auto; right:100%; transform:translateY(-50%); margin:0 4px 0 0; }
  .rlabel { display:none; }
  .stage.is3d svg .labels { display:none; }
  .stage.is3d .rlabel { display:block; position:absolute; transform-origin:0 0; pointer-events:auto; cursor:pointer;
                        transform: translateZ(var(--lab-lift,2px)) rotateZ(calc(-1 * var(--rot,0deg))) rotateX(calc(-1 * var(--tilt,50deg))) scale(var(--bs,1)) translate(-50%,-100%);
                        padding:2px 8px; border-radius:9px; background:rgba(20,24,30,.72); color:rgba(255,255,255,.82);
                        font:600 12px/1.4 system-ui, sans-serif; letter-spacing:.3px; white-space:nowrap; }
  /* In 3D the label sits on top of the icon: below it, it would sink into furniture. */
  .stage.is3d .badge .lbl, .stage.is3d .badge.lbl-above .lbl, .stage.is3d .badge.lbl-right .lbl, .stage.is3d .badge.lbl-left .lbl {
                top:auto; bottom:100%; left:50%; right:auto; transform:translateX(-50%) translateZ(1px); margin:0 0 3px; }
  /* Its own 3D plane: as overflow of the icon, Chromium's depth sort could drop it behind the walls. */
  .stage.is3d .scene > .badge { transform-style:preserve-3d; }
  .rlabel .t { margin-left:6px; color:#ffcf9a; font-weight:700; }
  .rlabel .t:empty { display:none; }
  .room-temp { fill:#ffcf9a; font-weight:700; text-anchor:middle; dominant-baseline:middle; pointer-events:none; }
  /* 3D: the whole flat shows rooms (name, temperature); a tapped room zooms in and shows its devices. */
  .stage.is3d:not(.focused) .scene > .badge, .stage.istwin:not(.focused) .scene > .badge,
  .stage.focused .scene > .badge.out, .stage.is3d:not(.focused) .gplate, .stage.istwin:not(.focused) .gplate { display:none; }
  .stage.focused .rlabel, .stage.focused.istwin .rlabel { display:none; }
  .stage.is3d .room { cursor:pointer; }
  .view-ctl .v-back { display:none; }
  .stage.focused .view-ctl .v-back { display:inline-block; }
  .stage.istwin .rlabel { display:block; position:absolute; transform:translate(-50%,-100%); pointer-events:auto; cursor:pointer;
                          padding:2px 8px; border-radius:9px; background:rgba(20,24,30,.78); color:rgba(255,255,255,.88);
                          font:600 12px/1.4 system-ui, sans-serif; letter-spacing:.3px; white-space:nowrap; }
  .stage.istwin .rlabel.behind { display:none; }
  .badge.anim-spin ha-icon { animation: fp-spin 1.4s linear infinite; }
  .badge.anim-clean ha-icon { animation: fp-wiggle 1.1s ease-in-out infinite; }
  .badge.anim-clean::before { content:''; position:absolute; inset:-6px; border-radius:50%;
                border:2px dashed var(--primary-color, #4fa3ff); animation: fp-spin 4s linear infinite; }
  @keyframes fp-spin { to { transform: rotate(360deg); } }
  @keyframes fp-wiggle { 0%,100% { transform: rotate(-10deg); } 50% { transform: rotate(10deg); } }
  .badge.selected { outline:3px solid #ffd166; outline-offset:2px; }
  .gplate { position:absolute; transform:translate(-50%,-50%); pointer-events:none; z-index:1; }
  .stage.is3d .gplate { transform-origin:0 0;
        transform: translateZ(var(--lift,30px)) rotateZ(calc(-1 * var(--rot,0deg))) rotateX(calc(-1 * var(--tilt,50deg))) translate(-50%, calc(-50% - 19px)); }
  .gplate svg.goo { position:absolute; left:0; top:0; overflow:visible; }
  svg.goo g { fill: #3a4657; transition: fill .3s ease; }
  svg.goo g.active { fill: var(--primary-color, #4fa3ff); }
  .gplate > .badge, .stage.is3d .gplate > .badge, .gplate > .badge:hover, .stage.is3d .gplate > .badge:hover {
        margin:0; pointer-events:auto; transform-origin:50% 50%; transform: translate(-50%,-50%) scale(var(--gs,1));
        transition: background .2s ease, color .2s ease; }
  .gplate > .badge.in-group.hidden { pointer-events:none; }
  .badge.cluster { width:42px; height:42px; left:50%; top:50%; }
  .badge.cluster ha-icon { transition: transform .3s ease; }
  .badge.cluster .cnt { position:absolute; top:-5px; right:-5px; min-width:18px; height:18px; padding:0 4px; box-sizing:border-box;
                border-radius:9px; background:#e6e9ee; color:#1b2027; font:700 11px/18px system-ui, sans-serif; text-align:center;
                transition: transform .25s ease, opacity .25s ease; }
  .badge.cluster.open { background:rgba(32,39,48,.95); color:#e6e9ee; }
  .badge.cluster.open .cnt { transform:scale(0); opacity:0; }
  .badge.cluster.open ha-icon { transform: rotate(90deg); }
  .sel-toggle { position:absolute; top:8px; right:8px; width:36px; height:36px; border-radius:10px; cursor:pointer;
                border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0;
                display:flex; align-items:center; justify-content:center; --mdc-icon-size:20px; }
  .stage.selecting .sel-toggle { background: #ffd166; color:#1b2027; }
  .selbar { position:absolute; left:8px; right:8px; bottom:8px; display:none; align-items:center; gap:6px; flex-wrap:wrap;
            padding:8px 10px; border-radius:14px; background:rgba(24,29,36,.95); box-shadow:0 6px 20px rgba(0,0,0,.5);
            color:#e6e9ee; font-size:.85rem; }
  .stage.selecting .selbar { display:flex; }
  .selbar .cnt { flex:1; min-width:100px; }
  .selbar button { font:inherit; font-size:.8rem; color:inherit; border:0; border-radius:10px; padding:6px 10px; cursor:pointer;
                   background:rgba(255,255,255,.1); }
  .selbar button.primary { background: var(--primary-color, #4fa3ff); color:#fff; }
  .badge.unavailable { opacity:.45; filter:grayscale(1); }
  .badge.muted { opacity:.6; box-shadow: inset 0 0 0 2px rgba(255,107,107,.7); }
  .badge.pulse::after { content:''; position:absolute; inset:-1px; border-radius:50%;
                        border:2px solid var(--primary-color, #4fa3ff); animation: fp-pulse 1.8s ease-out infinite; }
  @keyframes fp-pulse { from { transform:scale(1); opacity:.9; } to { transform:scale(1.9); opacity:0; } }
  .scene { position:relative; width:100%; }
  .walls3d { display:none; }
  .view-ctl { position:absolute; top:8px; left:8px; display:flex; gap:6px; z-index:2; }
  .view-ctl .v3d { display:none; gap:4px; padding:3px; border-radius:12px; background:rgba(24,29,36,.85); }
  .stage.is3d .view-ctl .v3d, .stage.istwin .view-ctl .v3d { display:flex; }
  .view-ctl .v-twin.on { background: var(--primary-color, #4fa3ff); color:#fff; border-color:transparent; }
  /* Digital twin: the three.js canvas under the badges, which follow the projected points. */
  .twin-host { display:none; }
  .stage.istwin { aspect-ratio: var(--ar); overflow:hidden; touch-action:none;
                  background: radial-gradient(ellipse at 50% 40%, #26303b, #14181d 75%); }
  @media (max-width: 600px) { .stage.istwin { aspect-ratio: 0.95; } }
  .stage.istwin .twin-host { display:block; position:absolute; inset:0; }
  .twin-host canvas { display:block; width:100%; height:100%; cursor:grab; }
  .twin-host canvas:active { cursor:grabbing; }
  .stage.istwin .scene { position:absolute; inset:0; pointer-events:none; }
  .stage.istwin .scene > svg, .stage.istwin .walls3d { display:none; }
  .stage.istwin .scene > .badge { pointer-events:auto; }
  .stage.istwin .badge.behind { display:none; }
  .twin-status { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); padding:5px 12px; border-radius:12px;
                 background:rgba(20,24,30,.88); color:#cfd6de; font:500 12px system-ui, sans-serif; pointer-events:none; }
  .twin-status:empty { display:none; }
  .view-ctl button { font:600 12px system-ui, sans-serif; color:#cfd6de; border:1px solid rgba(255,255,255,.14);
                     background:rgba(32,39,48,.88); border-radius:10px; padding:6px 9px; cursor:pointer; }
  .view-ctl .v3d button { border:0; background:none; padding:5px 8px; border-radius:9px; }
  .view-ctl .v3d button.on { background: var(--primary-color, #4fa3ff); color:#fff; }
  .view-ctl .v-mode { min-width:40px; }
  .stage.is3d { aspect-ratio: var(--ar); overflow:hidden; perspective:1800px; perspective-origin:50% 50%; touch-action:none;
                background: radial-gradient(ellipse at 50% 40%, #232b35, #15191f 75%); cursor:grab; }
  .stage.is3d.dragging { cursor:grabbing; }
  @media (max-width: 600px) { .stage.is3d { aspect-ratio: 0.95; } }
  .stage.is3d .scene { position:absolute; left:0; top:var(--top,0); transform-style:preserve-3d; transform-origin:50% 50%;
                       transform: translate(var(--tx,0), var(--ty,0)) scale(var(--s,1)) rotateX(var(--tilt,50deg)) rotateZ(var(--rot,0deg)); }
  .stage.is3d svg.plan { background:transparent; overflow:visible; }
  .stage.is3d .walls3d { display:block; position:absolute; inset:0; transform-style:preserve-3d; pointer-events:none; }
  .face { position:absolute; transform-origin:0 0; }
  .face.side { --fc:#aeb8c3; background: var(--fc); }
  .face.top { background:#eef2f6; }
  .face.furn { background: var(--fc); }
  .face.furn.top { background: color-mix(in srgb, var(--fc), #fff 12%); }
  /* Side shading from the camera angle, all in CSS (same formula as faceShade in plan3d.js):
     no per-frame JS and no filter layers while orbiting. */
  .css-shade .face.side { background: color-mix(in srgb, var(--fc),
        #000 calc((0.45 - 0.4 * max(0, cos(var(--n, 0rad) + var(--rot, 0deg) + 135deg))) * 100%)); }
  .face.glass { background: rgba(127,178,229,.32); border-top:1px solid rgba(190,220,255,.5); }
  /* backdrop-filter would flatten the whole 3D scene in Chromium */
  .stage.is3d .badge { margin:-38px 0 0 -19px; transform-origin:50% 100%; backdrop-filter:none; -webkit-backdrop-filter:none;
                       transition: background .2s ease, color .2s ease;
                       transform: translateZ(var(--lift,30px)) rotateZ(calc(-1 * var(--rot,0deg))) rotateX(calc(-1 * var(--tilt,50deg))) scale(var(--bs,1)); }
  .stage.is3d .badge:hover { transform: translateZ(var(--lift,30px)) rotateZ(calc(-1 * var(--rot,0deg))) rotateX(calc(-1 * var(--tilt,50deg))) scale(calc(1.08 * var(--bs,1))); }
  .empty { padding:24px 16px; text-align:center; color: var(--secondary-text-color, #9aa4b1); }
  .mini { display:flex; flex-direction:column; gap:6px; padding:8px; }
  .mini:empty { display:none; }
  .mini .row { display:flex; align-items:center; gap:10px; padding:6px 8px 6px 6px; border-radius:14px;
               background: rgba(255,255,255,.05); }
  .mini .info { flex:1; min-width:0; display:flex; align-items:center; gap:10px; background:none; border:0;
                color: var(--primary-text-color, #e6e9ee); font:inherit; text-align:left; cursor:pointer; padding:0; }
  .mini .art { width:40px; height:40px; border-radius:8px; flex:none; background:#2b333e center/cover no-repeat;
               display:flex; align-items:center; justify-content:center; color:#7d8794; --mdc-icon-size:20px; }
  .mini .row.playing .art { box-shadow: 0 0 0 2px var(--primary-color, #4fa3ff); }
  .mini .txt { min-width:0; }
  .mini .t { font-size:.9rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .mini .s { font-size:.75rem; opacity:.65; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .mini button.pp, .mini button.nx { width:36px; height:36px; border-radius:50%; border:0; cursor:pointer; flex:none;
               display:flex; align-items:center; justify-content:center; color: var(--primary-text-color, #e6e9ee);
               background: rgba(255,255,255,.08); }
  .mini button.pp { background: var(--primary-color, #4fa3ff); color:#fff; }
  .error { padding:16px; color: var(--error-color, #ff6b6b); }
  .debug { position:absolute; left:8px; bottom:8px; padding:4px 10px; border-radius:8px; font:12px monospace;
           background:rgba(0,0,0,.7); color:#ffd166; pointer-events:none; }
`;
var POPUP_STYLE = `
  .fp-pop { position:fixed; z-index:9999; left:0; top:0; animation: fp-pop .14s ease-out; }
  .fp-dialog { position:relative; box-sizing:border-box; width:min(340px, calc(100vw - 16px));
               max-height:min(70vh, 480px); overflow:auto; padding:14px; border-radius:18px;
               background: var(--card-background-color, #1f252d); border:1px solid rgba(255,255,255,.08);
               box-shadow: 0 12px 40px rgba(0,0,0,.55); overscroll-behavior: contain; }
  .fp-arrow { position:absolute; width:14px; height:14px; background: var(--card-background-color, #1f252d);
              border:1px solid rgba(255,255,255,.08); transform: rotate(45deg); }
  .fp-pop.top .fp-arrow { bottom:-7px; left: calc(var(--arrow) - 7px); border-top:0; border-left:0; }
  .fp-pop.bottom .fp-arrow { top:-7px; left: calc(var(--arrow) - 7px); border-bottom:0; border-right:0; }
  .fp-pop.right .fp-arrow { left:-7px; top: calc(var(--arrow) - 7px); border-top:0; border-right:0; }
  .fp-pop.left .fp-arrow { right:-7px; top: calc(var(--arrow) - 7px); border-bottom:0; border-left:0; }
  .fp-pop.top .fp-arrow, .fp-pop.bottom .fp-arrow, .fp-pop.left .fp-arrow, .fp-pop.right .fp-arrow { z-index:1; }
  .fp-close { position:absolute; top:8px; right:8px; width:30px; height:30px; border-radius:50%; border:0; z-index:2;
              background:rgba(255,255,255,.06); color: var(--primary-text-color, #e6e9ee); cursor:pointer;
              display:flex; align-items:center; justify-content:center; --mdc-icon-size:18px; }
  .fp-pop.sheet { left:0 !important; right:0; top:auto !important; bottom:0; animation: fp-sheet .2s ease-out; }
  .fp-pop.sheet .fp-dialog { width:100vw; max-height:60vh; border-radius:20px 20px 0 0; padding:16px 16px 20px; }
  .fp-pop.sheet .fp-arrow { display:none; }
  .fp-pop.sheet .fp-dialog::before { content:''; display:block; width:40px; height:4px; border-radius:2px;
              background:rgba(255,255,255,.2); margin:-6px auto 10px; }
  @keyframes fp-pop { from { opacity:0; transform: scale(.96); } }
  @keyframes fp-sheet { from { transform: translateY(100%); } }
`;
var FloorplanCard = class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._badges = /* @__PURE__ */ new Map();
    this._popup = null;
  }
  static async getConfigElement() {
    await Promise.resolve().then(() => (init_floorplan_card_editor(), floorplan_card_editor_exports));
    return document.createElement("floorplan-card-editor");
  }
  static getStubConfig() {
    return { entities: [] };
  }
  setConfig(config) {
    if (!config) throw new Error("floorplan-card: brak konfiguracji");
    const entities = config.entities === void 0 ? [] : config.entities;
    if (!Array.isArray(entities)) throw new Error('floorplan-card: "entities" musi by\u0107 list\u0105');
    entities.forEach((e, i) => {
      if (!e || !e.entity || typeof e.x !== "number" || typeof e.y !== "number") {
        throw new Error(`floorplan-card: encja #${i + 1} wymaga p\xF3l "entity", "x" i "y"`);
      }
    });
    const prev = this._config;
    this._config = { ...config, entities };
    this.maEntryId = config.ma_config_entry_id || null;
    const source = config.plan_data || config.plan || null;
    const prevSource = prev ? prev.plan_data || prev.plan || null : void 0;
    if (this._plan && source === prevSource) {
      this._render();
      return;
    }
    this._plan = null;
    this._load();
  }
  set hass(hass) {
    this._hass = hass;
    this._updateBadges();
    if (this._popup) this._popup.content.hass = hass;
  }
  get hass() {
    return this._hass;
  }
  getCardSize() {
    return 6;
  }
  async _load() {
    const config = this._config;
    this.shadowRoot.innerHTML = `<style>${CARD_STYLE}</style><ha-card><div class="stage"></div><div class="mini"></div></ha-card>`;
    this._miniKey = null;
    const card = this.shadowRoot.querySelector("ha-card");
    if (config.plan_data) {
      this._plan = config.plan_data;
      this._render();
      return;
    }
    if (!config.plan) {
      card.innerHTML = '<div class="empty">Wczytaj plan w edytorze karty (plik .sh3d z Sweet Home 3D).</div>';
      return;
    }
    const url = config.plan;
    let plan;
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      plan = await res.json();
    } catch (err) {
      if (this._config !== config) return;
      card.innerHTML = `<div class="error">Nie uda\u0142o si\u0119 wczyta\u0107 planu: ${escapeHtml(url)} (${escapeHtml(err.message)})</div>`;
      return;
    }
    if (this._config.plan !== url || this._config.plan_data) return;
    this._plan = plan;
    this._render();
  }
  _render() {
    const stage = this.shadowRoot.querySelector(".stage");
    this._clearGroups();
    this._twinShown = false;
    if (this._twin && this._twin.url !== this._config.twin) this._disposeTwin();
    this._vb = null;
    this._groupKey = null;
    const glows = this._config.entities.filter((c) => typeof moduleFor(c).glow === "function").map((c) => ({ id: c.entity, x: c.x, y: c.y }));
    stage.innerHTML = `<div class="scene">${renderPlanSvg(this._furniturePlan(), { glows, furniture: this._config.furniture !== false })}<div class="walls3d"></div></div>`;
    const scene = stage.querySelector(".scene");
    this._glows = [...stage.querySelectorAll("circle.glow")].map((circle) => {
      const grad = stage.querySelector(circle.getAttribute("fill").replace(/^url\((.*)\)$/, "$1"));
      const conf = this._config.entities.find((c) => c.entity === circle.dataset.entity);
      return { circle, conf, stops: grad ? [...grad.querySelectorAll("stop")] : [], entity: circle.dataset.entity };
    });
    const vb = viewBox(this._plan);
    this._fit = null;
    for (const lbl of stage.querySelectorAll("svg .room-label")) {
      const tag = document.createElement("div");
      tag.className = "rlabel";
      tag.dataset.roomId = lbl.dataset.roomId;
      const room = this._plan.rooms.find((r) => r.id === lbl.dataset.roomId);
      tag.innerHTML = `<span class="n"></span><span class="t"></span>`;
      tag.firstChild.textContent = room ? room.name : lbl.textContent;
      tag.style.left = `${(Number(lbl.getAttribute("x")) - vb.x) / vb.w * 100}%`;
      tag.style.top = `${(Number(lbl.getAttribute("y")) - vb.y) / vb.h * 100}%`;
      tag.dataset.left = tag.style.left;
      tag.dataset.top = tag.style.top;
      tag.dataset.x = lbl.getAttribute("x");
      tag.dataset.y = lbl.getAttribute("y");
      scene.appendChild(tag);
    }
    this._badges.clear();
    for (const conf of this._config.entities) {
      const btn = document.createElement("button");
      btn.className = "badge";
      btn.dataset.entity = conf.entity;
      btn.dataset.room = conf.room || roomAt(this._plan.rooms, conf.x, conf.y) || "";
      const { left, top } = toPercent(vb, conf.x, conf.y);
      btn.style.left = `${left}%`;
      btn.style.top = `${top}%`;
      btn.innerHTML = "<ha-icon></ha-icon>";
      this._bindTap(btn, conf);
      scene.appendChild(btn);
      this._badges.set(conf.entity, { btn, conf });
    }
    if (this._config.debug) this._bindDebug(stage);
    stage.addEventListener("click", (e) => {
      const target = e.target.closest ? e.target : null;
      const room = target && target.closest("path.room, .rlabel");
      if (this._roomPicker) {
        if (room) this._roomPicker(room.dataset.roomId);
        return;
      }
      const mode = this._viewState().mode;
      if (mode === "twin" && room && room.classList.contains("rlabel")) {
        this._focusRoom(room.dataset.roomId);
        return;
      }
      if (mode !== "3d" || !target || target.closest(".badge, .view-ctl, .gplate, .sel-toggle, .selbar")) return;
      if (room) this._focusRoom(room.dataset.roomId);
      else if (this._focus) this._focusRoom(null);
    });
    this._selected = this._selected || /* @__PURE__ */ new Set();
    this._bindSelection(stage);
    if (this._focus && !this._plan.rooms.some((r) => r.id === this._focus)) this._focus = null;
    this._setupView(stage, vb);
    this._updateBadges();
  }
  // ---- 2D / light 3D view ("Sims" walls: high / medium / low) ----
  _viewState() {
    if (!this._view) {
      let saved = {};
      try {
        saved = JSON.parse(localStorage.getItem("floorplan-card-view") || "{}");
      } catch (e) {
        saved = {};
      }
      const c = this._config;
      this._view = {
        mode: saved.mode || (["3d", "twin"].includes(c.view) ? c.view : "2d"),
        level: saved.level || (WALL_LEVELS[c.walls] ? c.walls : "medium"),
        rot: typeof saved.rot === "number" ? saved.rot : -30,
        tilt: typeof saved.tilt === "number" ? saved.tilt : 50
      };
    }
    if (this._view.mode === "twin" && !this._config.twin) this._view.mode = "3d";
    return this._view;
  }
  _saveView() {
    try {
      localStorage.setItem("floorplan-card-view", JSON.stringify(this._view));
    } catch (e) {
    }
  }
  _setupView(stage, vb) {
    this._vb = vb;
    stage.style.setProperty("--ar", `${Math.max(vb.w / vb.h, 1.25).toFixed(3)}`);
    const ctl = document.createElement("div");
    ctl.className = "view-ctl";
    ctl.innerHTML = `<button class="v-mode" title="Widok 2D / 3D"></button>${this._config.twin ? '<button class="v-twin" title="Bli\u017Aniak: model 3D z Sweet Home">Bli\u017Aniak</button>' : ""}
      <span class="v3d">${Object.keys(WALL_LEVELS).map((l) => `<button class="v-level" data-level="${l}" title="\u015Aciany: ${LEVEL_NAMES[l].toLowerCase()}">${LEVEL_NAMES[l]}</button>`).join("")}
        <button class="v-rot" data-dir="-1" title="Obr\xF3\u0107 w lewo">\u27F2</button><button class="v-rot" data-dir="1" title="Obr\xF3\u0107 w prawo">\u27F3</button></span>
        <button class="v-back" title="Poka\u017C ca\u0142e mieszkanie">\u2190 Mieszkanie</button>`;
    stage.appendChild(ctl);
    ctl.querySelector(".v-mode").addEventListener("click", () => {
      const v = this._viewState();
      v.mode = v.mode === "2d" ? "3d" : "2d";
      this._zoom = null;
      this._camTween = null;
      this._saveView();
      this._applyView();
    });
    ctl.querySelector(".v-back").addEventListener("click", () => this._focusRoom(null));
    const twinBtn = ctl.querySelector(".v-twin");
    if (twinBtn) twinBtn.addEventListener("click", () => {
      const v = this._viewState();
      v.mode = v.mode === "twin" ? "3d" : "twin";
      this._saveView();
      this._applyView();
    });
    ctl.querySelectorAll(".v-level").forEach((b) => b.addEventListener("click", () => {
      this._viewState().level = b.dataset.level;
      this._saveView();
      this._wallsKey = null;
      if (this._twin && this._twin.api && this._viewState().mode === "twin") this._twin.api.setLevel(b.dataset.level);
      this._applyView();
    }));
    ctl.querySelectorAll(".v-rot").forEach((b) => b.addEventListener("click", () => {
      const v = this._viewState();
      const dir = Number(b.dataset.dir);
      if (v.mode === "twin") {
        if (this._twin && this._twin.api) this._twin.api.rotate(dir * 45);
        return;
      }
      const from = this._rotTween ? this._rotTween.to : v.rot;
      const to = dir > 0 ? Math.floor(from / 45 + 1e-6) * 45 + 45 : Math.ceil(from / 45 - 1e-6) * 45 - 45;
      this._tweenRot(to);
    }));
    this._bindOrbit(stage);
    if (this._ro) this._ro.disconnect();
    if (typeof ResizeObserver !== "undefined") {
      this._ro = new ResizeObserver(() => {
        const mode = this._viewState().mode;
        if (mode === "3d") this._applyView();
        else if (mode === "twin") {
          if (this._twin && this._twin.api) this._twin.api.resize();
        } else this._layoutGroups();
        this._updateBadges();
      });
      this._ro.observe(stage);
    }
    this._wallsKey = null;
    this._applyView();
  }
  // ---- digital twin (three.js, loaded on demand from floorplan-twin.js) ----
  _twinScript() {
    return this._config.twin_script || new URL(`./floorplan-twin.js?v=${CARD_VERSION}`, import.meta.url).href;
  }
  _showTwin(stage) {
    let t = this._twin;
    if (!t) {
      const host = document.createElement("div");
      host.className = "twin-host";
      const status = document.createElement("div");
      status.className = "twin-status";
      status.textContent = "Wczytywanie bli\u017Aniaka\u2026";
      t = this._twin = { url: this._config.twin, host, status, api: null };
      const script = this._twinScript();
      import(
        /* @vite-ignore */
        script
      ).then((mod) => {
        if (this._twin !== t) return;
        t.api = mod.createTwin(host, {
          url: t.url,
          level: this._viewState().level,
          shadows: this._config.twin_shadows !== false,
          onFrame: () => this._placeTwinBadges(),
          onPick: (pt) => this._focusRoom(pt ? roomAt(this._plan.rooms, pt.x, pt.y, 0) : null),
          onStatus: (s) => {
            if (s.phase === "models") status.textContent = `Modele mebli: ${s.done}/${s.total}`;
            else if (s.phase === "download") status.textContent = "Pobieranie modelu\u2026";
            else if (s.phase === "done") status.textContent = "";
          }
        });
        t.api.ready.catch((err) => {
          status.textContent = `Nie uda\u0142o si\u0119 wczyta\u0107 bli\u017Aniaka: ${err.message}`;
        });
        t.api.setLevel(this._viewState().level);
        this._updateTwinLights();
        t.api.resize();
      }).catch((err) => {
        status.textContent = `Nie uda\u0142o si\u0119 wczyta\u0107 ${script.split("?")[0].split("/").pop()}: ${err.message}`;
      });
    }
    if (t.host.parentNode !== stage) stage.insertBefore(t.host, stage.firstChild);
    if (t.status.parentNode !== stage) stage.appendChild(t.status);
    this._twinShown = true;
    if (t.api) {
      t.api.setLevel(this._viewState().level);
      t.api.resize();
    }
    this._placeTwinBadges();
  }
  // Badges stand on their entity's spot in the twin, a little above the floor.
  _placeTwinBadges() {
    const t = this._twin;
    if (!this._twinShown || !t || !t.api) return;
    for (const { btn, conf } of this._badges.values()) {
      const p = t.api.project(conf.x, conf.y, typeof conf.z === "number" ? conf.z : 110);
      btn.classList.toggle("behind", !p);
      if (!p) continue;
      btn.style.left = `${p.x.toFixed(1)}px`;
      btn.style.top = `${p.y.toFixed(1)}px`;
    }
    const cut = (this._plan.wallHeight || 250) * (WALL_LEVELS[this._viewState().level] || 1);
    for (const tag of this.shadowRoot.querySelectorAll(".rlabel")) {
      const p = t.api.project(Number(tag.dataset.x), Number(tag.dataset.y), cut + 15);
      tag.classList.toggle("behind", !p);
      if (!p) continue;
      tag.style.left = `${p.x.toFixed(1)}px`;
      tag.style.top = `${p.y.toFixed(1)}px`;
    }
  }
  _hideTwin() {
    this._twinShown = false;
    const vb = this._vb;
    for (const { btn, conf } of this._badges.values()) {
      const { left, top } = toPercent(vb, conf.x, conf.y);
      btn.style.left = `${left}%`;
      btn.style.top = `${top}%`;
      btn.classList.remove("behind");
    }
    for (const tag of this.shadowRoot.querySelectorAll(".rlabel")) {
      tag.style.left = tag.dataset.left;
      tag.style.top = tag.dataset.top;
      tag.classList.remove("behind");
    }
  }
  // Room temperatures (room_temperatures: { room id: sensor / climate }): next to the room
  // name in 3D and the twin, under it on the 2D plan.
  _updateRoomTemps() {
    const map = this._config.room_temperatures || {};
    const root = this.shadowRoot;
    const text = (id) => map[id] ? temperatureText(this._hass.states[map[id]]) || "" : "";
    for (const tag of root.querySelectorAll(".rlabel")) {
      const t = text(tag.dataset.roomId);
      if (tag.lastChild.textContent !== t) tag.lastChild.textContent = t;
    }
    for (const lbl of root.querySelectorAll("svg .room-label")) {
      const t = text(lbl.dataset.roomId);
      const next = lbl.nextElementSibling;
      let el = next && next.classList.contains("room-temp") ? next : null;
      if (!t) {
        if (el) el.remove();
        continue;
      }
      if (!el) {
        el = document.createElementNS("http://www.w3.org/2000/svg", "text");
        el.setAttribute("class", "room-temp");
        const size = parseFloat(lbl.style.fontSize) || 20;
        const lines = Math.max(1, lbl.querySelectorAll("tspan").length);
        el.setAttribute("x", lbl.getAttribute("x"));
        el.setAttribute("y", String(Number(lbl.getAttribute("y")) + size * (0.6 * lines + 0.55)));
        el.style.fontSize = `${Math.round(size * 0.8)}px`;
        if (lbl.getAttribute("transform")) el.setAttribute("transform", lbl.getAttribute("transform"));
        lbl.after(el);
      }
      if (el.textContent !== t) el.textContent = t;
    }
  }
  // Lights that are on in Home Assistant light up the twin around their badge.
  _updateTwinLights() {
    const t = this._twin;
    if (!t || !t.api || !this._hass) return;
    const lights = [];
    for (const g of this._glows || []) {
      const glow = moduleFor(g.conf).glow(this._hass.states[g.entity]);
      if (!glow || !glow.opacity) continue;
      lights.push({ x: g.conf.x, y: g.conf.y, z: 200, color: glow.color, level: Math.min(1, glow.opacity / 0.4) });
    }
    t.api.setLights(lights);
  }
  _disposeTwin() {
    const t = this._twin;
    if (!t) return;
    this._twin = null;
    this._twinShown = false;
    if (t.api) t.api.dispose();
    t.host.remove();
    t.status.remove();
  }
  _tweenRot(to) {
    const v = this._viewState();
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (this._rotTween) cancelAnimationFrame(this._rotTween.raf);
    if (reduce || typeof requestAnimationFrame !== "function") {
      v.rot = to;
      this._rotTween = null;
      this._saveView();
      this._applyView();
      return;
    }
    const t = { from: v.rot, to, start: performance.now(), raf: 0 };
    this._rotTween = t;
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    const step = (now) => {
      const x = Math.min(1, (now - t.start) / 420);
      v.rot = t.from + (t.to - t.from) * ease(x);
      this._applyView();
      if (x < 1) t.raf = requestAnimationFrame(step);
      else {
        this._rotTween = null;
        this._saveView();
        this._layoutGroups();
      }
    };
    t.raf = requestAnimationFrame(step);
  }
  // Drag on the plan (not on an icon) orbits the camera in 3D.
  _bindOrbit(stage) {
    let start = null;
    const pts = /* @__PURE__ */ new Map();
    let pinch = null;
    const mid = () => {
      const [a, b] = [...pts.values()];
      const r = stage.getBoundingClientRect();
      return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
    };
    const swallowClick = () => stage.addEventListener("click", (ev) => ev.stopPropagation(), { capture: true, once: true });
    stage.addEventListener("wheel", (e) => {
      if (this._viewState().mode !== "3d") return;
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      this._zoomAt(Math.exp(-dy * 15e-4), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    stage.addEventListener("pointerdown", (e) => {
      if (this._viewState().mode !== "3d" || e.button > 0) return;
      if (e.target.closest(".view-ctl, .sel-toggle, .selbar")) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        if (start && start.moved) stage.classList.remove("dragging");
        start = null;
        pinch = mid();
        for (const id of pts.keys()) {
          try {
            stage.setPointerCapture(id);
          } catch (err) {
          }
        }
        return;
      }
      if (pts.size > 2 || e.target.closest(".badge")) return;
      if (this._rotTween) {
        cancelAnimationFrame(this._rotTween.raf);
        this._rotTween = null;
      }
      start = { x: e.clientX, y: e.clientY, rot: this._view.rot, tilt: this._view.tilt, moved: false, id: e.pointerId };
    });
    stage.addEventListener("pointermove", (e) => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) {
        const m = mid();
        this._zoomAt(m.d / (pinch.d || 1), m.x, m.y, m.x - pinch.x, m.y - pinch.y);
        pinch = m;
        pinch.used = true;
        return;
      }
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 6) return;
      if (!start.moved) {
        start.moved = true;
        stage.classList.add("dragging");
        stage.setPointerCapture(e.pointerId);
      }
      this._view.rot = start.rot - dx * 0.4;
      this._view.tilt = Math.max(15, Math.min(70, start.tilt - dy * 0.25));
      this._applyView();
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (pinch) {
        if (pinch.used) swallowClick();
        if (pts.size < 2) {
          pinch = null;
          this._layoutGroups();
        }
        return;
      }
      if (!start || e.pointerId !== start.id) return;
      if (start.moved) {
        stage.classList.remove("dragging");
        this._saveView();
        this._layoutGroups();
        swallowClick();
      }
      start = null;
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
  }
  _applyView() {
    const stage = this.shadowRoot.querySelector(".stage");
    if (!stage || !this._vb) return;
    const v = this._viewState();
    const is3d = v.mode === "3d";
    const isTwin = v.mode === "twin";
    stage.classList.toggle("is3d", is3d);
    stage.classList.toggle("istwin", isTwin);
    stage.classList.toggle("focused", !!this._focus && (is3d || isTwin));
    for (const { btn } of this._badges.values()) btn.classList.toggle("out", btn.dataset.room !== (this._focus || ""));
    const ctl = stage.querySelector(".view-ctl");
    ctl.querySelector(".v-mode").textContent = v.mode === "2d" ? "3D" : "2D";
    const twinBtn = ctl.querySelector(".v-twin");
    if (twinBtn) twinBtn.classList.toggle("on", isTwin);
    ctl.querySelectorAll(".v-level").forEach((b) => b.classList.toggle("on", b.dataset.level === v.level));
    if (isTwin) {
      this._layoutGroups();
      this._showTwin(stage);
      return;
    }
    if (this._twinShown) this._hideTwin();
    if (!is3d) {
      this._layoutGroups();
      return;
    }
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    if (!W || !H) return;
    const k = W / this._vb.w;
    const sh = this._vb.h * k;
    const key = `${v.level}|${Math.round(W)}`;
    if (key !== this._wallsKey) {
      this._wallsKey = key;
      this._buildWalls(stage.querySelector(".walls3d"), k, v.level);
    }
    const bar = 48;
    const fitKey = `${key}|${Math.round(H)}|${v.tilt.toFixed(1)}`;
    if (!this._fit || this._fit.key !== fitKey) {
      const zTop = (this._plan.wallHeight || 250) * (WALL_LEVELS[v.level] || 1) * k;
      const points = [];
      const at = (x, y) => [(x - this._vb.x) * k - W / 2, (y - this._vb.y) * k - sh / 2];
      for (const w of this._plan.walls || []) {
        for (const [x, y] of [at(w.x1, w.y1), at(w.x2, w.y2)]) points.push([x, y, 0], [x, y, zTop]);
      }
      for (const r of this._plan.rooms || []) for (const [x, y] of r.points) points.push([...at(x, y), 0]);
      const fit2 = orbitFit({ W, H: H - bar, points, tilt: v.tilt, margin: 0.95 });
      fit2.ty += bar / 2;
      this._fit = { key: fitKey, ...fit2 };
    }
    const fit = this._fit;
    let base = fit;
    const room = this._focus && this._plan.rooms.find((r) => r.id === this._focus);
    if (room) {
      const rk = `${fitKey}|${room.id}|${v.rot.toFixed(1)}`;
      if (!this._roomFitCache || this._roomFitCache.key !== rk) {
        const zTop = (this._plan.wallHeight || 250) * (WALL_LEVELS[v.level] || 1) * k;
        const pts = [];
        for (const [x, y] of room.points) {
          const px = (x - this._vb.x) * k - W / 2;
          const py = (y - this._vb.y) * k - sh / 2;
          pts.push([px, py, 0], [px, py, zTop]);
        }
        const rf = fitView({ W, H: H - bar, points: pts, rot: v.rot, tilt: v.tilt, margin: 0.8 });
        rf.ty += bar / 2;
        rf.s = Math.min(rf.s, fit.s * 4);
        this._roomFitCache = { key: rk, ...rf };
      }
      base = this._roomFitCache;
    }
    this._base = base;
    const z = this._zoom || { f: 1, x: 0, y: 0 };
    let cam = { s: base.s * z.f, tx: base.tx + z.x, ty: base.ty + z.y };
    const tw = this._camTween;
    if (tw) {
      const x = Math.min(1, (performance.now() - tw.start) / 650);
      const e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      cam = {
        s: tw.from.s + (cam.s - tw.from.s) * e,
        tx: tw.from.tx + (cam.tx - tw.from.tx) * e,
        ty: tw.from.ty + (cam.ty - tw.from.ty) * e
      };
      if (x >= 1) this._camTween = null;
    }
    this._cam = cam;
    const st = stage.style;
    st.setProperty("--top", `${Math.round((H - sh) / 2)}px`);
    st.setProperty("--rot", `${v.rot}deg`);
    st.setProperty("--tilt", `${v.tilt}deg`);
    st.setProperty("--s", cam.s.toFixed(4));
    st.setProperty("--tx", `${cam.tx.toFixed(1)}px`);
    st.setProperty("--ty", `${cam.ty.toFixed(1)}px`);
    st.setProperty("--bs", (fit.s / cam.s).toFixed(4));
    st.setProperty("--lab-lift", `${Math.round((this._plan.wallHeight || 250) * WALL_LEVELS[v.level] * k) + 3}px`);
    const furnTop = this._furnitureTop();
    if (furnTop > (this._plan.wallHeight || 250) * WALL_LEVELS[v.level]) st.setProperty("--lab-lift", `${Math.round(furnTop * k) + 3}px`);
    st.setProperty("--lift", `${Math.round((Math.min(100, (this._plan.wallHeight || 250) * WALL_LEVELS[v.level]) + 8) * k)}px`);
    if (!this._cssShade) for (const f of this._faces || []) f.el.style.filter = `brightness(${faceShade(f.normal, v.rot).toFixed(2)})`;
    if (!this._rotTween && !this._camTween && !stage.classList.contains("dragging")) this._layoutGroups();
  }
  // Top (cm) of the tallest piece of furniture, capped at the wall height.
  _furnitureTop() {
    const key = `${this._config.furniture}`;
    if (this._furnTop && this._furnTop.key === key && this._furnTop.plan === this._plan) return this._furnTop.top;
    let top = 0;
    if (this._config.furniture !== false) {
      for (const b of furnitureBoxes(this._furniturePlan(), Infinity)) top = Math.max(top, b.z1);
    }
    top = Math.min(top, this._plan.wallHeight || 250);
    this._furnTop = { key, plan: this._plan, top };
    return top;
  }
  // Flies into a room (its devices appear) or, with null, back out to the whole flat.
  _focusRoom(id) {
    if ((id || null) === (this._focus || null)) return;
    this._focus = id || null;
    this._zoom = null;
    this._groupKey = null;
    const mode = this._viewState().mode;
    if (mode === "twin") {
      const t = this._twin;
      const room = id && this._plan.rooms.find((r) => r.id === id);
      if (t && t.api) {
        if (room) t.api.focusRoom(room.points);
        else t.api.focusHome();
      }
      this._applyView();
      return;
    }
    this._startCamTween();
  }
  _startCamTween() {
    const stage = this.shadowRoot.querySelector(".stage");
    this._camTween = { from: this._cam || { s: 1, tx: 0, ty: 0 }, start: performance.now() };
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof requestAnimationFrame !== "function") this._camTween.start -= 1e6;
    const step = () => {
      this._applyView();
      if (this._camTween) requestAnimationFrame(step);
      else this._layoutGroups(true);
    };
    if (stage) step();
  }
  // Zoom by `f` keeping the screen point (px, py) (relative to the stage) where it is.
  _zoomAt(f, px, py, panX = 0, panY = 0) {
    const stage = this.shadowRoot.querySelector(".stage");
    if (!stage || !this._base || !this._cam) return;
    const z = this._zoom || { f: 1, x: 0, y: 0 };
    const nf = Math.max(1, Math.min(6, z.f * f));
    const g = nf / z.f;
    const cx = stage.clientWidth / 2;
    const cy = stage.clientHeight / 2;
    const T = { x: this._base.tx + z.x, y: this._base.ty + z.y };
    const nx = px - cx - g * (px - cx - T.x) + panX;
    const ny = py - cy - g * (py - cy - T.y) + panY;
    this._zoom = nf <= 1.001 ? null : { f: nf, x: nx - this._base.tx, y: ny - this._base.ty };
    this._camTween = null;
    this._applyView();
  }
  _buildWalls(host, k, level) {
    const vb = this._vb;
    const px = (v) => `${Math.round(v * k * 10) / 10}px`;
    const faces = [];
    const html = [];
    for (const p of wallPieces(this._plan, level)) {
      const { left, top } = toPercent(vb, p.x, p.y);
      const a = `rotateZ(${p.angle}rad)`;
      const pos = `left:${left}%;top:${top}%;`;
      const h = p.z1 - p.z0;
      if (p.glass) {
        html.push(`<div class="face glass" style="${pos}width:${px(p.length)};height:${px(h)};transform:${a} translateZ(${px(p.z0)}) rotateX(90deg)"></div>`);
        continue;
      }
      for (const side of [-1, 1]) {
        faces.push({ normal: p.angle + side * Math.PI / 2 });
        html.push(`<div class="face side" style="${pos}width:${px(p.length)};height:${px(h)};transform:${a} translateY(${px(side * p.thickness / 2)}) translateZ(${px(p.z0)}) rotateX(90deg)"></div>`);
      }
      html.push(`<div class="face top" style="${pos}width:${px(p.length)};height:${px(p.thickness)};transform:${a} translateY(${px(-p.thickness / 2)}) translateZ(${px(p.z1)})"></div>`);
    }
    if (this._config.furniture !== false) {
      for (const b of furnitureBoxes(this._furniturePlan(), Infinity)) this._boxFaces(b, px, faces, html);
    }
    host.innerHTML = html.join("");
    const els = host.querySelectorAll(".face.side");
    this._faces = faces.map((f, i) => ({ ...f, el: els[i] }));
    for (const f of this._faces) f.el.style.setProperty("--n", `${f.normal.toFixed(3)}rad`);
    if (this._cssShade === void 0) {
      this._cssShade = typeof CSS !== "undefined" && CSS.supports && CSS.supports("width", "calc(1px * cos(1rad + 1deg))") && CSS.supports("color", "color-mix(in srgb, red, #000 10%)");
    }
    host.classList.toggle("css-shade", this._cssShade);
  }
  // furniture: boxes ignores the model shapes (lighter 3D on slow phones).
  _furniturePlan() {
    return this._config.furniture === "boxes" && this._plan.shapes ? { ...this._plan, shapes: void 0 } : this._plan;
  }
  // A piece of furniture as a box: four sides (shaded like walls) and a lid.
  _boxFaces(b, px, faces, html) {
    const vb = this._vb;
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const color = b.color || FURNITURE_COLORS[b.kind] || FURNITURE_COLORS.other;
    const h = b.z1 - b.z0;
    if (b.rings) return this._prismFaces(b, px, faces, html, color);
    const runs = [
      { angle: b.angle, len: b.w, thick: b.d, x: b.x - ca * b.w / 2, y: b.y - sa * b.w / 2 },
      { angle: b.angle + Math.PI / 2, len: b.d, thick: b.w, x: b.x + sa * b.d / 2, y: b.y - ca * b.d / 2 }
    ];
    for (const r2 of runs) {
      const { left: left2, top: top2 } = toPercent(vb, r2.x, r2.y);
      const pos = `left:${left2}%;top:${top2}%;--fc:${color};`;
      for (const side of [-1, 1]) {
        faces.push({ normal: r2.angle + side * Math.PI / 2 });
        html.push(`<div class="face side furn" style="${pos}width:${px(r2.len)};height:${px(h)};transform:rotateZ(${r2.angle}rad) translateY(${px(side * r2.thick / 2)}) translateZ(${px(b.z0)}) rotateX(90deg)"></div>`);
      }
    }
    const r = runs[0];
    const { left, top } = toPercent(vb, r.x, r.y);
    html.push(`<div class="face top furn" style="left:${left}%;top:${top}%;--fc:${color};width:${px(r.len)};height:${px(r.thick)};transform:rotateZ(${r.angle}rad) translateY(${px(-r.thick / 2)}) translateZ(${px(b.z1)})"></div>`);
  }
  // A slice of a piece shaped like its Sweet Home model: one side face per outline
  // edge and a lid cut to the outline (clip-path on the piece's rectangle).
  _prismFaces(b, px, faces, html, color) {
    const vb = this._vb;
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const h = b.z1 - b.z0;
    const world = ([u, v]) => {
      const lx = u * b.w;
      const ly = v * b.d;
      return [b.x + lx * ca - ly * sa, b.y + lx * sa + ly * ca];
    };
    for (const ring of b.rings) {
      let area = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      const pts = ring.map(world);
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len < 0.5) continue;
        const ang = Math.atan2(y2 - y1, x2 - x1);
        faces.push({ normal: ang + (area > 0 ? -Math.PI / 2 : Math.PI / 2) });
        const { left: left2, top: top2 } = toPercent(vb, x1, y1);
        html.push(`<div class="face side furn" style="left:${left2}%;top:${top2}%;--fc:${color};width:${px(len)};height:${px(h)};transform:rotateZ(${ang}rad) translateZ(${px(b.z0)}) rotateX(90deg)"></div>`);
      }
      const [cx, cy] = world([-0.5, -0.5]);
      const { left, top } = toPercent(vb, cx, cy);
      const clip = ring.map(([u, v]) => `${((u + 0.5) * 100).toFixed(1)}% ${((v + 0.5) * 100).toFixed(1)}%`).join(",");
      html.push(`<div class="face top furn" style="left:${left}%;top:${top}%;--fc:${color};width:${px(b.w)};height:${px(b.d)};clip-path:polygon(${clip});transform:rotateZ(${b.angle}rad) translateZ(${px(b.z1)})"></div>`);
    }
  }
  _updateMini() {
    const host = this.shadowRoot.querySelector(".mini");
    if (!host || !this._hass) return;
    if (this._config.mini_player === false) {
      host.innerHTML = "";
      return;
    }
    const rows = miniPlayerRows(this._hass, this._config.entities);
    const key = JSON.stringify(rows);
    if (key === this._miniKey) return;
    this._miniKey = key;
    host.innerHTML = rows.map((r) => `<div class="row ${r.playing ? "playing" : ""}" data-entity="${escapeHtml(r.entity)}">
          <button class="info" title="Otw\xF3rz">
            <span class="art" ${r.picture ? `style="background-image:url(&quot;${escapeHtml(r.picture)}&quot;)"` : ""}>${r.picture ? "" : '<ha-icon icon="mdi:music"></ha-icon>'}</span>
            <span class="txt"><div class="t">${escapeHtml(r.title)}${r.artist ? ` \u2013 ${escapeHtml(r.artist)}` : ""}</div>
              <div class="s">\u{1F50A} ${escapeHtml(r.speakers.join(", "))}</div></span>
          </button>
          <button class="pp" title="${r.playing ? "Pauza" : "Odtw\xF3rz"}"><ha-icon icon="${r.playing ? "mdi:pause" : "mdi:play"}"></ha-icon></button>
          <button class="nx" title="Nast\u0119pny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
        </div>`).join("");
    host.querySelectorAll(".row").forEach((row) => {
      const id = row.dataset.entity;
      const call = (service) => this._hass.callService("media_player", service, { entity_id: id });
      row.querySelector(".pp").addEventListener("click", () => call("media_play_pause"));
      row.querySelector(".nx").addEventListener("click", () => call("media_next_track"));
      row.querySelector(".info").addEventListener("click", () => {
        const badge = this._badges.get(id);
        if (badge) badge.btn.click();
      });
    });
  }
  _updateGlows() {
    for (const g of this._glows || []) {
      const glow = moduleFor(g.conf).glow(this._hass.states[g.entity]);
      g.circle.setAttribute("opacity", String(glow.opacity));
      g.circle.classList.toggle("pulse", !!glow.pulse);
      g.stops.forEach((stop) => stop.setAttribute("stop-color", glow.color));
    }
  }
  _updateBadges() {
    if (!this._hass) return;
    this._updateMini();
    this._updateGlows();
    this._updateTwinLights();
    this._updateRoomTemps();
    for (const { btn, conf } of this._badges.values()) {
      const stateObj = this._hass.states[conf.entity];
      const b = moduleFor(conf).badge(stateObj, conf, this._hass);
      const icon = btn.firstChild;
      if (icon.getAttribute("icon") !== b.icon) icon.setAttribute("icon", b.icon);
      btn.classList.toggle("active", !!b.active);
      btn.classList.toggle("pulse", !!b.pulse);
      btn.classList.toggle("unavailable", !!b.unavailable);
      btn.classList.toggle("muted", !!b.muted);
      btn.classList.toggle("colored", !!(b.active && b.color));
      btn.classList.toggle("anim-clean", b.anim === "clean");
      btn.classList.toggle("anim-spin", b.anim === "spin");
      btn.classList.toggle("flat", !!b.flat);
      btn.classList.toggle("selected", !!this._selected && this._selected.has(conf.entity));
      let lbl = btn.querySelector(".lbl");
      if (b.label) {
        if (!lbl) {
          lbl = document.createElement("span");
          lbl.className = "lbl";
          btn.appendChild(lbl);
        }
        lbl.textContent = b.label;
        this._placeLabel(btn, conf, b.label);
      } else if (lbl) lbl.remove();
      if (b.color) btn.style.setProperty("--on-color", b.color);
      else btn.style.removeProperty("--on-color");
      const name = conf.name || stateObj && stateObj.attributes.friendly_name || conf.entity;
      btn.title = stateObj ? `${name}: ${stateObj.state}` : `${conf.entity}: nie znaleziono`;
    }
    this._updateGroupBadges();
  }
  // Puts a badge's small label on a side where it does not cover a wall.
  _placeLabel(btn, conf, text) {
    const scene = this.shadowRoot.querySelector(".scene");
    const W = scene && scene.clientWidth;
    if (!W || !this._vb) return;
    const key = `${String(text).length}|${W}`;
    if (btn._lblKey === key) return;
    btn._lblKey = key;
    const c = this._vb.w / W;
    const side = badgeLabelSide({
      x: conf.x,
      y: conf.y,
      r: 19 * c,
      gap: 3 * c,
      w: (String(text).length * 6.6 + 12) * c,
      h: 17 * c
    }, this._plan.walls, this._vb);
    for (const s of ["above", "right", "left"]) btn.classList.toggle(`lbl-${s}`, side === s);
  }
  // ---- grouping of nearby badges: a liquid blob that splits into the members ----
  // A group is one "plate" anchored at the members' centroid: the blob (SVG goo),
  // the count button and, while grouped, the member badges themselves. In 3D the
  // plate faces the camera like every badge, so the same layout works in both views.
  _layoutGroups(force = false) {
    const stage = this.shadowRoot.querySelector(".stage");
    const scene = stage && stage.querySelector(".scene");
    if (!scene || !this._vb) return;
    const c = this._config;
    const v = this._viewState();
    const is3d = v.mode === "3d";
    const on = !!c.group && !this._selecting && v.mode !== "twin";
    const W = scene.clientWidth;
    const H = scene.clientHeight;
    const key = !on || !W ? "off" : is3d ? `3d|${stage.clientWidth}x${stage.clientHeight}|${v.rot.toFixed(1)}|${v.tilt.toFixed(1)}|${v.level}|${this._focus}|${this._zoom ? this._zoom.f.toFixed(2) : 1}` : `2d|${W}x${H}`;
    if (!force && key === this._groupKey) return;
    this._groupKey = key;
    this._clearGroups();
    if (key === "off") return;
    const items = [...this._badges.values()].filter(({ btn }) => btn.offsetParent !== null || btn.getClientRects().length);
    const pts = items.map(({ conf, btn }) => {
      const r = btn.getBoundingClientRect();
      return { id: conf.entity, x: r.left + r.width / 2, y: r.top + r.height / 2, conf };
    });
    const byId = new Map(pts.map((p) => [p.id, p]));
    const groups = clusterPoints(pts, Number(c.group_distance) || 44).filter((g) => g.ids.length > 1);
    if (!groups.length) return;
    const NS = "http://www.w3.org/2000/svg";
    const stageBox = stage.getBoundingClientRect();
    this._groups = groups.map((g, gi) => {
      const homes = g.ids.map((id) => byId.get(id));
      const r = ringRadius(g.ids.length);
      const S = Math.ceil(2 * (r + 46));
      const fx = homes.reduce((s, p) => s + p.conf.x, 0) / homes.length;
      const fy = homes.reduce((s, p) => s + p.conf.y, 0) / homes.length;
      const { left, top } = toPercent(this._vb, fx, fy);
      const plate = document.createElement("div");
      plate.className = "gplate";
      plate.style.left = `${left}%`;
      plate.style.top = `${top}%`;
      plate.style.width = plate.style.height = `${S}px`;
      const fid = `fp-goo-${gi}-${Math.random().toString(36).slice(2, 7)}`;
      plate.innerHTML = `<svg class="goo" width="${S}" height="${S}" viewBox="${-S / 2} ${-S / 2} ${S} ${S}">
        <defs><filter id="${fid}" filterUnits="userSpaceOnUse" x="${-S / 2}" y="${-S / 2}" width="${S}" height="${S}" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="7"/>
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"/>
          <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity=".45"/>
        </filter></defs><g filter="url(#${fid})"></g></svg>`;
      scene.appendChild(plate);
      const blobs = plate.querySelector("g");
      const circle = () => blobs.appendChild(document.createElementNS(NS, "circle"));
      const pr = plate.getBoundingClientRect();
      const f = pr.width / S || 1;
      const ox = pr.left + pr.width / 2;
      const oy = pr.top + pr.height / 2;
      const local = homes.map((p) => ({ x: (p.x - ox) / f, y: (p.y - oy) / f }));
      const ring = ringPositions(local, 0, 0, r).map((p) => {
        if (is3d) return p;
        const sx = ox + p.x * f - stageBox.left;
        const sy = oy + p.y * f - stageBox.top;
        const pad = 22;
        return {
          x: p.x + (Math.min(Math.max(sx, pad), stageBox.width - pad) - sx) / f,
          y: p.y + (Math.min(Math.max(sy, pad), stageBox.height - pad) - sy) / f
        };
      });
      const btn = document.createElement("button");
      btn.className = "badge cluster";
      btn.dataset.group = String(gi);
      btn.innerHTML = '<ha-icon></ha-icon><span class="cnt"></span>';
      btn.querySelector(".cnt").textContent = String(g.ids.length);
      plate.appendChild(btn);
      const group = {
        ids: g.ids,
        plate,
        S,
        btn,
        blobs,
        open: false,
        core: circle(),
        members: g.ids.map((id, i) => ({
          btn: this._badges.get(id).btn,
          ring: ring[i],
          delay: 0,
          s: { x: 0, y: 0, vx: 0, vy: 0 },
          dot: circle(),
          necks: [circle(), circle(), circle()]
        }))
      };
      for (const m of group.members) {
        m.btn.classList.add("in-group");
        plate.appendChild(m.btn);
      }
      plate.appendChild(btn);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._toggleGroup(group, !group.open);
      });
      this._drawGroup(group);
      return group;
    });
    if (!this._groupOutside) {
      this._groupOutside = (e) => {
        if (!this._groups) return;
        const path = e.composedPath();
        for (const g of this._groups) {
          if (g.open && !path.includes(g.plate)) this._toggleGroup(g, false);
        }
      };
    }
    stage.addEventListener("pointerdown", this._groupOutside);
    this._updateGroupBadges();
  }
  _toggleGroup(group, open) {
    if (group.open === open) return;
    group.open = open;
    group.btn.classList.toggle("open", open);
    group.btn.setAttribute("aria-expanded", String(open));
    group.plate.classList.toggle("open", open);
    group.members.forEach((m, i) => {
      m.delay = open ? i * 5 : (group.members.length - 1 - i) * 4;
    });
    if (!open && this._popup && group.members.some((m) => m.btn === this._popup.anchor)) this.closePopup();
    this._updateGroupBadges();
    this._animateGroups();
  }
  _animateGroups() {
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof requestAnimationFrame !== "function") {
      for (const g of this._groups || []) {
        for (const m of g.members) Object.assign(m.s, g.open ? m.ring : { x: 0, y: 0 }, { vx: 0, vy: 0 });
        this._drawGroup(g, true);
      }
      return;
    }
    if (this._raf) return;
    let last = null;
    const tick = (now) => {
      const steps = last === null ? 1 : Math.max(1, Math.min(8, Math.round((now - last) / (1e3 / 60))));
      last = now;
      let moving = false;
      for (let k = 0; k < steps; k++) {
        moving = false;
        for (const g of this._groups || []) {
          for (const m of g.members) {
            if (m.delay > 0) {
              m.delay -= 1;
              moving = true;
              continue;
            }
            if (springStep(m.s, g.open ? m.ring : { x: 0, y: 0 }, 0.07, 0.84)) moving = true;
          }
        }
        if (!moving) break;
      }
      for (const g of this._groups || []) this._drawGroup(g, !moving);
      this._raf = moving ? requestAnimationFrame(tick) : null;
    };
    this._raf = requestAnimationFrame(tick);
  }
  // Positions the members, the count button and the blob circles for the current spring state.
  _drawGroup(g, settled = false) {
    const set = (el, x, y, r) => {
      el.setAttribute("cx", x.toFixed(1));
      el.setAttribute("cy", y.toFixed(1));
      el.setAttribute("r", Math.max(0, r).toFixed(1));
    };
    const half = g.S / 2;
    let spread = 0;
    for (const m of g.members) {
      const full = Math.hypot(m.ring.x, m.ring.y) || 1;
      const f = Math.hypot(m.s.x, m.s.y) / full;
      const fc = Math.min(f, 1);
      spread += fc;
      const st = m.btn.style;
      st.left = `${(half + m.s.x).toFixed(1)}px`;
      st.top = `${(half + m.s.y).toFixed(1)}px`;
      m.btn.classList.toggle("hidden", !(g.open && f > 0.6));
      st.opacity = settled && g.open ? "" : String(Math.max(0, Math.min(1, (f - 0.2) * 1.6)));
      st.setProperty("--gs", settled && g.open ? "1" : (0.35 + 0.65 * fc).toFixed(3));
      set(m.dot, m.s.x, m.s.y, 11 + 7 * fc + 6 * Math.sin(Math.PI * fc));
      const neck = 17 * Math.max(0, 1 - f * 0.95);
      m.necks.forEach((n3, i) => {
        const t = (i + 1) / (m.necks.length + 1);
        set(n3, m.s.x * t, m.s.y * t, neck * (1 - 0.12 * Math.abs(i - 1)));
      });
    }
    spread /= g.members.length;
    set(g.core, 0, 0, 24 - 8 * spread);
    g.btn.style.setProperty("--gs", (1 - 0.22 * spread).toFixed(3));
  }
  _updateGroupBadges() {
    for (const g of this._groups || []) {
      const active = g.members.filter((m) => m.btn.classList.contains("active"));
      g.btn.classList.toggle("active", active.length > 0);
      g.blobs.classList.toggle("active", active.length > 0);
      const lead = (active[0] || g.members[0]).btn.querySelector("ha-icon");
      const icon = g.open ? "mdi:close" : lead && lead.getAttribute("icon") || "mdi:dots-horizontal";
      const el = g.btn.querySelector("ha-icon");
      if (el.getAttribute("icon") !== icon) el.setAttribute("icon", icon);
      g.btn.title = g.open ? "Zwi\u0144 grup\u0119" : `${g.members.length} urz\u0105dzenia: ${g.members.map((m) => (m.btn.title || "").split(":")[0]).join(", ")}`;
    }
  }
  _clearGroups() {
    if (this._raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(this._raf);
    this._raf = null;
    const stage = this.shadowRoot && this.shadowRoot.querySelector(".stage");
    const scene = stage && stage.querySelector(".scene");
    if (stage && this._groupOutside) stage.removeEventListener("pointerdown", this._groupOutside);
    for (const g of this._groups || []) {
      for (const m of g.members) {
        m.btn.classList.remove("in-group", "hidden");
        for (const p of ["opacity", "--gs"]) m.btn.style.removeProperty(p);
        if (scene) scene.appendChild(m.btn);
      }
      g.plate.remove();
    }
    this._groups = null;
    if (this._vb) {
      for (const { btn, conf } of this._badges.values()) {
        const { left, top } = toPercent(this._vb, conf.x, conf.y);
        btn.style.left = `${left}%`;
        btn.style.top = `${top}%`;
      }
    }
  }
  _bindTap(btn, conf) {
    let timer = null;
    let held = false;
    const cancel = () => clearTimeout(timer);
    btn.addEventListener("pointerdown", () => {
      held = false;
      timer = setTimeout(() => {
        held = true;
        this.fireMoreInfo(conf.entity);
      }, HOLD_MS);
    });
    btn.addEventListener("pointerup", cancel);
    btn.addEventListener("pointerleave", cancel);
    btn.addEventListener("pointercancel", cancel);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (held) return;
      if (!this._hass) return;
      const stateObj = this._hass.states[conf.entity];
      if (this._selecting && moduleFor(conf) === lightModule) return this._toggleSelected(conf.entity);
      if (!stateObj) return this.fireMoreInfo(conf.entity);
      moduleFor(conf).tap({ hass: this._hass, conf, stateObj, card: this, anchor: btn });
    });
  }
  _lightIds() {
    return this._config.entities.filter((c) => moduleFor(c) === lightModule).map((c) => c.entity);
  }
  _bindSelection(stage) {
    if (this._lightIds().length < 2) return;
    const toggle = document.createElement("button");
    toggle.className = "sel-toggle";
    toggle.title = "Zaznacz kilka \u015Bwiate\u0142";
    toggle.innerHTML = '<ha-icon icon="mdi:checkbox-multiple-marked-outline"></ha-icon>';
    toggle.addEventListener("click", () => this._setSelecting(!this._selecting));
    const bar = document.createElement("div");
    bar.className = "selbar";
    bar.innerHTML = `<span class="cnt"></span>
      <button data-act="all">Wszystkie</button>
      <button data-act="turn_on">W\u0142.</button>
      <button data-act="turn_off">Wy\u0142.</button>
      <button data-act="control" class="primary">Steruj\u2026</button>
      <button data-act="close" aria-label="Zako\u0144cz zaznaczanie">\u2715</button>`;
    bar.querySelectorAll("button").forEach(
      (b) => b.addEventListener("click", () => {
        const act = b.dataset.act;
        const ids = [...this._selected];
        if (act === "close") return this._setSelecting(false);
        if (act === "all") {
          this._selected = new Set(this._lightIds());
          return this._updateSelection();
        }
        if (!ids.length) return;
        if (act === "control") {
          const el = document.createElement("floorplan-light-popup");
          el.conf = { entity: ids[0] };
          el.entities = ids;
          el.hass = this._hass;
          this.openPopup(el, b);
          return;
        }
        Promise.resolve(this._hass.callService("light", act, { entity_id: ids })).catch((err) => console.warn("floorplan-card: light call failed", err));
      })
    );
    stage.append(toggle, bar);
    this._updateSelection();
  }
  _setSelecting(on) {
    this._selecting = on;
    this._selected = /* @__PURE__ */ new Set();
    if (!on) this.closePopup();
    this._updateSelection();
  }
  _toggleSelected(id) {
    if (this._selected.has(id)) this._selected.delete(id);
    else this._selected.add(id);
    this._updateSelection();
  }
  _updateSelection() {
    const stage = this.shadowRoot.querySelector(".stage");
    if (!stage) return;
    stage.classList.toggle("selecting", !!this._selecting);
    this._layoutGroups();
    const cnt = stage.querySelector(".selbar .cnt");
    if (cnt) cnt.textContent = `Zaznaczono: ${this._selected ? this._selected.size : 0}`;
    for (const { btn, conf } of this._badges.values()) {
      btn.classList.toggle("selected", !!this._selected && this._selected.has(conf.entity));
    }
  }
  _bindDebug(stage) {
    const svg = stage.querySelector("svg");
    const out = document.createElement("div");
    out.className = "debug";
    out.textContent = "debug: kliknij plan";
    stage.appendChild(out);
    svg.addEventListener("click", (e) => {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      out.textContent = `x: ${Math.round(p.x)}, y: ${Math.round(p.y)}`;
      console.info("floorplan-card", out.textContent);
    });
  }
  fireMoreInfo(entityId) {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId } })
    );
  }
  // Opens `content` in a small popover next to `anchor` (bottom sheet on narrow screens).
  // Returns false when the popover for this anchor was already open (it is closed instead).
  openPopup(content, anchor = null) {
    if (this._popup && anchor && this._popup.anchor === anchor) {
      this.closePopup();
      return false;
    }
    this.closePopup();
    const host = document.createElement("div");
    host.className = "fp-popup-host";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${POPUP_STYLE}</style>
      <div class="fp-pop" role="dialog"><div class="fp-arrow"></div><div class="fp-dialog">
        <button class="fp-close" aria-label="Zamknij"><ha-icon icon="mdi:close"></ha-icon></button>
      </div></div>`;
    const pop = root.querySelector(".fp-pop");
    const dialog = root.querySelector(".fp-dialog");
    dialog.appendChild(content);
    root.querySelector(".fp-close").addEventListener("click", () => this.closePopup());
    const onKey = (e) => {
      if (e.key === "Escape") this.closePopup();
    };
    const onDown = (e) => {
      const path = e.composedPath();
      if (path.includes(host) || anchor && path.includes(anchor)) return;
      if (this._roomPicker && path.some((el) => el.classList && el.classList.contains("room") && el.dataset.roomId)) return;
      this.closePopup();
    };
    const place = () => {
      const sheet = window.innerWidth < 600 || !anchor;
      pop.classList.toggle("sheet", sheet);
      if (sheet) return;
      const p = placePopover(
        anchor.getBoundingClientRect(),
        { width: dialog.offsetWidth, height: dialog.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight }
      );
      pop.classList.remove("top", "bottom", "left", "right");
      pop.classList.add(p.side);
      pop.style.left = `${p.left}px`;
      pop.style.top = `${p.top}px`;
      pop.style.setProperty("--arrow", `${p.arrow}px`);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    document.body.appendChild(host);
    place();
    if (ro) ro.observe(dialog);
    this._popup = { host, content, anchor, onKey, onDown, place, ro };
    return true;
  }
  // Rooms of the plan, for popups that work per room.
  get planRooms() {
    return this._plan && this._plan.rooms || [];
  }
  // Lets the open popup pick rooms by clicking them on the plan; `fn(roomId)` or null to stop.
  setRoomPicker(fn) {
    this._roomPicker = fn;
    const stage = this.shadowRoot.querySelector(".stage");
    if (stage) stage.classList.toggle("picking-rooms", !!fn);
  }
  highlightRooms(ids = []) {
    const set = new Set(ids);
    this.shadowRoot.querySelectorAll("path.room").forEach((p) => p.classList.toggle("vac-sel", set.has(p.dataset.roomId)));
  }
  closePopup() {
    const p = this._popup;
    if (!p) return;
    document.removeEventListener("keydown", p.onKey);
    document.removeEventListener("pointerdown", p.onDown, true);
    window.removeEventListener("resize", p.place);
    window.removeEventListener("scroll", p.place, true);
    if (p.ro) p.ro.disconnect();
    p.host.remove();
    this._popup = null;
    if (p.content && typeof p.content.onPopupClose === "function") p.content.onPopupClose();
  }
  connectedCallback() {
    if (this._vb && this._config && this._viewState().mode === "twin") this._applyView();
  }
  disconnectedCallback() {
    if (this._ro) this._ro.disconnect();
    this._disposeTwin();
    this.closePopup();
  }
};
if (!customElements.get("floorplan-card")) {
  console.info(`%c FLOORPLAN-CARD %c ${CARD_VERSION} `, "background:#4fa3ff;color:#fff;font-weight:600", "background:#232a33;color:#fff");
  customElements.define("floorplan-card", FloorplanCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "floorplan-card",
    name: "Floorplan Card",
    description: "Interaktywny plan mieszkania z klikalnymi encjami (Music Assistant, \u015Bwiat\u0142a, \u2026)"
  });
}
