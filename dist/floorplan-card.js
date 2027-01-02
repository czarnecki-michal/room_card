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
  const words2 = String(name).trim().split(/\s+/);
  const out = [[words2.join(" ")]];
  for (let i = 1; i < words2.length; i++) out.push([words2.slice(0, i).join(" "), words2.slice(i).join(" ")]);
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
var KINDS, n, SYMBOL_KINDS, ringsPath;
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
  const rooms2 = plan.rooms.map((r) => `<path class="room" data-room-id="${escapeHtml(r.id)}" d="${roomPath(r)}"/>`).join("");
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
  return `<svg class="plan" xmlns="http://www.w3.org/2000/svg" viewBox="${n2(vb.x)} ${n2(vb.y)} ${n2(vb.w)} ${n2(vb.h)}" preserveAspectRatio="xMidYMid meet">` + (glow.defs ? `<defs>${glow.defs}</defs>` : "") + `<g class="rooms">${rooms2}</g><g class="glows">${glow.circles}</g><g class="furniture">${furniture}</g><g class="walls">${walls}</g><g class="openings">${openings}</g><g class="labels">${labels}</g></svg>`;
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
      tap({ hass, card, conf, stateObj }) {
        if (TOGGLE_DOMAINS.includes(domainOf(conf.entity))) {
          hass.callService("homeassistant", stateObj.state === "on" ? "turn_off" : "turn_on", { entity_id: conf.entity });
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
  if (APPLIANCE_RE.test(String(conf.entity)) && modules.has("appliance")) return modules.get("appliance");
  const domain = String(conf.entity).split(".")[0];
  const byDomain = DOMAIN_MODULES[domain];
  return byDomain && modules.get(byDomain) || defaultModule;
}
var modules, DOMAIN_MODULES, APPLIANCE_RE;
var init_registry = __esm({
  "www/floorplan/modules/registry.js"() {
    init_default();
    modules = /* @__PURE__ */ new Map([["default", defaultModule]]);
    DOMAIN_MODULES = { media_player: "speaker", light: "light", vacuum: "vacuum", climate: "climate", fan: "fan", humidifier: "humidifier", camera: "camera" };
    APPLIANCE_RE = /dishwasher|zmywark|washer|pralk|dryer|suszark|operation_state/i;
  }
});

// www/floorplan/version.js
var CARD_VERSION;
var init_version = __esm({
  "www/floorplan/version.js"() {
    CARD_VERSION = "0.47.2";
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
function roomAt(rooms2, x, y, tol = 60) {
  let best = null;
  let bestD = tol;
  for (const r of rooms2 || []) {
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
function reading(stateObj, attr, digits, defUnit) {
  if (!stateObj) return null;
  const a = stateObj.attributes || {};
  const domain = String(stateObj.entity_id || "").split(".")[0];
  const fromAttr = ["climate", "humidifier", "weather", "fan"].includes(domain);
  const raw = fromAttr ? a[attr] : stateObj.state;
  const v = Number(raw);
  if (raw === null || raw === void 0 || raw === "" || !Number.isFinite(v)) return null;
  const unit = fromAttr ? defUnit : a.unit_of_measurement || defUnit;
  return `${fmtNum(v, digits)}${unit === "%" ? " %" : ` ${unit}`}`;
}
function temperatureText(stateObj) {
  return reading(stateObj, "current_temperature", 1, "\xB0C");
}
function humidityText(stateObj) {
  return reading(stateObj, "current_humidity", 0, "%");
}
function temperatureEntities(states) {
  return Object.values(states || {}).filter((s) => s.entity_id.startsWith("climate.") || s.entity_id.startsWith("sensor.") && s.attributes && s.attributes.device_class === "temperature").map((s) => s.entity_id).sort();
}
function humidityEntities(states) {
  return Object.values(states || {}).filter((s) => s.entity_id.startsWith("sensor.") && s.attributes && s.attributes.device_class === "humidity" || (s.entity_id.startsWith("humidifier.") || s.entity_id.startsWith("climate.")) && s.attributes && typeof s.attributes.current_humidity === "number").map((s) => s.entity_id).sort();
}
function fixPoint(p) {
  if (!p || typeof p !== "object") return p;
  const out = { ...p };
  if (out.y === void 0 && out.true !== void 0) {
    out.y = out.true;
    delete out.true;
  }
  for (const k of ["x", "y", "z"]) {
    if (typeof out[k] === "string" && out[k].trim() !== "" && Number.isFinite(Number(out[k]))) out[k] = Number(out[k]);
  }
  return out;
}
function linkObjectEntities(entities, objects) {
  const linked = (objects || []).filter((o) => o && o.entity && typeof o.x === "number" && typeof o.y === "number");
  if (!linked.length) return entities;
  const out = entities.map((e) => {
    const o = linked.find((l) => l.entity === e.entity);
    return o ? { ...e, x: o.x, y: o.y, object: o.id || o.entity } : e;
  });
  for (const o of linked) {
    if (!out.some((e) => e.entity === o.entity)) out.push({ entity: o.entity, x: o.x, y: o.y, object: o.id || o.entity });
  }
  return out;
}
var fmtNum;
var init_rooms = __esm({
  "www/floorplan/rooms.js"() {
    init_labels();
    fmtNum = (v, digits) => {
      const k = 10 ** digits;
      return String(Math.round(v * k) / k).replace(".", ",");
    };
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
  const R2 = rotation && rotation.length === 9 ? rotation : null;
  const n3 = pos.length / 3;
  const xs = new Float64Array(n3);
  const ys = new Float64Array(n3);
  const zs = new Float64Array(n3);
  for (let i = 0; i < n3; i++) {
    let x = pos[i * 3];
    let y = pos[i * 3 + 1];
    let z = pos[i * 3 + 2];
    if (R2) [x, y, z] = [R2[0] * x + R2[1] * y + R2[2] * z, R2[3] * x + R2[4] * y + R2[5] * z, R2[6] * x + R2[7] * y + R2[8] * z];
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
async function inflateRaw(bytes2) {
  const stream = new Blob([bytes2]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function zipIndex(buffer) {
  if (ZIP_INDEX.has(buffer)) return ZIP_INDEX.get(buffer);
  const index = /* @__PURE__ */ new Map();
  ZIP_INDEX.set(buffer, index);
  const bytes2 = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes2.length < 22) return index;
  let eocd = -1;
  for (let i = bytes2.length - 22; i >= Math.max(0, bytes2.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 101010256) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return index;
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let i = 0; i < count && p + 46 <= bytes2.length; i++) {
    if (view.getUint32(p, true) !== 33639248) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    index.set(decoder.decode(bytes2.subarray(p + 46, p + 46 + nameLen)), { method, compSize, local });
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
    x: r1(num(a, "x")),
    y: r1(num(a, "y")),
    width: r1(num(a, "width")),
    depth: r1(num(a, "depth")),
    height: r1(num(a, "height")),
    elevation: r1(num(a, "elevation")),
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
        x1: r1(x1),
        y1: r1(y1),
        x2: r1(x2),
        y2: r1(y2),
        thickness: r1(thickness),
        height: r1(num(a, "height", wallHeight)),
        arc: a.arcExtent === void 0 ? null : Number(a.arcExtent)
      });
    } else if (tag === "doorOrWindow" && a.visible !== "false") {
      openings.push({
        kind: WINDOW_RE.test(`${a.name || ""} ${a.catalogId || ""}`) ? "window" : "door",
        name: a.name ?? null,
        x: r1(num(a, "x")),
        y: r1(num(a, "y")),
        width: r1(num(a, "width")),
        depth: r1(num(a, "depth")),
        angle: num(a, "angle")
      });
    } else if (FURNITURE_TAGS.has(tag) && a.visible !== "false") {
      furniture.push(furniturePiece(a, tag === "light"));
    }
  }
  const rooms2 = [];
  rawRooms.forEach((rr, i) => {
    const index = i + 1;
    if (rr.pts.length < 3) return;
    const id = rr.a.id || `room-${index}`;
    const [cx, cy] = polygonCentroid(rr.pts);
    rr.pts.forEach(([x, y]) => {
      xs.push(x);
      ys.push(y);
    });
    rooms2.push({
      id,
      index,
      name: names[id] || names[String(index)] || rr.a.name || null,
      points: rr.pts.map(([x, y]) => [r1(x), r1(y)]),
      center: [r1(cx), r1(cy)]
    });
  });
  const bounds = xs.length ? { minX: r1(Math.min(...xs)), minY: r1(Math.min(...ys)), maxX: r1(Math.max(...xs)), maxY: r1(Math.max(...ys)) } : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { version: 1, unit: "cm", wallHeight, bounds, rooms: rooms2, walls, openings, furniture };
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
        const bytes2 = await readZipEntry(buffer, ref.model);
        if (bytes2) {
          shape = modelShape(parseModel(new TextDecoder().decode(bytes2)), {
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
var NOT_SH3D, ZIP_INDEX, ENTITIES, num, r1, WINDOW_RE, FURNITURE_TAGS;
var init_sh3d = __esm({
  "www/floorplan/sh3d.js"() {
    init_model_outline();
    NOT_SH3D = "To nie jest plik Sweet Home 3D (brak Home.xml)";
    ZIP_INDEX = /* @__PURE__ */ new WeakMap();
    ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    num = (a, key, def = 0) => a[key] === void 0 ? def : Number(a[key]);
    r1 = (v) => Math.round(v * 10) / 10;
    WINDOW_RE = /okno|window/i;
    FURNITURE_TAGS = /* @__PURE__ */ new Set(["pieceOfFurniture", "light", "shelfUnit"]);
  }
});

// www/floorplan/model-loader.js
function modelUrl(path) {
  let p = String(path || "").trim().replace(/\\/g, "/");
  if (!p) return null;
  if (/^(https?:|blob:|data:)/i.test(p)) return p;
  p = p.replace(/^\/+/, "").replace(/^(homeassistant|config)\//i, "");
  if (/^(local|hacsfiles|api)\//i.test(p)) return `/${p}`;
  if (/^www\//i.test(p)) return `/local/${p.slice(4)}`;
  return `/local/${p}`;
}
function configModel(config) {
  return config && (config.model || config.twin) || null;
}
function withRoomNames(plan, config) {
  const own = config && config.room_names || {};
  const legacy = new Map((config && config.plan_data && config.plan_data.rooms || []).map((r) => [r.id, r.name]));
  return {
    ...plan,
    rooms: plan.rooms.map((r) => {
      const name = own[r.id] !== void 0 ? own[r.id] : legacy.has(r.id) && legacy.get(r.id) ? legacy.get(r.id) : r.name;
      return { ...r, name: name || null };
    })
  };
}
function fingerprint(buffer) {
  const n3 = buffer.byteLength;
  const words2 = new Uint32Array(buffer, 0, n3 >> 2);
  let h = 2166136261 ^ n3;
  for (let i = 0; i < words2.length; i++) h = Math.imul(h ^ words2[i], 16777619);
  const tail2 = new Uint8Array(buffer, words2.length * 4);
  for (let i = 0; i < tail2.length; i++) h = Math.imul(h ^ tail2[i], 16777619);
  return `${n3}:${(h >>> 0).toString(16)}`;
}
function storage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch (e) {
    return null;
  }
}
function cachedModel(path) {
  const url = modelUrl(path);
  if (!url) return null;
  if (memory.has(url)) return memory.get(url);
  try {
    const store = storage();
    const cached = store && JSON.parse(store.getItem(`floorplan-plan:${url}`) || "null");
    if (cached && cached.v === PLAN_CACHE_VERSION && cached.plan) return { url, buffer: null, plan: cached.plan, sig: cached.sig };
  } catch (e) {
  }
  return null;
}
function loadModel(path, { onProgress } = {}) {
  const url = modelUrl(path);
  if (!url) return Promise.reject(new Error("Brak \u015Bcie\u017Cki do pliku .sh3d"));
  const hit = inflight.get(url);
  if (hit && Date.now() - hit.at < 3e3) return hit.promise;
  const promise = (async () => {
    let res;
    try {
      res = await fetch(url, { cache: "no-cache" });
    } catch (err) {
      throw new Error(`Nie uda\u0142o si\u0119 pobra\u0107 ${url} (${err.message})`);
    }
    if (res.status === 404) {
      throw new Error(`Nie ma pliku ${url}. Wrzu\u0107 go do folderu www (w File editor: homeassistant/www/). Je\u015Bli folder www jest nowy, uruchom Home Assistant ponownie.`);
    }
    if (!res.ok) throw new Error(`Nie uda\u0142o si\u0119 pobra\u0107 ${url} (HTTP ${res.status})`);
    const buffer = await res.arrayBuffer();
    const sig = fingerprint(buffer);
    const store = storage();
    const key = `floorplan-plan:${url}`;
    let plan = null;
    try {
      const cached = store && JSON.parse(store.getItem(key) || "null");
      if (cached && cached.sig === sig && cached.v === PLAN_CACHE_VERSION) plan = cached.plan;
    } catch (e) {
      plan = null;
    }
    if (!plan) {
      plan = await sh3dToPlan(buffer, {}, { shapes: true, onProgress });
      try {
        if (store) store.setItem(key, JSON.stringify({ v: PLAN_CACHE_VERSION, sig, plan }));
      } catch (e) {
      }
    }
    const result = { url, buffer, plan, sig };
    memory.set(url, result);
    return result;
  })();
  inflight.set(url, { at: Date.now(), promise });
  promise.catch(() => inflight.delete(url));
  return promise;
}
var PLAN_CACHE_VERSION, inflight, memory;
var init_model_loader = __esm({
  "www/floorplan/model-loader.js"() {
    init_sh3d();
    PLAN_CACHE_VERSION = 1;
    inflight = /* @__PURE__ */ new Map();
    memory = /* @__PURE__ */ new Map();
  }
});

// www/floorplan/live.js
function onOff(domain, st, on2) {
  if (domain === "climate") {
    if (!on2) return { state: { value: "off", ...SLOW }, ..."hvac_action" in st.attributes ? { hvac_action: { value: "off", with: "state" } } : {} };
    const modes = (st.attributes.hvac_modes || []).filter((m) => m !== "off");
    const mode = modes.includes(lastMode.get(st.entity_id)) ? lastMode.get(st.entity_id) : modes.includes("heat") && !modes.includes("cool") ? "heat" : modes[0];
    return mode ? { state: { value: mode, ok: (s) => s !== "off", ...SLOW }, ..."hvac_action" in st.attributes ? { hvac_action: { value: "idle", with: "state" } } : {} } : null;
  }
  if (domain === "media_player") {
    const off = (s) => MEDIA_OFF.includes(s);
    return { state: { value: on2 ? "on" : "off", ok: (s) => off(s) !== on2, ms: 15e3 } };
  }
  const out = { state: { value: on2 ? "on" : "off", ...SWITCH } };
  if (domain === "light" && on2 && typeof st.attributes.brightness !== "number" && lastBrightness.has(st.entity_id)) {
    out.brightness = { value: lastBrightness.get(st.entity_id), with: "state" };
  }
  return out;
}
function predict(domain, service, data, st) {
  const own = st.entity_id.split(".")[0];
  const isOn = own === "media_player" ? !MEDIA_OFF.includes(st.state) : st.state !== "off";
  if (["turn_on", "turn_off", "toggle"].includes(service) && SWITCHED.includes(own)) {
    const on2 = service === "toggle" ? !isOn : service === "turn_on";
    const out = own === "climate" && on2 && isOn ? null : onOff(own, st, on2);
    if (out && own === "light" && on2) {
      if (data.brightness_pct != null) out.brightness = { value: Math.round(data.brightness_pct * 2.55), tol: 4, ...QUIET };
      if (data.color_temp_kelvin != null) {
        out.color_temp_kelvin = { value: data.color_temp_kelvin, tol: 60, ...QUIET };
        out.rgb_color = { value: null, with: "color_temp_kelvin" };
        out.color_mode = { value: "color_temp", with: "color_temp_kelvin" };
      }
      if (data.rgb_color) {
        out.rgb_color = { value: data.rgb_color, ...QUIET };
        out.color_mode = { value: "rgb", ok: (m) => m !== "color_temp" && m !== "brightness", ...QUIET };
      }
    }
    return out;
  }
  const attr = (field, value, how = QUIET) => value == null ? null : { [field]: { value, ...how } };
  switch (`${domain}.${service}`) {
    case "climate.set_temperature":
      return attr("temperature", data.temperature, { tol: 0.05, near: 1, ...SLOW });
    case "climate.set_hvac_mode":
      return { state: { value: data.hvac_mode, ...SLOW }, ..."hvac_action" in st.attributes ? { hvac_action: { value: data.hvac_mode === "off" ? "off" : "idle", with: "state" } } : {} };
    case "climate.set_preset_mode":
      return attr("preset_mode", data.preset_mode, SLOW);
    case "climate.set_fan_mode":
      return attr("fan_mode", data.fan_mode, SLOW);
    case "climate.set_swing_mode":
      return attr("swing_mode", data.swing_mode, SLOW);
    case "fan.set_percentage":
      return { percentage: { value: data.percentage, tol: 5, ...QUIET }, state: { value: data.percentage > 0 ? "on" : "off", ...SWITCH } };
    case "fan.set_preset_mode":
      return { ...attr("preset_mode", data.preset_mode), state: { value: "on", ...SWITCH } };
    case "fan.oscillate":
      return attr("oscillating", data.oscillating);
    case "humidifier.set_humidity":
      return attr("humidity", data.humidity, { tol: 0.5, near: 5, ...SWITCH });
    case "humidifier.set_mode":
      return attr("mode", data.mode);
    case "select.select_option":
      return attr("state", data.option, { ms: 1e4 });
    case "vacuum.start":
      return { state: { value: "cleaning", ...SLOW } };
    case "vacuum.pause":
      return { state: { value: "paused", ok: (s) => s !== "cleaning", ...SLOW } };
    case "vacuum.stop":
      return ["cleaning", "returning", "paused"].includes(st.state) ? { state: { value: "idle", ok: (s) => s !== "cleaning", ...SLOW } } : null;
    case "vacuum.return_to_base":
      return st.state === "docked" ? null : { state: { value: "returning", ok: (s) => s === "returning" || s === "docked", ...SLOW } };
    case "vacuum.send_command":
      return data.command === "app_segment_clean" ? { state: { value: "cleaning", ...SLOW } } : null;
    case "vacuum.set_fan_speed":
      return attr("fan_speed", data.fan_speed, SLOW);
    case "script.turn_on":
      return { state: { value: "on", ms: 2500 } };
    case "media_player.media_play":
      return play(st);
    case "media_player.media_stop":
      return { state: { value: "idle", ok: (s) => s !== "playing" && s !== "buffering", ...MUSIC } };
    case "media_player.media_seek":
      return {
        media_position: { value: data.seek_position, tol: 3, ...QUIET },
        media_position_updated_at: { value: (/* @__PURE__ */ new Date()).toISOString(), with: "media_position" }
      };
    case "media_player.media_pause":
      return pause(st);
    case "media_player.media_play_pause":
      return st.state === "playing" ? pause(st) : play(st);
    case "media_player.volume_set":
      return attr("volume_level", data.volume_level, { tol: 0.015, ...QUIET });
    case "media_player.volume_mute":
      return attr("is_volume_muted", data.is_volume_muted);
    case "media_player.shuffle_set":
      return attr("shuffle", data.shuffle);
    case "media_player.repeat_set":
      return attr("repeat", data.repeat);
    default:
      return null;
  }
}
function play(st) {
  const out = { state: { value: "playing", ...MUSIC } };
  if (st.state !== "playing" && typeof st.attributes.media_position === "number") {
    out.media_position_updated_at = { value: (/* @__PURE__ */ new Date()).toISOString(), with: "state" };
  }
  return out;
}
function pause(st) {
  const a = st.attributes;
  const out = { state: { value: "paused", ok: (s) => s !== "playing", ...MUSIC } };
  const at = Date.parse(a.media_position_updated_at);
  if (st.state === "playing" && typeof a.media_position === "number" && Number.isFinite(at)) {
    out.media_position = { value: a.media_position + Math.max(0, (Date.now() - at) / 1e3), with: "state" };
    out.media_position_updated_at = { value: (/* @__PURE__ */ new Date()).toISOString(), with: "state" };
  }
  return out;
}
function matches(e, real) {
  const v = read(real, e.field);
  if (e.ok) return e.ok(v, real, e.base);
  if (Array.isArray(e.value)) return JSON.stringify(v) === JSON.stringify(e.value);
  if (e.tol != null) return typeof v === "number" && Math.abs(v - e.value) <= e.tol;
  return v === e.value;
}
function put(real, fields, sent, card) {
  const id = real.entity_id;
  const mine = expected.get(id) || /* @__PURE__ */ new Map();
  const made = [];
  for (const [field, f] of Object.entries(fields)) {
    const prior = mine.get(field);
    const again = !!(prior && prior.sent);
    const e = { ...f, field, sent: sent || again, again, base: prior ? prior.base : real, card, sentAt: Date.now(), until: Date.now() + (f.ms || 0) };
    if (!e.with && !again && matches(e, real) && (e.tol == null || read(real, field) === e.value)) {
      mine.delete(field);
      continue;
    }
    mine.set(field, e);
    made.push(e);
  }
  if (mine.size) expected.set(id, mine);
  else expected.delete(id);
  refresh();
  return made;
}
function answer(e, real, now) {
  const v = read(real, e.field);
  if (plain(v) !== plain(read(e.base, e.field))) e.moved = true;
  if (matches(e, real)) {
    if (!e.seen) e.seen = now;
    if (e.again) return now - e.seen >= holdFor(e) ? "yes" : null;
    return e.tol == null || v === e.value || e.moved ? "yes" : null;
  }
  e.seen = 0;
  if (e.near && e.sent && e.moved && Math.abs(v - e.value) <= e.near) {
    if (e.round !== v) {
      e.round = v;
      e.roundAt = now;
    }
    return now - Math.max(e.roundAt, e.sentAt) >= roundedFor(e) ? "yes" : null;
  }
  e.round = void 0;
  return null;
}
function settle(id, real, now = Date.now()) {
  const mine = expected.get(id);
  if (!mine) return;
  let changed = false;
  for (const [field, e] of mine) {
    if (e.with) continue;
    const lost = gone(real);
    const done = lost || answer(e, real, now) === "yes";
    if (!done && (now < e.until || hidden())) continue;
    mine.delete(field);
    changed = true;
    if (!done && !e.seen && e.tell) tell(e.card, `${real.attributes.friendly_name || id}: urz\u0105dzenie nie potwierdzi\u0142o zmiany`);
  }
  for (const [field, e] of mine) if (e.with && !mine.has(e.with)) {
    mine.delete(field);
    changed = true;
  }
  if (!mine.size) expected.delete(id);
  if (changed) refresh();
  else schedule();
}
function tell(card, message) {
  if (card && card.isConnected) card.dispatchEvent(new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true }));
}
function waiting(id, field) {
  const mine = expected.get(id);
  if (!mine) return false;
  const open = (e) => !!e && !e.seen;
  return field ? open(mine.get(field)) : [...mine.values()].some((e) => e.tell && e.field[0] !== "#" && open(e));
}
function track(hass, card, watch, what, ms = 2e4) {
  const real = (latest || hass).states[watch];
  if (gone(real)) return () => {
  };
  return expect(hass, card, watch, { "#sent": { value: what, ok: (v, now, base) => now.state !== base.state, ms, tell: true } });
}
function sending(watch) {
  const e = expected.has(watch) && expected.get(watch).get("#sent");
  return e ? e.value : null;
}
function expect(hass, card, id, fields) {
  const real = (latest || hass).states[id];
  if (gone(real)) return () => {
  };
  const made = put(real, fields, true, card);
  return () => {
    drop(id, (e) => made.includes(e));
  };
}
function drop(id, test) {
  const mine = expected.get(id);
  if (!mine) return;
  let any = false;
  for (const [field, e] of mine) if (test(e) || e.with && !mine.has(e.with)) {
    mine.delete(field);
    any = true;
  }
  if (!mine.size) expected.delete(id);
  if (any) refresh();
}
function patched(id, real) {
  const mine = expected.get(id);
  if (!mine) return real;
  const c = shown.get(id);
  if (c && c.real === real && c.version === version) return c.obj;
  const obj = { ...real, attributes: { ...real.attributes } };
  for (const e of mine.values()) {
    if (e.field[0] === "#") continue;
    if (e.field === "state") obj.state = e.value;
    else obj.attributes[e.field] = e.value;
  }
  shown.set(id, { real, version, obj });
  return obj;
}
function live(hass, card) {
  const raw = raws.get(hass) || hass;
  if (!raw || !raw.states) return hass;
  if (card) cards.add(card);
  if (raw === hass) latest = raw;
  for (const id of [...expected.keys()]) settle(id, latest.states[id]);
  const out = Object.create(raw);
  let states = raw.states;
  if (expected.size) {
    states = { ...raw.states };
    for (const id of expected.keys()) if (states[id]) states[id] = patched(id, states[id]);
  }
  out.states = states;
  out.callService = (domain, service, data = {}, target, ...rest) => {
    const made = [];
    const all = [].concat(target && target.entity_id || data && data.entity_id || []);
    for (const id of all) {
      flush(id, service === "turn_off" || data && data.hvac_mode === "off");
      if (["play_media", "media_play", "media_play_pause"].includes(service)) drop(id, (e) => e.field === "media_title" || e.field === "state" && e.value === "idle");
    }
    for (const id of all) {
      const real = latest.states[id];
      if (gone(real)) continue;
      const before = patched(id, real);
      if (before.state === "on" && typeof before.attributes.brightness === "number") lastBrightness.set(id, before.attributes.brightness);
      if (id.startsWith("climate.") && before.state !== "off") lastMode.set(id, before.state);
      const fields = predict(domain, service, data || {}, before);
      if (fields) made.push([id, put(real, fields, true, card)]);
    }
    const undo = () => {
      for (const [id, list] of made) drop(id, (e) => list.includes(e));
    };
    let p;
    try {
      p = latest.callService(domain, service, data, target, ...rest);
    } catch (err) {
      undo();
      throw err;
    }
    if (made.length) Promise.resolve(p).catch(undo);
    return p;
  };
  raws.set(out, raw);
  return out;
}
function setSoon(hass, card, entity, field, value, send, ms = 600) {
  const real = (latest || hass).states[entity];
  if (gone(real)) return;
  put(real, { [field]: { value, tol: 0.05, ...SLOW } }, false, card);
  const key = `${entity}|${field}`;
  if (sends.has(key)) clearTimeout(sends.get(key).timer);
  const fire = () => {
    if (!sends.has(key)) return;
    clearTimeout(sends.get(key).timer);
    sends.delete(key);
    send(value);
  };
  sends.set(key, { entity, field, fire, timer: setTimeout(fire, ms) });
}
function flush(entity, off) {
  for (const [key, w] of [...sends]) {
    if (w.entity !== entity) continue;
    if (!off) {
      w.fire();
      continue;
    }
    clearTimeout(w.timer);
    sends.delete(key);
    drop(entity, (e) => e.field === w.field);
  }
}
function overdue(planned) {
  if (![...cards].some((c) => c.isConnected)) expected.clear();
  if (Date.now() - planned > 3e3) return awake();
  refresh();
}
function awake() {
  const until = Date.now() + 5e3;
  for (const m of expected.values()) for (const e of m.values()) e.until = Math.max(e.until, until);
  if (expected.size) refresh();
}
function schedule() {
  clearTimeout(timer);
  if (hidden()) return;
  const due = (e) => Math.min(
    e.until,
    e.seen && e.again ? e.seen + holdFor(e) : Infinity,
    e.round !== void 0 ? Math.max(e.roundAt, e.sentAt) + roundedFor(e) : Infinity
  );
  const next = Math.min(...[...expected.values()].flatMap((m) => [...m.values()].filter((e) => !e.with).map(due)));
  if (Number.isFinite(next)) timer = setTimeout(() => overdue(next), Math.max(50, next - Date.now() + 20));
}
function refresh() {
  version += 1;
  schedule();
  if (notifying) return;
  notifying = true;
  queueMicrotask(() => {
    notifying = false;
    for (const card of [...cards]) {
      if (card.isConnected) card.hass = latest;
      else cards.delete(card);
    }
  });
}
var expected, cards, latest, raws, shown, lastBrightness, lastMode, version, notifying, timer, QUIET, SWITCH, SLOW, gone, hidden, plain, MUSIC, read, MEDIA_OFF, SWITCHED, holdFor, roundedFor, actual, sends;
var init_live = __esm({
  "www/floorplan/live.js"() {
    expected = /* @__PURE__ */ new Map();
    cards = /* @__PURE__ */ new Set();
    latest = null;
    raws = /* @__PURE__ */ new WeakMap();
    shown = /* @__PURE__ */ new Map();
    lastBrightness = /* @__PURE__ */ new Map();
    lastMode = /* @__PURE__ */ new Map();
    version = 0;
    notifying = false;
    timer = null;
    QUIET = { ms: 1e4 };
    SWITCH = { ms: 1e4, tell: true };
    SLOW = { ms: 3e4, tell: true };
    gone = (st) => !st || st.state === "unavailable";
    hidden = () => typeof document !== "undefined" && document.hidden;
    plain = (v) => Array.isArray(v) ? JSON.stringify(v) : v;
    MUSIC = { ms: 15e3, tell: true };
    read = (st, field) => field === "state" ? st.state : st.attributes[field];
    MEDIA_OFF = ["off", "idle", "standby"];
    SWITCHED = ["light", "switch", "fan", "humidifier", "input_boolean", "climate", "media_player"];
    holdFor = (e) => e.moved ? 1500 : 5e3;
    roundedFor = (e) => e.again ? 6e3 : 3e3;
    actual = (hass, id) => (latest || hass).states[id];
    sends = /* @__PURE__ */ new Map();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) awake();
      });
      document.addEventListener("resume", awake);
    }
  }
});

// www/floorplan/paint.js
function paint(root, html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  sync(root, t.content);
}
function on(el, type, fn) {
  el[`on${type}`] = fn;
}
function holdRange(input, free) {
  if (input._range) {
    input._range.free = free;
    return;
  }
  const own = { free };
  input._range = own;
  let timer3 = null;
  let down = false;
  const hold = (v) => {
    input._held = v;
    if (input.parentElement) input.parentElement._held = v;
  };
  const letGo = (ms) => {
    down = false;
    clearTimeout(timer3);
    timer3 = setTimeout(() => {
      if (input._held) {
        hold(false);
        own.free();
      }
    }, ms);
  };
  input.addEventListener("pointerdown", () => {
    down = true;
    clearTimeout(timer3);
    hold(true);
  });
  input.addEventListener("input", () => {
    hold(true);
    if (!down) letGo(1500);
  });
  for (const t of ["pointerup", "touchend"]) input.addEventListener(t, () => letGo(80));
  input.addEventListener("pointercancel", () => letGo(1500));
  input.addEventListener("change", () => {
    down = false;
    clearTimeout(timer3);
    hold(false);
  });
}
function sync(old, next) {
  const want = [...next.childNodes];
  const have = [...old.childNodes].filter((n3) => !(n3.dataset && "card" in n3.dataset));
  want.forEach((n3, i) => {
    const o = have[i];
    if (!o) old.insertBefore(n3, have.length ? have[have.length - 1].nextSibling : old.firstChild) && have.push(n3);
    else if (o.nodeType !== n3.nodeType || o.nodeName !== n3.nodeName) {
      o.replaceWith(n3);
      have[i] = n3;
    } else if (n3.nodeType !== 1) {
      if (o.data !== n3.data) o.data = n3.data;
    } else same(o, n3);
  });
  have.slice(want.length).forEach((o) => o.remove());
}
function same(o, n3) {
  if (o._held) return;
  const custom = o.localName.includes("-");
  for (const a of [...o.attributes]) if (!n3.hasAttribute(a.name) && !(custom && a.name === "style")) o.removeAttribute(a.name);
  for (const a of n3.attributes) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
  o.onclick = null;
  if (o.localName === "input" && n3.hasAttribute("value")) o.value = n3.getAttribute("value");
  if (custom && !n3.childNodes.length) return;
  sync(o, n3);
}
var init_paint = __esm({
  "www/floorplan/paint.js"() {
  }
});

// www/floorplan/modules/popup-style.js
var BASE_STYLE;
var init_popup_style = __esm({
  "www/floorplan/modules/popup-style.js"() {
    BASE_STYLE = `
  button { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  /* Sent, the device has not confirmed yet. */
  .wait { animation: wait 1.1s ease-in-out .5s infinite alternate; }
  @keyframes wait { to { opacity:.45; } }
  @media (prefers-reduced-motion: reduce) { .wait { animation:none; } }
  :host { display:block; color: var(--primary-text-color, #e6e9ee); }
  .head { display:flex; align-items:center; gap:10px; margin-right:36px; }
  .head h2 { flex:1; margin:0; font-size:1rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sub { font-size:.8rem; opacity:.65; font-weight:400; }
  .label { font-size:.72rem; text-transform:uppercase; letter-spacing:.08em; opacity:.6; margin:14px 0 6px; }
  .btns { display:grid; grid-template-columns: repeat(auto-fit, minmax(68px, 1fr)); gap:8px; }
  .btns button, .chips button { font:inherit; color:inherit; border:0; cursor:pointer; border-radius:12px;
         background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 7%, transparent); padding:10px 4px 8px; display:flex; flex-direction:column; align-items:center;
         gap:4px; font-size:.75rem; }
  .btns button:hover, .chips button:hover { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 12%, transparent); }
  .btns button.primary { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .chips { display:flex; flex-wrap:wrap; gap:6px; }
  .chips button { flex-direction:row; min-height:36px; box-sizing:border-box; padding:6px 13px; border-radius:16px; font-size:.8rem; }
  .power { width:48px; height:28px; border-radius:14px; border:0; cursor:pointer; position:relative; flex:none;
           background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 15%, transparent); transition: background .2s; padding:0; }
  .power::after { content:''; position:absolute; top:3px; left:3px; width:22px; height:22px; border-radius:50%;
                  background:#fff; transition: transform .2s; }
  .power::before { content:''; position:absolute; inset:-8px -4px; } /* easier to hit */
  .btns button:disabled, .chips button:disabled, .power:disabled, .set button:disabled { opacity:.4; cursor:default; }
  .btns button.sent, .chips button.sent { opacity:1; }
  input[type=range] { height:40px; }
  .power.on { background: var(--accent, var(--primary-color, #4fa3ff)); }
  .power.on::after { transform: translateX(20px); }
  .chips button.on { background: var(--accent, var(--primary-color, #4fa3ff)); color:var(--home-on-accent, #fff); }
`;
  }
});

// www/floorplan/modules/hero.js
function heroHtml(ring, facts = []) {
  const v = ring.value === null || ring.value === void 0 ? 0 : Math.max(0, Math.min(1, ring.value));
  const fx = ring.fx ? `<div class="fx ${ring.fx === "bubbles" ? "bubbles" : ring.fx === "drops" ? "drops" : ring.fx === "snow" ? "snow" : ""}">${"<i></i>".repeat(5)}</div>` : "";
  const water = typeof ring.water === "number" ? `<div class="water" style="--lvl:${Math.round(Math.max(0, Math.min(1, ring.water)) * 100)}%"><i></i></div>` : "";
  return `<div class="hero">
    <div class="ring ${ring.live ? "live" : ""}" style="--ring:${escapeHtml(ring.color || "#4fa3ff")}">
      ${water}${fx}${ring.sweep ? '<div class="sweep"></div>' : ""}
      <svg viewBox="0 0 112 112"><circle class="track" cx="56" cy="56" r="${R}"/>
        <circle class="val" cx="56" cy="56" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - v)).toFixed(1)}"/></svg>
      <div class="mid">${ring.icon ? `<ha-icon icon="${escapeHtml(ring.icon)}"></ha-icon>` : ""}
        <div class="big">${escapeHtml(ring.big ?? "\u2013")}${ring.unit ? `<small>${escapeHtml(ring.unit)}</small>` : ""}</div>
        ${ring.caption ? `<div class="cap">${escapeHtml(ring.caption)}</div>` : ""}</div>
    </div>
    <div class="facts">${facts.filter(Boolean).map((f) => `<div class="fact ${f.warn ? "warn" : ""}">
      <ha-icon icon="${escapeHtml(f.icon || "mdi:information-outline")}"></ha-icon><span>${escapeHtml(f.name)}</span>
      ${f.value === void 0 || f.value === null ? "" : `<b>${escapeHtml(f.value)}</b>`}</div>`).join("")}</div>
  </div>`;
}
function pmColor(pm) {
  if (pm === null || pm === void 0 || Number.isNaN(pm)) return "#94a3b8";
  if (pm <= 12) return "#4ade80";
  if (pm <= 35) return "#facc15";
  if (pm <= 55) return "#fb923c";
  return "#f87171";
}
function pmLabel(pm) {
  if (pm === null || pm === void 0 || Number.isNaN(pm)) return "";
  if (pm <= 12) return "\u015Awietne";
  if (pm <= 35) return "Dobre";
  if (pm <= 55) return "\u015Arednie";
  return "Z\u0142e";
}
function humidityColor(h) {
  if (h === null || h === void 0) return "#94a3b8";
  if (h < 30) return "#fb923c";
  if (h <= 60) return "#38bdf8";
  return "#6366f1";
}
function batteryColor(b) {
  if (b === null || b === void 0) return "#94a3b8";
  if (b < 20) return "#f87171";
  if (b < 50) return "#facc15";
  return "#4ade80";
}
var HERO_STYLE, R, C;
var init_hero = __esm({
  "www/floorplan/modules/hero.js"() {
    init_plan_render();
    HERO_STYLE = `
  .hero { display:flex; align-items:center; gap:16px; margin:12px 0 4px; }
  .ring { position:relative; width:112px; height:112px; flex:none; }
  .ring svg { width:100%; height:100%; transform: rotate(-90deg); overflow:visible; }
  .ring .track { fill:none; stroke: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 8%, transparent); stroke-width:9; }
  .ring .val { fill:none; stroke: var(--ring, #4fa3ff); stroke-width:9; stroke-linecap:round;
               transition: stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1), stroke .6s ease; }
  .ring .mid { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center;
               text-align:center; line-height:1.05; }
  .ring .mid ha-icon { --mdc-icon-size:22px; color: var(--ring, #4fa3ff); margin-bottom:2px; }
  .ring .big { font-size:1.55rem; font-weight:600; letter-spacing:-.02em; }
  .ring .big small { font-size:.7rem; font-weight:500; opacity:.7; margin-left:1px; }
  .ring .cap { font-size:.62rem; text-transform:uppercase; letter-spacing:.08em; opacity:.6; margin-top:2px; }
  .facts { flex:1; min-width:0; display:flex; flex-direction:column; gap:6px; }
  .fact { display:flex; align-items:center; gap:8px; font-size:.82rem; min-width:0; }
  .fact ha-icon { --mdc-icon-size:16px; opacity:.7; flex:none; }
  .fact span { opacity:.7; flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .fact b { font-weight:600; white-space:nowrap; }
  .fact.warn { color: color-mix(in srgb, #d98a2b 60%, var(--primary-text-color, #e6e9ee)); }
  .fact.warn span { opacity:1; }
  /* Particles: air rising (purifier), bubbles (dishwasher), drops (humidifier). */
  .fx { position:absolute; inset:14px; border-radius:50%; overflow:hidden; pointer-events:none; }
  .fx i { position:absolute; bottom:-8px; width:5px; height:5px; border-radius:50%; background: var(--ring, #4fa3ff);
          opacity:0; animation: hero-rise 2.8s linear infinite; }
  .fx.bubbles i { width:8px; height:8px; background:none; border:1.5px solid var(--ring, #4fa3ff); }
  .fx.drops i { width:4px; height:7px; border-radius:50% 50% 50% 50% / 60% 60% 40% 40%; }
  .fx.snow i { top:-8px; bottom:auto; width:6px; height:6px; background: color-mix(in srgb, var(--ring, #4fa3ff) 55%, #e0f2fe);
               animation-name: hero-fall; animation-duration:3.2s; }
  @keyframes hero-fall { 0% { transform: translate(0, 0) scale(.6); opacity:0; } 20% { opacity:.85; }
                         100% { transform: translate(8px, 96px) scale(1); opacity:0; } }
  .fx i:nth-child(1) { left:22%; animation-delay:0s; }
  .fx i:nth-child(2) { left:42%; animation-delay:.7s; }
  .fx i:nth-child(3) { left:62%; animation-delay:1.4s; }
  .fx i:nth-child(4) { left:78%; animation-delay:2.1s; }
  .fx i:nth-child(5) { left:32%; animation-delay:1.05s; }
  @keyframes hero-rise { 0% { transform: translateY(0) scale(.6); opacity:0; } 20% { opacity:.7; }
                         100% { transform: translateY(-96px) scale(1.1); opacity:0; } }
  /* Water level: a wave filling the ring from below. */
  .water { position:absolute; inset:14px; border-radius:50%; overflow:hidden; pointer-events:none; }
  .water i { position:absolute; left:-50%; width:200%; height:200%; top: calc(100% - var(--lvl, 0%));
             background: rgba(56,189,248,.22); border-radius:40%; animation: hero-wave 6s linear infinite; }
  @keyframes hero-wave { to { transform: rotate(360deg); } }
  /* Robot sweeping: a comet circling the ring. */
  .sweep { position:absolute; inset:0; border-radius:50%; pointer-events:none;
           background: conic-gradient(from 0deg, transparent 0 80%, var(--ring, #4fa3ff) 100%);
           -webkit-mask: radial-gradient(circle, transparent 46px, #000 47px, #000 55px, transparent 56px);
           mask: radial-gradient(circle, transparent 46px, #000 47px, #000 55px, transparent 56px);
           animation: hero-spin 1.6s linear infinite; opacity:.8; }
  @keyframes hero-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .fx i, .water i, .sweep { animation:none; } }
`;
    R = 48;
    C = 2 * Math.PI * R;
  }
});

// www/floorplan/modules/device.js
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
  const out = { sensors: [], switches: [], selects: [], buttons: [] };
  if (!hass) return out;
  const reg = hass.entities || {};
  const mine = reg[entityId];
  const ids2 = new Set(extra || []);
  if (mine && mine.device_id) {
    for (const [id, e] of Object.entries(reg)) {
      if (id !== entityId && e.device_id === mine.device_id && !e.hidden) ids2.add(id);
    }
  }
  const devName = deviceName(hass, entityId);
  const diag = (id) => reg[id] && reg[id].entity_category === "diagnostic" ? 1 : 0;
  for (const id of [...ids2].sort((a, b) => diag(a) - diag(b) || a.localeCompare(b))) {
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
    } else if (domain === "button") {
      out.buttons.push({ id, name });
    }
  }
  return out;
}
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
  root.querySelectorAll("button[data-switch]").forEach((b) => on(b, "click", () => call("switch", b.classList.contains("on") ? "turn_off" : "turn_on", { entity_id: b.dataset.switch })));
  root.querySelectorAll("button[data-select]").forEach((b) => on(b, "click", () => call("select", "select_option", { entity_id: b.dataset.select, option: b.dataset.option })));
}
var SENSOR_ICONS, OPTION_NAMES, optionName, findSensor, fmtValue, SIBLING_STYLE;
var init_device = __esm({
  "www/floorplan/modules/device.js"() {
    init_plan_render();
    init_paint();
    SENSOR_ICONS = {
      pm25: "mdi:blur",
      pm10: "mdi:blur-linear",
      aqi: "mdi:air-filter",
      humidity: "mdi:water-percent",
      temperature: "mdi:thermometer",
      carbon_dioxide: "mdi:molecule-co2",
      volatile_organic_compounds: "mdi:chemical-weapon"
    };
    OPTION_NAMES = { bright: "Jasno", dim: "Przygaszone", off: "Wy\u0142.", on: "W\u0142.", low: "Niski", medium: "\u015Aredni", high: "Wysoki", auto: "Auto" };
    optionName = (o) => OPTION_NAMES[String(o).toLowerCase()] || o;
    findSensor = (sib, deviceClass) => sib.sensors.find((x) => x.deviceClass === deviceClass) || null;
    fmtValue = (s) => {
      const n3 = Number(s.value);
      const v = Number.isFinite(n3) && s.value !== "" ? String(Math.round(n3 * 10) / 10) : s.value;
      return `${escapeHtml(v)}${s.unit ? `<small>${s.unit === "%" ? "" : " "}${escapeHtml(s.unit)}</small>` : ""}`;
    };
    SIBLING_STYLE = `
  .tiles { display:grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap:8px; }
  .tile { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 5%, transparent); border-radius:12px; padding:8px 10px; min-width:0; }
  .tile .v { font-size:1.05rem; font-weight:500; white-space:nowrap; }
  .tile .v small { font-size:.72rem; opacity:.7; font-weight:400; }
  .tile .n { font-size:.72rem; opacity:.6; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:flex; gap:4px; align-items:center; }
  .tile .n ha-icon { --mdc-icon-size:14px; }
  .opts { display:flex; flex-direction:column; gap:6px; }
  .opt { min-height:38px; display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:.85rem; }
  .opt .power { transform: scale(.8); transform-origin: right center; }
  .sel { margin-top:4px; }
  .sel .nm { font-size:.8rem; opacity:.75; margin-bottom:4px; }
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
  for (const same2 of passes) {
    for (const x of rest) {
      if (match.has(x.segment)) continue;
      const room = planRooms.find((r) => !taken.has(r.id) && r.name && same2(normName(r.name), normName(x.name)));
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
  let timer3;
  const timeout = new Promise((_, reject) => {
    timer3 = setTimeout(() => reject(new Error(`brak odpowiedzi po ${Math.round(timeoutMs / 1e3)} s`)), timeoutMs);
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
    clearTimeout(timer3);
  }
  return parseMaps(res && res.response, entity);
}
var STATUS, FAN_SPEEDS, fanSpeedName, normName, vacuumModule, STYLE5;
var init_vacuum = __esm({
  "www/floorplan/modules/vacuum.js"() {
    init_registry();
    init_plan_render();
    init_paint();
    init_live();
    init_popup_style();
    init_hero();
    init_device();
    STATUS = {
      cleaning: "Sprz\u0105ta",
      docked: "W stacji",
      returning: "Wraca do stacji",
      paused: "Pauza",
      idle: "Bezczynny",
      error: "B\u0142\u0105d",
      unavailable: "Niedost\u0119pny"
    };
    FAN_SPEEDS = {
      off: "Wy\u0142.",
      quiet: "Cicha",
      silent: "Cicha",
      gentle: "Delikatna",
      balanced: "Zr\xF3wnowa\u017Cona",
      standard: "Standard",
      medium: "\u015Arednia",
      turbo: "Turbo",
      strong: "Mocna",
      max: "Max",
      max_plus: "Max+",
      "max+": "Max+",
      custom: "W\u0142asna",
      smart_mode: "Smart",
      auto: "Auto",
      mopping: "Mopowanie"
    };
    fanSpeedName = (f) => FAN_SPEEDS[String(f).toLowerCase()] || String(f).charAt(0).toUpperCase() + String(f).slice(1);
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
    STYLE5 = BASE_STYLE + HERO_STYLE + `
  .bat { display:flex; align-items:center; gap:6px; font-size:.8rem; opacity:.8; }
  .bat .bar { width:28px; height:12px; border:1.5px solid currentColor; border-radius:3px; position:relative; }
  .bat .bar i { position:absolute; left:1px; top:1px; bottom:1px; background:#4ade80; border-radius:1px; }
  .bat .bar.low i { background:#f87171; }
  .hint { font-size:.75rem; opacity:.55; margin:-2px 0 8px; }
  .rooms-row { display:flex; gap:8px; margin-top:10px; align-items:center; }
  .rooms-row .go { flex:1; font:inherit; border:0; border-radius:12px; padding:10px; cursor:pointer;
                   background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); font-size:.85rem; }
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
          const rooms2 = this._rooms();
          if (this._segments === null && !rooms2.length) return '<div class="label">Sprz\u0105taj pokoje</div><div class="msg">\u0141adowanie pokoi\u2026</div>';
          if (!rooms2.length) {
            const why = this._segError ? `Nie uda\u0142o si\u0119 pobra\u0107 pokoi z odkurzacza (roborock.get_maps: ${escapeHtml(this._segError)}).` : "Odkurzacz nie zwr\xF3ci\u0142 \u017Cadnych pokoi \u2013 czy mapa w aplikacji Roborock ma podzielone pokoje?";
            return `<div class="label">Sprz\u0105taj pokoje</div><div class="msg rooms-msg">${why}
          Mo\u017Cesz przypisa\u0107 pokoje r\u0119cznie w edytorze karty: wiersz odkurzacza \u2192 \u201EPokoje do sprz\u0105tania\u201D.</div>`;
          }
          const n3 = this._sel.size;
          return `<div class="label">Sprz\u0105taj pokoje</div>
        <div class="hint">Kliknij pokoje tutaj albo na planie.</div>
        <div class="chips rooms">${rooms2.map((r) => `<button data-seg="${r.segment}" class="${this._sel.has(r.segment) ? "on" : ""}">${escapeHtml(r.name)}</button>`).join("")}</div>
        <div class="rooms-row">
          <div class="chips"><button class="rep ${this._repeat > 1 ? "on" : ""}" title="Dwa przej\u015Bcia">2\xD7</button></div>
          <button class="go" ${n3 && (this._hass.states[this.conf.entity] || {}).state !== "unavailable" ? "" : "disabled"}>${n3 ? `Sprz\u0105taj zaznaczone (${n3})` : "Zaznacz pokoje"}</button>
        </div>`;
        }
        _render() {
          const st = this._hass.states[this.conf.entity];
          const info = vacuumInfo(st);
          const wait = waiting(this.conf.entity, "state");
          const off = !st || st.state === "unavailable";
          const sib = deviceSiblings(this._hass, this.conf.entity, this.conf.related);
          const pick = (re) => sib.sensors.find((x) => re.test(x.id) && x.value !== "" && !/unknown|unavailable/.test(x.value)) || null;
          const area = pick(/cleaning_area$/);
          const time = pick(/cleaning_time$/);
          const key = JSON.stringify([info, wait, off, area && area.value, time && time.value]);
          if (key === this._key) return;
          const rooms2 = this._rooms();
          if (this.card && this.card.highlightRooms) {
            this.card.highlightRooms(rooms2.filter((r) => this._sel.has(r.segment) && r.roomId).map((r) => r.roomId));
          }
          this._key = key;
          const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
          const b = (svc, icon, label, primary = false) => `<button data-svc="${svc}" ${off ? "disabled" : ""} class="${primary ? "primary" : ""}"><ha-icon icon="${icon}"></ha-icon>${label}</button>`;
          const fmt3 = (s) => `${Math.round(Number(s.value) * 10) / 10 || s.value}${s.unit ? ` ${s.unit}` : ""}`;
          const ring = {
            value: (info.battery ?? 0) / 100,
            big: info.battery === null ? "\u2013" : String(info.battery),
            unit: info.battery === null ? "" : "%",
            caption: "bateria",
            color: batteryColor(info.battery),
            live: info.cleaning,
            sweep: info.cleaning,
            icon: info.cleaning ? "mdi:robot-vacuum-variant" : "mdi:robot-vacuum"
          };
          const facts = [
            { icon: info.docked ? "mdi:home-lightning-bolt-outline" : "mdi:information-outline", name: "Stan", value: info.status },
            info.fanSpeed ? { icon: "mdi:fan", name: "Moc", value: fanSpeedName(info.fanSpeed) } : null,
            area ? { icon: "mdi:texture-box", name: "Powierzchnia", value: fmt3(area) } : null,
            time ? { icon: "mdi:timer-outline", name: "Czas", value: fmt3(time) } : null
          ];
          paint(this.shadowRoot, `<style>${STYLE5}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub status">${escapeHtml(info.status)}${wait ? " \xB7 wys\u0142ano\u2026" : ""}</div></h2></div>
        ${heroHtml(ring, facts)}
        <div class="label">Sterowanie</div>
        <div class="btns">
          ${info.cleaning ? b("pause", "mdi:pause", "Pauza", true) : b("start", "mdi:play", "Start", true)}
          ${b("stop", "mdi:stop", "Stop")}
          ${b("return_to_base", "mdi:home-import-outline", "Do stacji")}
          ${b("locate", "mdi:map-marker-radius", this._located ? "Wys\u0142ano" : "Zlokalizuj")}
        </div>
        ${info.fanSpeeds.length ? `<div class="label">Moc ssania</div><div class="chips">${info.fanSpeeds.map((f) => `<button data-fan="${escapeHtml(f)}" class="${f === info.fanSpeed ? "on" : ""}">${escapeHtml(fanSpeedName(f))}</button>`).join("")}</div>` : ""}
        ${this._roomsHtml()}`);
          this.shadowRoot.querySelectorAll("button[data-svc]").forEach((btn) => on(btn, "click", () => {
            this._call(btn.dataset.svc);
            if (btn.dataset.svc !== "locate") return;
            const show = (v) => {
              this._located = v;
              this._key = null;
              this._render();
            };
            show(true);
            clearTimeout(this._locTimer);
            this._locTimer = setTimeout(() => show(false), 3e3);
          }));
          this.shadowRoot.querySelectorAll("button[data-seg]").forEach((btn) => on(btn, "click", () => this._toggle(Number(btn.dataset.seg))));
          const rep = this.shadowRoot.querySelector(".rep");
          if (rep) on(rep, "click", () => {
            this._repeat = this._repeat > 1 ? 1 : 2;
            this._key = null;
            this._render();
          });
          const go = this.shadowRoot.querySelector(".go");
          if (go) on(go, "click", () => {
            const segs = rooms2.filter((r) => this._sel.has(r.segment)).map((r) => r.segment);
            const [d, svc, data] = segmentCleanCall(this.conf.entity, segs, this._repeat);
            Promise.resolve(this._hass.callService(d, svc, data)).catch((err) => console.warn("floorplan-card: segment clean failed", err));
            this._sel.clear();
            this._key = null;
            this._render();
          });
          this.shadowRoot.querySelectorAll("button[data-fan]").forEach((btn) => on(btn, "click", () => this._call("set_fan_speed", { fan_speed: btn.dataset.fan })));
        }
      }
      customElements.define("floorplan-vacuum-popup", FloorplanVacuumPopup);
    }
  }
});

// www/floorplan/sh3d-compress.js
function crc32(bytes2) {
  let c = 4294967295;
  for (let i = 0; i < bytes2.length; i++) c = CRC_TABLE[(c ^ bytes2[i]) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
async function deflateRaw(bytes2) {
  const stream = new Blob([bytes2]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function compressSh3d(buffer, { onProgress } = {}) {
  const names = [...zipIndex(buffer).keys()];
  if (!names.includes("Home.xml") && !names.includes("Home")) throw new Error("To nie jest plik Sweet Home 3D (brak Home.xml)");
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    if (onProgress) onProgress(i + 1, names.length);
    const data = await readZipEntry(buffer, name);
    const packed = await deflateRaw(data);
    const store = packed.length >= data.length;
    const body = store ? data : packed;
    const nameBytes = enc.encode(name);
    const crc = crc32(data);
    const header = (sig, extraCentral) => {
      const h = new DataView(new ArrayBuffer(extraCentral ? 46 : 30));
      let p = 0;
      const u16 = (v) => {
        h.setUint16(p, v, true);
        p += 2;
      };
      const u32 = (v) => {
        h.setUint32(p, v >>> 0, true);
        p += 4;
      };
      u32(sig);
      if (extraCentral) u16(20);
      u16(20);
      u16(2048);
      u16(store ? 0 : 8);
      u16(0);
      u16(33);
      u32(crc);
      u32(body.length);
      u32(data.length);
      u16(nameBytes.length);
      u16(0);
      if (extraCentral) {
        u16(0);
        u16(0);
        u16(0);
        u32(0);
        u32(offset);
      }
      return new Uint8Array(h.buffer);
    };
    const local = header(67324752, false);
    central.push(header(33639248, true), nameBytes);
    parts.push(local, nameBytes, body);
    offset += local.length + nameBytes.length + body.length;
  }
  const cdSize = central.reduce((n3, b) => n3 + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 101010256, true);
  end.setUint16(8, names.length, true);
  end.setUint16(10, names.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const blob = new Blob([...parts, ...central, new Uint8Array(end.buffer)]);
  return blob.arrayBuffer();
}
var CRC_TABLE;
var init_sh3d_compress = __esm({
  "www/floorplan/sh3d-compress.js"() {
    init_sh3d();
    CRC_TABLE = (() => {
      const t = new Uint32Array(256);
      for (let n3 = 0; n3 < 256; n3++) {
        let c = n3;
        for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
        t[n3] = c >>> 0;
      }
      return t;
    })();
  }
});

// www/floorplan/floorplan-card-editor.js
var floorplan_card_editor_exports = {};
__export(floorplan_card_editor_exports, {
  addEntity: () => addEntity,
  addObject: () => addObject,
  moveEntity: () => moveEntity,
  moveObject: () => moveObject,
  plural: () => plural2,
  removeEntity: () => removeEntity,
  removeObject: () => removeObject,
  renameRoom: () => renameRoom,
  rotateObject: () => rotateObject,
  setFlag: () => setFlag,
  setMode: () => setMode,
  setModel: () => setModel,
  setRoomHumidity: () => setRoomHumidity,
  setRoomTemperature: () => setRoomTemperature,
  setVacuumRoom: () => setVacuumRoom,
  updateEntity: () => updateEntity,
  updateObject: () => updateObject
});
function setModel(config, path) {
  const next = clone(config);
  const p = String(path || "").trim();
  delete next.twin;
  if (!p) {
    delete next.model;
    return next;
  }
  next.model = p;
  const legacy = config.plan_data && config.plan_data.rooms || [];
  const names = { ...config.room_names || {} };
  for (const r of legacy) if (r.name && names[r.id] === void 0) names[r.id] = r.name;
  if (Object.keys(names).length) next.room_names = names;
  delete next.plan_data;
  delete next.plan;
  return next;
}
function setMode(config, mode) {
  const next = clone(config);
  if (mode === "2d" || mode === "3d") next.mode = mode;
  else delete next.mode;
  return next;
}
function renameRoom(config, roomId, name) {
  const next = clone(config);
  const names = { ...config.room_names || {} };
  const n3 = String(name || "").trim();
  if (n3) names[roomId] = n3;
  else delete names[roomId];
  if (Object.keys(names).length) next.room_names = names;
  else delete next.room_names;
  return next;
}
function setRoomSensor(config, key, roomId, entityId) {
  const next = clone(config);
  const map = { ...config[key] || {} };
  const id = String(entityId || "").trim();
  if (id) map[roomId] = id;
  else delete map[roomId];
  if (Object.keys(map).length) next[key] = map;
  else delete next[key];
  return next;
}
function addEntity(config, entityId, bounds) {
  if ((config.entities || []).some((e) => e.entity === entityId)) return config;
  const b = bounds || { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const next = clone(config);
  next.entities.push({
    entity: entityId,
    x: Math.round((b.minX + b.maxX) / 2),
    y: Math.round((b.minY + b.maxY) / 2)
  });
  return next;
}
function moveEntity(config, index, x, y, bounds) {
  const b = bounds;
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
  const rooms2 = { ...config.entities[index].rooms || {} };
  if (segment === "" || segment === null || segment === void 0) delete rooms2[roomId];
  else rooms2[roomId] = Number(segment);
  return updateEntity(config, index, { rooms: Object.keys(rooms2).length ? rooms2 : null });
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
function addObject(config, bounds) {
  const b = bounds || { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const next = clone(config);
  const objects = [...config.objects || []];
  objects.push({
    id: `o${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    name: `Obiekt ${objects.length + 1}`,
    model: "",
    x: Math.round((b.minX + b.maxX) / 2),
    y: Math.round((b.minY + b.maxY) / 2),
    angle: 0
  });
  next.objects = objects;
  return next;
}
function updateObject(config, index, patch) {
  const next = clone(config);
  const objects = [...config.objects || []];
  const o = { ...objects[index] };
  for (const [key, value] of Object.entries(patch)) {
    if (value === "" || value === null || value === void 0 || typeof value === "number" && Number.isNaN(value)) delete o[key];
    else o[key] = value;
  }
  objects[index] = o;
  next.objects = objects;
  return next;
}
function moveObject(config, index, x, y, bounds) {
  const clamp2 = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  return updateObject(config, index, {
    x: Math.round(clamp2(x, bounds.minX, bounds.maxX)),
    y: Math.round(clamp2(y, bounds.minY, bounds.maxY))
  });
}
function rotateObject(config, index, by) {
  const a = Number((config.objects || [])[index].angle) || 0;
  return updateObject(config, index, { angle: ((a + by) % 360 + 360) % 360 });
}
function removeObject(config, index) {
  const next = clone(config);
  const objects = [...config.objects || []];
  objects.splice(index, 1);
  if (objects.length) next.objects = objects;
  else delete next.objects;
  return next;
}
function setFlag(config, key, on2, defaultOn) {
  const next = clone(config);
  if (on2 === defaultOn) delete next[key];
  else next[key] = on2;
  return next;
}
function plural2(n3, [one, few, many]) {
  if (n3 === 1) return `${n3} ${one}`;
  const d = n3 % 10;
  const dd = n3 % 100;
  return `${n3} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
}
var clone, setRoomTemperature, setRoomHumidity, DRAG_SLOP, STYLE24;
var init_floorplan_card_editor = __esm({
  "www/floorplan/floorplan-card-editor.js"() {
    init_plan_render();
    init_model_loader();
    init_registry();
    init_vacuum();
    init_version();
    init_rooms();
    init_sh3d_compress();
    clone = (config) => ({ ...config, entities: [...config.entities || []] });
    setRoomTemperature = (config, roomId, entityId) => setRoomSensor(config, "room_temperatures", roomId, entityId);
    setRoomHumidity = (config, roomId, entityId) => setRoomSensor(config, "room_humidities", roomId, entityId);
    DRAG_SLOP = 6;
    STYLE24 = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); --line: rgba(255,255,255,.12); --soft: rgba(255,255,255,.04); }
  .sec { border:1px solid var(--line); border-radius:14px; padding:14px; margin-bottom:12px; background: var(--soft); }
  .sec > summary { list-style:none; cursor:pointer; display:flex; align-items:center; gap:10px; }
  .sec > summary::-webkit-details-marker { display:none; }
  .sec > summary::after { content:'\u25BE'; margin-left:auto; opacity:.5; transition: transform .2s; }
  .sec:not([open]) > summary::after { transform: rotate(-90deg); }
  .sec[open] > summary { margin-bottom:12px; }
  .num { width:24px; height:24px; border-radius:50%; flex:none; display:inline-flex; align-items:center; justify-content:center;
         background: var(--primary-color, #4fa3ff); color:#fff; font-size:.8rem; font-weight:600; }
  .sec h3 { margin:0; font-size:1rem; font-weight:600; }
  .sec .what { font-size:.8rem; opacity:.6; font-weight:400; margin-left:4px; }
  .ver { opacity:.45; font-size:.75rem; margin-left:auto; }
  .hint { font-size:.8rem; opacity:.65; margin:6px 2px 0; }
  .field { display:flex; flex-direction:column; gap:4px; font-size:.85rem; margin-bottom:10px; }
  .field > b { font-weight:500; }
  .modes { display:flex; gap:6px; flex-wrap:wrap; margin:4px 0 10px; }
  .modes button { flex:1; min-width:120px; padding:10px 12px; border-radius:12px; cursor:pointer; font:inherit; text-align:left;
                  border:1px solid var(--line); background: var(--soft); color:inherit; }
  .modes button b { display:block; font-weight:600; }
  .modes button span { font-size:.78rem; opacity:.65; }
  .modes button.on { border-color: var(--primary-color, #4fa3ff); background: rgba(79,163,255,.14); }
  .shrink { display:inline-flex; align-items:center; gap:6px; padding:5px 12px; border-radius:16px; cursor:pointer;
            background: rgba(255,255,255,.1); font-size:.85rem; }
  .shrink input { display:none; }
  .status { opacity:.75; font-size:.88rem; }
  .status.ok::before { content:'\u2713 '; color:#7bd88f; }
  .opt { display:flex; align-items:center; gap:8px; font-size:.9rem; cursor:pointer; margin:6px 0; }
  .opt select { font:inherit; padding:5px 8px; border-radius:8px; color:inherit; background: var(--card-background-color, #1f2630);
                border:1px solid var(--line); margin-left:auto; }
  .error { display:block; color: var(--error-color, #ff6b6b); font-size:.88rem; margin-top:4px; }
  .help { font-size:.82rem; opacity:.8; margin:6px 0 0; }
  .help summary { cursor:pointer; opacity:.85; }
  .help ol { margin:6px 0 0; padding-left:20px; line-height:1.5; }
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
                border:2px solid rgba(255,255,255,.85); touch-action:none; z-index:2; }
  .drag-badge.dragging { cursor:grabbing; transform:translate(-50%,-50%) scale(1.15); z-index:3; }
  .drag-badge.hl, .drag-obj.hl { outline:3px solid #ffd166; }
  .ent.flash { animation: ent-flash 1.6s ease; }
  @keyframes ent-flash { 0%, 60% { box-shadow: inset 0 0 0 2px #ffd166; background: rgba(255,209,102,.12); } 100% { box-shadow:none; } }
  .drag-obj { position:absolute; box-sizing:border-box; border:2px dashed #ffd166; border-radius:4px; background:rgba(255,209,102,.16);
              cursor:grab; touch-action:none; user-select:none; z-index:1; }
  .drag-obj span { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); white-space:nowrap; font-size:11px;
                   font-weight:600; color:#ffd166; text-shadow:0 1px 2px #000; pointer-events:none; }
  .drag-obj.dragging { cursor:grabbing; background:rgba(255,209,102,.3); }
  .legend { display:flex; gap:14px; flex-wrap:wrap; font-size:.8rem; opacity:.7; margin-top:8px; }
  .legend i { display:inline-block; width:12px; height:12px; border-radius:50%; background: var(--primary-color, #4fa3ff); vertical-align:-2px; margin-right:4px; }
  .legend i.o { border-radius:2px; background:rgba(255,209,102,.3); border:1px dashed #ffd166; }
  input[type=text], input[type=number] { flex:1; min-width:0; box-sizing:border-box; padding:7px 9px; border-radius:8px; font:inherit;
                     border:1px solid var(--line); background: rgba(255,255,255,.04); color:inherit; }
  input:focus { outline:none; border-color: var(--primary-color, #4fa3ff); }
  .rooms { width:100%; border-collapse:separate; border-spacing:0 6px; font-size:.85rem; }
  .rooms th { text-align:left; font-weight:500; opacity:.6; font-size:.75rem; text-transform:uppercase; letter-spacing:.06em; padding:0 4px; }
  .rooms td { padding:0 3px; }
  .rooms td:first-child { width:1.6em; text-align:right; opacity:.55; }
  .rooms input { width:100%; }
  .ents { display:flex; flex-direction:column; gap:8px; }
  .ent { display:grid; grid-template-columns: 36px minmax(0,1.3fr) minmax(0,1fr) 32px; gap:6px 8px; align-items:center;
         padding:8px; border-radius:12px; border:1px solid var(--line); background: rgba(0,0,0,.12); }
  .ent > ha-icon { justify-self:center; }
  .ent .who { display:flex; flex-direction:column; gap:4px; min-width:0; }
  .ent .id { font-size:.75rem; opacity:.6; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  button.remove { background:none; border:0; color:inherit; cursor:pointer; opacity:.6; border-radius:50%; height:32px; width:32px; }
  button.remove:hover { opacity:1; background:rgba(255,255,255,.08); }
  .add { display:flex; gap:8px; margin-top:10px; align-items:center; }
  .add button, .btn { padding:7px 14px; border-radius:8px; border:0; cursor:pointer; font:inherit;
                background: rgba(255,255,255,.1); color:inherit; }
  .btn.primary { background: var(--primary-color, #4fa3ff); color:#fff; }
  .add ha-form { flex:1; }
  .add-place { margin-top:8px; }
  .drag-badge.new { animation: fp-new 1.1s ease-in-out infinite; z-index:3; }
  @keyframes fp-new { 50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--primary-color, #4fa3ff) 45%, transparent); } }
  .ent .ent-power, .ent .vac-rooms { grid-column: 2 / -1; }
  .vac-rooms summary { cursor:pointer; font-size:.85rem; opacity:.8; }
  .vac-rooms label { display:grid; grid-template-columns: 1fr 1fr; gap:6px; align-items:center; font-size:.85rem; margin:4px 0; }
  .vac-rooms select, .vac-rooms input { font:inherit; padding:5px 6px; border-radius:8px; color:inherit;
    background: var(--card-background-color, #1f2630); border:1px solid var(--divider-color, rgba(255,255,255,.15)); }
  .objs { display:flex; flex-direction:column; gap:8px; }
  .obj { padding:10px; border-radius:12px; border:1px solid var(--line); background: rgba(0,0,0,.12); display:flex; flex-direction:column; gap:8px; }
  .obj .row { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
  .obj .row label { display:flex; flex-direction:column; gap:2px; font-size:.72rem; opacity:.85; flex:1; min-width:70px; }
  .obj .rot { display:flex; align-items:center; gap:4px; font-size:.85rem; }
  .obj .rot button { width:32px; height:32px; border-radius:8px; border:0; cursor:pointer; background: rgba(255,255,255,.1); color:inherit; }
  .obj .obj-name { font-weight:600; }
  @media (max-width: 500px) { .ent { grid-template-columns: 30px minmax(0,1fr) 32px; } .ent .ent-icon { grid-column: 2 / 3; } }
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
          this._loadPlan();
          this._render();
        }
        // The plan shown in the preview: computed from the model file, or an older plan_data.
        get _planView() {
          const base = this._base && this._base.key === this._planKey() ? this._base.plan : this._config.plan_data;
          return base ? withRoomNames(base, this._config) : null;
        }
        _planKey() {
          const m = configModel(this._config);
          return m ? modelUrl(m) : null;
        }
        _loadPlan() {
          const key = this._planKey();
          if (!key || this._base && this._base.key === key || this._loading === key) return;
          this._loading = key;
          this._status = "Wczytywanie modelu\u2026";
          this._error = "";
          loadModel(configModel(this._config), {
            onProgress: (i, n3) => {
              const st = this.shadowRoot.querySelector(".status");
              if (st) st.textContent = `Kszta\u0142ty mebli z modeli 3D: ${i}/${n3}\u2026`;
            }
          }).then((m) => {
            if (this._loading !== key) return;
            this._base = { key, plan: m.plan };
            this._status = "";
          }).catch((err) => {
            if (this._loading !== key) return;
            this._base = null;
            this._status = "";
            this._error = err.message;
          }).finally(() => {
            if (this._loading === key) this._loading = null;
            this._render();
          });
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
          const plan = this._planView;
          this._plan = plan;
          const rooms2 = plan ? plan.rooms : [];
          const model = configModel(cfg);
          const summary = plan ? `${plural2(rooms2.length, ["pok\xF3j", "pokoje", "pokoi"])} \xB7 ${plural2((plan.furniture || []).length, ["mebel", "meble", "mebli"])}` + (model ? ` \xB7 plik ${modelUrl(model)}` : " \xB7 plan zapisany w karcie (podaj plik, \u017Ceby mie\u0107 3D)") : cfg.plan ? `Plan z pliku: ${cfg.plan}` : "";
          const ok = !!plan && !this._error && !this._status;
          const objects = cfg.objects || [];
          this._secOpen = this._secOpen || {};
          const sec = (key, n3, title, what, body, open = true) => `<details class="sec" data-sec="${key}" ${this._secOpen[key] ?? open ? "open" : ""}>
          <summary><span class="num">${n3}</span><h3>${title}<span class="what">${what}</span></h3></summary>${body}</details>`;
          this.shadowRoot.innerHTML = `
        <style>${STYLE24}</style>
        ${sec("file", 1, "Plik i rodzaj karty", "", `
          <label class="field"><b>Plik Sweet Home 3D (.sh3d) <span class="ver">v${CARD_VERSION}</span></b>
            <input type="text" class="opt-model" value="${escapeHtml(model || "")}" placeholder="homeassistant/www/mieszkanie.sh3d"></label>
          <p class="hint">Wrzu\u0107 plik do folderu <b>homeassistant/www/</b> (dodatek File editor) i wpisz tu jego \u015Bcie\u017Ck\u0119 albo sam\u0105 nazw\u0119.
            Z tego pliku karta rysuje plan 2D i model 3D.</p>
          <p><span class="status ${ok ? "ok" : ""}">${escapeHtml(this._status || summary)}</span>
            ${this._error ? `<span class="error">${escapeHtml(this._error)}</span>` : ""}</p>
          <details class="help"><summary>Jak wrzuci\u0107 plik i co, gdy si\u0119 nie da?</summary><ol>
            <li>Ustawienia \u2192 Dodatki \u2192 File editor \u2192 Otw\xF3rz. Kliknij ikon\u0119 folderu u g\xF3ry.</li>
            <li>Wejd\u017A do <b>www</b> (nie ma go? Utw\xF3rz folder i uruchom Home Assistant ponownie).</li>
            <li>Ikona \u201EUpload file\u201D, wska\u017C plik .sh3d. Po zmianie mieszkania w Sweet Home podmie\u0144 ten plik.</li>
            <li>Home Assistant przyjmuje pliki do ok. 16 MB, a Sweet Home zapisuje modele bez kompresji:
              <label class="shrink"><input type="file" class="shrink-file" accept=".sh3d,application/zip">\u{1F5DC} Zmniejsz plik .sh3d</label>
              <span class="shrink-status">${escapeHtml(this._shrinkStatus || "")}</span></li></ol></details>
          <div class="field" style="margin-top:12px"><b>Rodzaj karty</b></div>
          <div class="modes">${[
            ["2d", "Plan 2D", "Widok z g\xF3ry, ikony urz\u0105dze\u0144"],
            ["3d", "Model 3D", "Mieszkanie w 3D, pokoje i \u015Bwiat\u0142o dnia"],
            ["both", "2D + 3D", "Plan z prze\u0142\u0105cznikiem na 3D"]
          ].map(([m, t, d]) => `<button class="mode${(cfg.mode || "both") === m ? " on" : ""}" data-mode="${m}"><b>${t}</b><span>${d}</span></button>`).join("")}</div>`)}
        ${plan ? sec("place", 2, "Rozmieszczenie", "przeci\u0105gnij ikony i obiekty", `
          <div class="preview">${renderPlanSvg(plan)}</div>
          <div class="add add-ent add-place"></div>
          <div class="legend"><span><i></i>urz\u0105dzenie</span>${objects.length ? '<span><i class="o"></i>obiekt 3D</span>' : ""}
            <span>klik w pok\xF3j \u2192 jego nazwa ni\u017Cej</span></div>`) : ""}
        ${plan ? sec("rooms", 3, "Pokoje", "nazwy i czujniki pod nazw\u0105", `
          <table class="rooms"><thead><tr><th></th><th>Nazwa</th><th>\u{1F321} Temperatura</th><th>\u{1F4A7} Wilgotno\u015B\u0107</th></tr></thead><tbody>${rooms2.map((r) => `<tr><td>${r.index}</td>
              <td><input type="text" class="room-name" data-room-id="${escapeHtml(r.id)}" value="${escapeHtml(r.name || "")}" placeholder="Pok\xF3j ${r.index}"></td>
              <td><input type="text" class="room-temp" data-room-id="${escapeHtml(r.id)}" list="fp-temp-entities" title="Temperatura w pokoju"
                value="${escapeHtml((cfg.room_temperatures || {})[r.id] || "")}" placeholder="sensor.\u2026 / climate.\u2026"></td>
              <td><input type="text" class="room-hum" data-room-id="${escapeHtml(r.id)}" list="fp-hum-entities" title="Wilgotno\u015B\u0107 w pokoju"
                value="${escapeHtml((cfg.room_humidities || {})[r.id] || "")}" placeholder="sensor.\u2026 / humidifier.\u2026"></td></tr>`).join("")}</tbody></table>
          <datalist id="fp-temp-entities">${temperatureEntities(this._hass && this._hass.states).map((id) => `<option value="${escapeHtml(id)}"></option>`).join("")}</datalist>
          <datalist id="fp-hum-entities">${humidityEntities(this._hass && this._hass.states).map((id) => `<option value="${escapeHtml(id)}"></option>`).join("")}</datalist>`) : ""}
        ${sec("ents", plan ? 4 : 2, "Urz\u0105dzenia", `${cfg.entities.length || ""}`, `
          <div class="ents">${cfg.entities.map((e, i) => `<div class="ent" data-i="${i}">
                <ha-icon icon="${escapeHtml(this._iconFor(e))}"></ha-icon>
                <div class="who"><input type="text" class="ent-name" placeholder="Nazwa (domy\u015Blnie z HA)" value="${escapeHtml(e.name || "")}">
                  <span class="id" title="${escapeHtml(e.entity)}">${escapeHtml(e.entity)}</span></div>
                <input type="text" class="ent-icon" placeholder="Ikona (mdi:\u2026)" value="${escapeHtml(e.icon || "")}">
                <button class="remove" title="Usu\u0144">\u2715</button>
                ${e.entity.startsWith("vacuum.") && plan ? this._vacRoomsHtml(e, plan) : ""}
                ${e.entity.startsWith("media_player.") ? `<input type="text" class="ent-power" value="${escapeHtml(e.power_entity || "")}"
                  placeholder="Blokada / zasilanie: input_boolean.\u2026 albo switch.\u2026 (opcjonalnie)">` : ""}
              </div>`).join("")}</div>
          ${plan ? '<p class="hint">Nowe urz\u0105dzenie dodasz pod planem w punkcie 2: pojawi si\u0119 na \u015Brodku planu, od razu do przeci\u0105gni\u0119cia.</p>' : '<div class="add add-ent"></div>'}`)}
        ${plan && model ? sec("objs", 5, "Obiekty 3D", "w\u0142asne modele w widoku 3D", `
          <div class="objs">${objects.map((o, i) => `<div class="obj" data-i="${i}">
              <div class="row"><input type="text" class="obj-name" value="${escapeHtml(o.name || "")}" placeholder="Nazwa">
                <button class="remove obj-remove" title="Usu\u0144 obiekt">\u2715</button></div>
              <label class="field"><span>Urz\u0105dzenie (jego ikona stanie nad obiektem)</span>
                <input type="text" class="obj-entity" list="fp-all-entities" value="${escapeHtml(o.entity || "")}" placeholder="np. fan.klarta (opcjonalnie)"></label>
              <label class="field"><span>Plik modelu w www (.glb, .gltf, .obj, .dae)</span>
                <input type="text" class="obj-model" value="${escapeHtml(o.model || "")}" placeholder="homeassistant/www/modele/oczyszczacz.glb"></label>
              <div class="row">
                <label>Szeroko\u015B\u0107 cm<input type="number" class="obj-dim" data-k="width" min="1" value="${o.width ?? ""}" placeholder="auto"></label>
                <label>G\u0142\u0119boko\u015B\u0107 cm<input type="number" class="obj-dim" data-k="depth" min="1" value="${o.depth ?? ""}" placeholder="auto"></label>
                <label>Wysoko\u015B\u0107 cm<input type="number" class="obj-dim" data-k="height" min="1" value="${o.height ?? ""}" placeholder="auto"></label>
                <label>Nad pod\u0142og\u0105 cm<input type="number" class="obj-dim" data-k="elevation" min="0" value="${o.elevation ?? ""}" placeholder="0"></label>
              </div>
              <div class="row"><span class="rot">Obr\xF3t <button class="obj-rot" data-by="-15" title="Obr\xF3\u0107 w lewo o 15\xB0">\u27F2</button>
                <b class="obj-angle">${Number(o.angle) || 0}\xB0</b><button class="obj-rot" data-by="15" title="Obr\xF3\u0107 w prawo o 15\xB0">\u27F3</button></span>
                <span class="hint">Pozycj\u0119 ustawiasz, przeci\u0105gaj\u0105c \u017C\xF3\u0142ty prostok\u0105t na planie wy\u017Cej.</span></div>
            </div>`).join("")}</div>
          <datalist id="fp-all-entities">${Object.keys(this._hass && this._hass.states || {}).sort().map((id) => `<option value="${escapeHtml(id)}"></option>`).join("")}</datalist>
          <div class="add"><button class="btn primary obj-add">+ Dodaj obiekt</button></div>
          <details class="help"><summary>Sk\u0105d wzi\u0105\u0107 model i jak go ustawi\u0107?</summary><ol>
            <li>Modele znajdziesz np. na Sketchfab albo w 3D Warehouse. Najlepiej pobierz <b>GLB</b> (jeden plik z teksturami).</li>
            <li>Wrzu\u0107 plik do <b>homeassistant/www/</b> (np. do podfolderu modele) i wpisz jego \u015Bcie\u017Ck\u0119 wy\u017Cej.</li>
            <li>Podaj jeden wymiar, np. wysoko\u015B\u0107: pozosta\u0142e dopasuj\u0105 si\u0119 w proporcji. Podaj wszystkie trzy, \u017Ceby rozci\u0105gn\u0105\u0107 model.</li>
            <li>Obiekt wida\u0107 w widoku 3D, a na planie 2D jako prostok\u0105t.</li></ol></details>`) : ""}
        ${sec("opts", plan ? model ? 6 : 5 : 3, "Opcje", "", `
          <label class="opt"><input type="checkbox" class="opt-group" ${cfg.group ? "checked" : ""}>
            Grupuj ikony le\u017C\u0105ce blisko siebie (2D, klik rozwija grup\u0119)</label>
          ${model ? `<label class="opt"><input type="checkbox" class="opt-daylight" ${cfg.daylight === false ? "" : "checked"}>
            \u015Awiat\u0142o wed\u0142ug s\u0142o\u0144ca w 3D (noc: ciemno, \u015Bwiec\u0105 lampy)</label>
          <label class="opt">Jasno\u015B\u0107 w nocy <input type="range" class="opt-night" min="0" max="100" step="5"
            value="${cfg.night_brightness ?? 35}"><span class="opt-night-val">${cfg.night_brightness ?? 35}%</span></label>
          <label class="opt"><input type="checkbox" class="opt-shadows" ${cfg.twin_shadows === false ? "" : "checked"}>
            Cienie w 3D (wy\u0142\u0105cz na s\u0142abym tablecie)</label>
          <label class="opt"><input type="checkbox" class="opt-full" ${cfg.full_height === false ? "" : "checked"}>
            Na telefonie model 3D na ca\u0142\u0105 wysoko\u015B\u0107 ekranu</label>
          <label class="opt"><input type="checkbox" class="opt-intro" ${cfg.intro === false ? "" : "checked"}>
            Przelot kamery przy wczytaniu 3D</label>` : ""}
          <label class="opt">Meble na planie 2D <select class="opt-furniture">
            <option value="" ${!cfg.furniture && cfg.furniture !== false ? "selected" : ""}>kszta\u0142ty z modeli</option>
            <option value="boxes" ${cfg.furniture === "boxes" ? "selected" : ""}>proste prostok\u0105ty</option>
            <option value="off" ${cfg.furniture === false ? "selected" : ""}>ukryte</option></select></label>`, false)}`;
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
          const rows2 = plan.rooms.map((r) => {
            const val = conf.rooms && conf.rooms[r.id] !== void 0 ? String(conf.rooms[r.id]) : "";
            const a = auto.get(r.id);
            const input = segs && segs.length ? `<select class="vac-room" data-room-id="${escapeHtml(r.id)}">
              <option value="">${a ? `auto: ${escapeHtml(a.name)} (${a.segment})` : "\u2014 brak \u2014"}</option>
              ${segs.map((g) => `<option value="${g.segment}" ${val === String(g.segment) ? "selected" : ""}>${escapeHtml(g.name)} (${g.segment})</option>`).join("")}
            </select>` : `<input class="vac-room" type="number" data-room-id="${escapeHtml(r.id)}" value="${escapeHtml(val)}" placeholder="id segmentu">`;
            return `<label><span>${escapeHtml(r.name || r.id)}</span>${input}</label>`;
          }).join("");
          const note = segs === null || segs === void 0 ? "Pobieranie pokoi z odkurzacza\u2026" : segs.length ? "Pokoje z planu po\u0142\u0105czone z pokojami odkurzacza. \u201Eauto\u201D \u0142\u0105czy po nazwie." : "Odkurzacz nie poda\u0142 pokoi (us\u0142uga roborock.get_maps). Pokoje musz\u0105 by\u0107 wydzielone i nazwane w aplikacji Roborock (Mapa \u2192 Edytuj \u2192 Podziel pokoje / Nazwij). Mo\u017Cesz te\u017C wpisa\u0107 id segment\xF3w r\u0119cznie.";
          return `<details class="vac-rooms"><summary>Pokoje do sprz\u0105tania</summary><p class="hint">${note}</p>${rows2}</details>`;
        }
        _iconFor(conf) {
          const stateObj = this._hass && this._hass.states[conf.entity];
          return moduleFor(conf).badge(stateObj, conf, this._hass).icon;
        }
        _bind() {
          const root = this.shadowRoot;
          root.querySelectorAll(".modes .mode").forEach((b) => b.addEventListener("click", () => {
            this._fire(setMode(this._config, b.dataset.mode));
          }));
          root.querySelector(".shrink-file").addEventListener("change", (e) => this._shrink(e.target.files[0]));
          root.querySelectorAll("details.sec").forEach((d) => d.addEventListener("toggle", () => {
            this._secOpen[d.dataset.sec] = d.open;
          }));
          const flag = (sel, key, defaultOn) => {
            const el = root.querySelector(sel);
            if (el) el.addEventListener("change", () => this._fire(setFlag(this._config, key, el.checked, defaultOn), false));
          };
          flag(".opt-daylight", "daylight", true);
          flag(".opt-shadows", "twin_shadows", true);
          flag(".opt-intro", "intro", true);
          flag(".opt-full", "full_height", true);
          const night = root.querySelector(".opt-night");
          if (night) {
            night.addEventListener("input", () => {
              root.querySelector(".opt-night-val").textContent = `${night.value}%`;
            });
            night.addEventListener("change", () => {
              const next = { ...this._config };
              if (Number(night.value) === 35) delete next.night_brightness;
              else next.night_brightness = Number(night.value);
              this._fire(next, false);
            });
          }
          const furn = root.querySelector(".opt-furniture");
          if (furn) furn.addEventListener("change", () => {
            const next = { ...this._config };
            if (furn.value === "boxes") next.furniture = "boxes";
            else if (furn.value === "off") next.furniture = false;
            else delete next.furniture;
            this._fire(next, false);
            this._refreshPreview();
          });
          const objAdd = root.querySelector(".obj-add");
          if (objAdd) objAdd.addEventListener("click", () => {
            this._secOpen.objs = true;
            this._fire(addObject(this._config, this._plan && this._plan.bounds));
          });
          root.querySelectorAll(".obj").forEach((row) => {
            const i = Number(row.dataset.i);
            row.querySelector(".obj-name").addEventListener("change", (e) => {
              this._fire(updateObject(this._config, i, { name: e.target.value.trim() }), false);
              this._refreshPreview();
            });
            row.querySelector(".obj-entity").addEventListener("change", (e) => {
              this._fire(updateObject(this._config, i, { entity: e.target.value.trim() }), false);
              this._refreshPreview();
            });
            row.querySelector(".obj-model").addEventListener("change", (e) => {
              this._fire(updateObject(this._config, i, { model: e.target.value.trim() }), false);
            });
            row.querySelectorAll(".obj-dim").forEach((inp) => inp.addEventListener("change", () => {
              const v = inp.value === "" ? "" : Math.max(0, Number(inp.value));
              this._fire(updateObject(this._config, i, { [inp.dataset.k]: v }), false);
              this._refreshPreview();
            }));
            row.querySelectorAll(".obj-rot").forEach((b) => b.addEventListener("click", () => {
              this._fire(rotateObject(this._config, i, Number(b.dataset.by)), false);
              row.querySelector(".obj-angle").textContent = `${this._config.objects[i].angle || 0}\xB0`;
              this._refreshPreview();
            }));
            row.querySelector(".obj-remove").addEventListener("click", () => this._fire(removeObject(this._config, i)));
            row.addEventListener("mouseenter", () => this._highlightObj(i, true));
            row.addEventListener("mouseleave", () => this._highlightObj(i, false));
          });
          root.querySelector(".opt-model").addEventListener("change", (e) => {
            this._fire(setModel(this._config, e.target.value), false);
            this._loadPlan();
            this._render();
          });
          root.querySelector(".opt-group").addEventListener("change", (e) => {
            const next = { ...this._config };
            if (e.target.checked) next.group = true;
            else delete next.group;
            this._fire(next, false);
          });
          root.querySelectorAll(".room-temp").forEach((input) => {
            input.addEventListener("change", () => {
              this._fire(setRoomTemperature(this._config, input.dataset.roomId, input.value), false);
            });
          });
          root.querySelectorAll(".room-hum").forEach((input) => {
            input.addEventListener("change", () => {
              this._fire(setRoomHumidity(this._config, input.dataset.roomId, input.value), false);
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
          if (this._plan) this._bindPreview();
          this._renderAdd();
        }
        _bindPreview() {
          const preview = this.shadowRoot.querySelector(".preview");
          const svg = preview.querySelector("svg");
          const plan = this._plan;
          const vb = viewBox(plan);
          svg.querySelectorAll("path.room").forEach((p) => p.addEventListener("click", () => this._selectRoom(p.dataset.roomId, true)));
          if (this._selectedRoom) this._selectRoom(this._selectedRoom, false);
          (this._config.objects || []).forEach((o, i) => {
            const box = document.createElement("div");
            box.className = "drag-obj";
            box.dataset.i = String(i);
            box.title = o.name || "Obiekt 3D";
            box.innerHTML = "<span></span>";
            box.firstChild.textContent = o.name || "";
            const w = Number(o.width) || 40;
            const d = Number(o.depth) || 40;
            box.style.width = `${w / vb.w * 100}%`;
            box.style.height = `${d / vb.h * 100}%`;
            const put2 = (x, y) => {
              const { left, top } = toPercent(vb, x, y);
              box.style.left = `${left}%`;
              box.style.top = `${top}%`;
              box.style.transform = `translate(-50%,-50%) rotate(${Number(o.angle) || 0}deg)`;
            };
            put2(o.x, o.y);
            let at = null;
            const toPlan = (e) => {
              const pt = svg.createSVGPoint();
              pt.x = e.clientX;
              pt.y = e.clientY;
              return pt.matrixTransform(svg.getScreenCTM().inverse());
            };
            box.addEventListener("pointerdown", (e) => {
              e.preventDefault();
              const p = toPlan(e);
              at = { dx: o.x - p.x, dy: o.y - p.y, x: o.x, y: o.y, sx: e.clientX, sy: e.clientY, id: e.pointerId, moving: false };
              try {
                box.setPointerCapture(e.pointerId);
              } catch (err) {
              }
            });
            box.addEventListener("pointermove", (e) => {
              if (!at || e.pointerId !== at.id) return;
              if (!at.moving) {
                if (Math.hypot(e.clientX - at.sx, e.clientY - at.sy) < DRAG_SLOP) return;
                at.moving = true;
                box.classList.add("dragging");
              }
              const p = toPlan(e);
              at.x = p.x + at.dx;
              at.y = p.y + at.dy;
              put2(at.x, at.y);
            });
            const end = () => {
              if (!at) return;
              box.classList.remove("dragging");
              const { x, y, moving } = at;
              at = null;
              if (!moving) return;
              setTimeout(() => {
                this._fire(moveObject(this._config, i, x, y, plan.bounds), false);
                o = this._config.objects[i];
                put2(o.x, o.y);
              }, 0);
            };
            box.addEventListener("pointerup", end);
            box.addEventListener("pointercancel", end);
            preview.appendChild(box);
          });
          const onObject = new Set((this._config.objects || []).map((o) => o && o.entity).filter(Boolean));
          this._config.entities.forEach((conf, i) => {
            if (onObject.has(conf.entity)) return;
            const badge = document.createElement("div");
            badge.className = `drag-badge${conf.entity === this._justAdded ? " new" : ""}`;
            badge.dataset.i = String(i);
            badge.dataset.entity = conf.entity;
            badge.title = conf.name || conf.entity;
            badge.innerHTML = `<ha-icon icon="${escapeHtml(this._iconFor(conf))}"></ha-icon>`;
            const place2 = (x, y) => {
              const { left, top } = toPercent(vb, x, y);
              badge.style.left = `${left}%`;
              badge.style.top = `${top}%`;
            };
            place2(conf.x, conf.y);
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
            let start = null;
            badge.addEventListener("pointerdown", (e) => {
              e.preventDefault();
              start = { x: e.clientX, y: e.clientY, id: e.pointerId };
              pos = null;
              try {
                badge.setPointerCapture(e.pointerId);
              } catch (err) {
              }
            });
            badge.addEventListener("pointermove", (e) => {
              if (!start || e.pointerId !== start.id) return;
              if (!pos) {
                if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_SLOP) return;
                badge.classList.add("dragging");
              }
              pos = toModel(e);
              place2(pos.x, pos.y);
            });
            const end = (e) => {
              if (!start) return;
              const moved = pos;
              start = null;
              pos = null;
              badge.classList.remove("dragging");
              if (!moved) {
                if (e.type === "pointerup") setTimeout(() => this._showEntity(i), 0);
                return;
              }
              if (Math.round(moved.x) === conf.x && Math.round(moved.y) === conf.y) return;
              setTimeout(() => {
                if (conf.entity === this._justAdded) {
                  this._justAdded = null;
                  badge.classList.remove("new");
                }
                this._fire(moveEntity(this._config, i, moved.x, moved.y, plan.bounds), false);
                conf = this._config.entities[i];
              }, 0);
            };
            badge.addEventListener("pointerup", end);
            badge.addEventListener("pointercancel", end);
            badge.addEventListener("click", (e) => e.stopPropagation());
            preview.appendChild(badge);
          });
        }
        _refreshPreview() {
          const preview = this.shadowRoot.querySelector(".preview");
          this._plan = this._planView;
          if (!preview || !this._plan) return;
          preview.innerHTML = renderPlanSvg(this._plan);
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
        _highlightObj(i, on2) {
          const box = this.shadowRoot.querySelector(`.drag-obj[data-i="${i}"]`);
          if (box) box.classList.toggle("hl", on2);
        }
        // A tapped icon on the preview: open the devices section, scroll to the device and flash it.
        _showEntity(i) {
          const root = this.shadowRoot;
          const row = root.querySelector(`.ent[data-i="${i}"]`);
          if (!row) return;
          const sec = row.closest("details.sec");
          if (sec && !sec.open) sec.open = true;
          row.scrollIntoView({ behavior: "smooth", block: "center" });
          row.classList.remove("flash");
          void row.offsetWidth;
          row.classList.add("flash");
          this._highlight(i, true);
          clearTimeout(this._flashTimer);
          this._flashTimer = setTimeout(() => {
            row.classList.remove("flash");
            this._highlight(i, false);
          }, 1600);
        }
        _highlight(i, on2) {
          const badge = this.shadowRoot.querySelector(`.drag-badge[data-i="${i}"]`);
          if (badge) badge.classList.toggle("hl", on2);
        }
        // Recompresses a .sh3d in the browser and downloads the smaller copy (same name), ready to upload.
        async _shrink(file) {
          if (!file) return;
          const say2 = (t) => {
            this._shrinkStatus = t;
            const el = this.shadowRoot.querySelector(".shrink-status");
            if (el) el.textContent = t;
          };
          const mb = (n3) => `${(n3 / 1048576).toFixed(1)} MB`;
          try {
            say2("Kompresowanie\u2026");
            const out = await compressSh3d(await file.arrayBuffer(), {
              onProgress: (i, n3) => say2(`Kompresowanie\u2026 ${Math.round(i / n3 * 100)}%`)
            });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([out], { type: "application/octet-stream" }));
            a.download = file.name;
            this.shadowRoot.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
            say2(`${mb(file.size)} \u2192 ${mb(out.byteLength)}. Zapisano ${file.name} w pobranych plikach: wrzu\u0107 go do homeassistant/www/.`);
          } catch (err) {
            say2(`Nie uda\u0142o si\u0119: ${err.message}`);
          }
        }
        _renderAdd() {
          const host = this.shadowRoot.querySelector(".add-ent");
          if (!host) return;
          const add = (entityId) => {
            const id = (entityId || "").trim();
            if (!id) return;
            if (this._hass && !this._hass.states[id]) {
              this._error = `Nie znaleziono encji ${id}`;
              this._render();
              return;
            }
            this._error = "";
            this._justAdded = id;
            this._fire(addEntity(this._config, id, this._plan && this._plan.bounds));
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
          const ids2 = this._hass ? Object.keys(this._hass.states).sort() : [];
          host.innerHTML = `<input type="text" class="add-entity" list="fp-entities" placeholder="Dodaj encj\u0119, np. light.salon">
        <datalist id="fp-entities">${ids2.map((id) => `<option value="${escapeHtml(id)}">`).join("")}</datalist>
        <button class="add-btn">Dodaj</button>`;
          const input = host.querySelector(".add-entity");
          host.querySelector(".add-btn").addEventListener("click", () => add(input.value));
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") add(input.value);
          });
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

// www/floorplan/floorplan-card.js
init_version();
init_labels();

// www/floorplan/cluster.js
function clusterPoints(points, dist) {
  const parent = points.map((_, i) => i);
  const find2 = (i) => parent[i] === i ? i : parent[i] = find2(parent[i]);
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) < dist) {
        parent[find2(j)] = find2(i);
      }
    }
  }
  const groups = /* @__PURE__ */ new Map();
  points.forEach((p, i) => {
    const root = find2(i);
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
init_model_loader();

// www/floorplan/daylight.js
var NIGHT_LEVEL = 0.35;
function daylightFromSun(sunState, night = NIGHT_LEVEL) {
  if (!sunState) return { level: 1, azimuth: null, elevation: null };
  const a = sunState.attributes || {};
  const elevation = typeof a.elevation === "number" ? a.elevation : null;
  const azimuth = typeof a.azimuth === "number" ? a.azimuth : null;
  let t;
  if (elevation === null) t = sunState.state === "below_horizon" ? 0 : 1;
  else {
    const x = Math.min(1, Math.max(0, (elevation + 6) / 14));
    t = x * x * (3 - 2 * x);
  }
  const n3 = Math.min(1, Math.max(0, Number.isFinite(night) ? night : NIGHT_LEVEL));
  return { level: Math.round((n3 + (1 - n3) * t) * 1e3) / 1e3, azimuth, elevation };
}
function sunSteps(d) {
  const step = (v, n3) => typeof v === "number" ? Math.round(v / n3) * n3 : v;
  const up = typeof d.elevation !== "number" || d.elevation > 0;
  return { level: Math.round(step(d.level, 0.05) * 100) / 100, azimuth: up ? step(d.azimuth, 3) : null, elevation: up && typeof d.elevation === "number" ? Math.max(1, step(d.elevation, 3)) : up ? d.elevation : -1 };
}

// www/floorplan/floorplan-card.js
init_live();

// www/floorplan/press.js
var OURS = /^(home-|floorplan-|media-hub-)/;
var PRESSABLE = 'button, [role="button"], [role="tab"], a, .badge, .chip, .tile, .clim';
function pressTarget(path) {
  let found = null;
  for (const n3 of path) {
    if (!n3 || !n3.matches) continue;
    if (!found) {
      if (n3.matches("input, .bar, .twin-canvas")) return null;
      if (n3.matches(PRESSABLE) && !n3.disabled) found = n3;
    }
    if (found && (OURS.test(n3.localName) || n3.classList.contains("fp-popup-host"))) return found;
  }
  return null;
}
if (typeof document !== "undefined" && !window.__homePress) {
  window.__homePress = true;
  let held = null;
  const still = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const release = () => {
    if (!held) return;
    const { el, from, down } = held;
    held = null;
    down.cancel();
    el.animate([from, { scale: 1, opacity: getComputedStyle(el).opacity }], { duration: 220, easing: "cubic-bezier(.2,.8,.3,1)" });
  };
  document.addEventListener("pointerdown", (e) => {
    release();
    const el = pressTarget(e.composedPath());
    if (!el || !el.animate) return;
    const big = el.offsetWidth > 90;
    const from = { scale: still() ? 1 : big ? 0.96 : 0.88, opacity: Number(getComputedStyle(el).opacity) * 0.7 };
    held = { el, from, down: el.animate([from, from], { duration: 6e4, fill: "forwards" }) };
  }, { capture: true, passive: true });
  for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, release, { capture: true, passive: true });
  document.addEventListener("click", (e) => {
    if (!e.isTrusted || !pressTarget(e.composedPath())) return;
    window.dispatchEvent(new CustomEvent("haptic", { detail: "light", bubbles: true, composed: true }));
  }, true);
}

// www/floorplan/image-url.js
function isLocalHost(host) {
  const h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".home") || h.endsWith(".internal")) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || a === 127 || a === 192 && b === 168 || a === 172 && b >= 16 && b <= 31 || a === 169 && b === 254 || a === 100 && b >= 64 && b <= 127;
  }
  if (h.includes(":")) return h === "::1" || /^f[cd]/.test(h) || h.startsWith("fe80");
  return !h.includes(".");
}
function safeImageUrl(url, player = null, loc = typeof location !== "undefined" ? location : null) {
  if (!url) return null;
  if (!loc) return url;
  let u;
  try {
    u = new URL(url, loc.href);
  } catch (e) {
    return null;
  }
  if (u.protocol === "data:" || u.protocol === "blob:" || u.origin === loc.origin) return url;
  const reachesHome = isLocalHost(u.hostname) && !isLocalHost(loc.hostname);
  const mixed = loc.protocol === "https:" && u.protocol === "http:";
  if (!reachesHome && !mixed) return url;
  const token = player && player.attributes && player.attributes.access_token;
  if (player && player.entity_id && token) {
    return `/api/media_player_proxy/${player.entity_id}?token=${encodeURIComponent(token)}&cache=${encodeURIComponent(url.slice(-24))}`;
  }
  return null;
}

// www/floorplan/mini-player.js
function miniPlayerRows(hass, entityConfs) {
  const confs = entityConfs.filter((c) => String(c.entity).startsWith("media_player.") && hass.states[c.entity]);
  const onCard = new Set(confs.map((c) => c.entity));
  const nameOf2 = (id) => {
    const conf = confs.find((c) => c.entity === id);
    const st = hass.states[id];
    return conf && conf.name || st && st.attributes.friendly_name || id;
  };
  const rows2 = [];
  for (const c of confs) {
    const st = hass.states[c.entity];
    if (st.state !== "playing" && st.state !== "paused") continue;
    const members = st.attributes.group_members || [];
    const leader = members.length > 1 ? members[0] : c.entity;
    if (leader !== c.entity && onCard.has(leader)) continue;
    const a = st.attributes;
    rows2.push({
      entity: c.entity,
      title: a.media_title || "Bez tytu\u0142u",
      artist: a.media_artist || "",
      picture: safeImageUrl(a.entity_picture, st),
      playing: st.state === "playing",
      speakers: (members.length > 1 ? members.filter((m) => onCard.has(m)) : [c.entity]).map(nameOf2)
    });
  }
  return rows2;
}

// www/floorplan/modules/speaker.js
init_paint();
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
    picture: safeImageUrl(a.entity_picture, stateObj),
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
  const nameOf2 = (id) => {
    const conf = entityConfs.find((c) => c.entity === id);
    const st = hass.states[id];
    return conf && conf.name || st && st.attributes.friendly_name || id;
  };
  const volOf = (id) => {
    const v = hass.states[id] && hass.states[id].attributes.volume_level;
    return typeof v === "number" ? v : 0;
  };
  const self = hass.states[selfId];
  const ids2 = (self && self.attributes.group_members || []).filter((id) => hass.states[id]);
  if (ids2.length < 2) {
    return { grouped: false, volume: volOf(selfId), members: [{ entity: selfId, name: nameOf2(selfId), volume: volOf(selfId) }] };
  }
  const members = ids2.map((id) => ({ entity: id, name: nameOf2(id), volume: volOf(id) }));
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
  .np { display:flex; gap:12px; align-items:center; padding:10px; border-radius:14px; background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 5%, transparent); }
  .np .art { width:56px; height:56px; border-radius:10px; flex:none; background:#2b333e center/cover no-repeat;
             display:flex; align-items:center; justify-content:center; color:#7d8794; }
  .np .meta { flex:1; min-width:0; }
  .np .title { font-weight:500; font-size:.92rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .np .artist { opacity:.65; font-size:.8rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:2px; }
  .controls { display:flex; align-items:center; gap:4px; flex:none; }
  .controls button { border:0; color:inherit; cursor:pointer; border-radius:50%; display:flex; align-items:center;
                     justify-content:center; width:36px; height:36px; background:none; padding:0; }
  .controls button:hover { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 8%, transparent); }
  .controls .playpause { width:42px; height:42px; background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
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
           background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 10%, transparent); color:inherit; }
  .alert button.primary { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .alert-head { display:flex; gap:8px; align-items:flex-start; }
  .alert-head span { flex:1; }
  .alert .x { padding:0 6px; background:none; opacity:.7; }
  .label .n { text-transform:none; letter-spacing:0; color: var(--primary-color, #4fa3ff); opacity:1; }
  .group-host { margin-top:2px; }
  .pills { display:flex; flex-wrap:wrap; gap:8px; }
  .pill { font:inherit; font-size:.84rem; color:inherit; cursor:pointer; display:flex; align-items:center; gap:8px;
          padding:6px 14px 6px 6px; border-radius:20px; border:1px solid color-mix(in srgb, var(--primary-text-color, #e6e9ee) 12%, transparent);
          background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 4%, transparent); transition: background .15s, border-color .15s; }
  .pill:hover { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 9%, transparent); }
  .pill .mark { width:24px; height:24px; border-radius:50%; display:flex; align-items:center; justify-content:center;
                background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 10%, transparent); font-size:.85rem; flex:none; }
  .pill.on { background: color-mix(in srgb, var(--primary-color, #4fa3ff) 22%, transparent);
             border-color: var(--primary-color, #4fa3ff); }
  .pill.on .mark { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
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
        const run = () => this._call("media_player", playing ? "media_pause" : "media_play", { entity_id: this.conf.entity }, void 0, run);
        if (playing) run();
        else this._startPlayback(run, { resume: true });
      });
      $(".next").addEventListener("click", () => {
        this._coming = nowPlaying(this._stateObj).title;
        clearTimeout(this._comingTimer);
        this._comingTimer = setTimeout(() => {
          this._coming = null;
          this._updateNowPlaying();
        }, 6e3);
        this._updateNowPlaying();
        call("media_next_track").then((ok) => {
          if (!ok) {
            this._coming = null;
            this._updateNowPlaying();
          }
        });
      });
      $(".power").addEventListener("click", async () => {
        await Promise.all(powerCalls(speakerPower(this._hass, this.conf), this.conf.entity).map(([d, svc, data, target]) => this._call(d, svc, data, target)));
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
      holdRange(input, () => this._renderVolume());
      input.addEventListener("input", () => pct.textContent = `${Math.round(input.value * 100)}%`);
      input.addEventListener("change", () => {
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
        if (!input || input._held) return;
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
      if (this._coming && this._coming !== np.title) this._coming = null;
      root.querySelector(".title").textContent = this._coming ? "Nast\u0119pny utw\xF3r\u2026" : np.title;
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
        host.innerHTML = `<div class="grid">${this._list.items.map((p) => ({ ...p, image: safeImageUrl(p.image) })).map(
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
            this._startPlayback(run).then((started2) => {
              if (started2 === false && this._alert && ["conflict", "locked"].includes(this._alert.kind)) {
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

// www/floorplan/media-card.js
init_live();
init_paint();

// www/floorplan/look.js
var cards2 = /* @__PURE__ */ new Set();
var timers = [];
var themeKey = null;
var fontAsked = false;
function loadFont() {
  if (fontAsked || typeof FontFace === "undefined") return;
  fontAsked = true;
  const base = /\/www\/floorplan\//.test(import.meta.url) ? "../../dist/" : "./";
  const files = [
    ["pigment-latin.woff2", "U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122, U+2212"],
    ["pigment-latin-ext.woff2", "U+0100-0130, U+0132-0151, U+0154-02BA, U+1E00-1E9F, U+20A0-20AB"]
  ];
  for (const [file, unicodeRange] of files) {
    const face = new FontFace(
      "Bricolage Grotesque",
      `url("${new URL(base + file, import.meta.url).href}") format("woff2")`,
      { weight: "200 800", display: "swap", unicodeRange }
    );
    document.fonts.add(face);
  }
}
function read2(el) {
  const look = getComputedStyle(el).getPropertyValue("--home-look").trim().replace(/["']/g, "");
  if ((el.getAttribute("look") || "") === look) return;
  if (look) el.setAttribute("look", look);
  else el.removeAttribute("look");
  if (look === "pigment") loadFont();
}
function refreshLooks() {
  timers.forEach(clearTimeout);
  timers = [0, 250, 1500].map((ms) => setTimeout(() => cards2.forEach((el) => {
    if (el.isConnected) read2(el);
    else if (ms === 1500) cards2.delete(el);
  }), ms));
}
function followLook(el, hass) {
  const t = hass && hass.themes;
  const key = t ? `${t.darkMode}|${t.theme}|${JSON.stringify(hass.selectedTheme || "")}|${Object.keys(t.themes || {}).length}` : "";
  const changed = key !== themeKey || t && t !== followLook.themes;
  themeKey = key;
  followLook.themes = t;
  if (!cards2.has(el)) {
    cards2.add(el);
    if (el.isConnected) read2(el);
    refreshLooks();
  } else if (changed) refreshLooks();
}
if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("settheme", refreshLooks);

// www/floorplan/pigment.js
var P = ':host([look="pigment"])';
var INK = "#101715";
var PIGMENTS = {
  teal: ["#17493b", "#bde8d4"],
  blue: ["#184468", "#bcdcf5"],
  pink: ["#7a2a48", "#f9cbda"],
  purple: ["#43346f", "#d9cdf8"],
  indigo: ["#2f3a78", "#cdd5fa"],
  cyan: ["#124c57", "#b9e6ee"],
  green: ["#24502b", "#c6e9c4"],
  orange: ["#6b3a1c", "#fad3b4"],
  amber: ["#5e431a", "#f3dcae"],
  red: ["#74302b", "#f9c9c2"],
  brown: ["#4f3a2a", "#e6d2bf"],
  grey: ["#343c3a", "#d8e0dc"]
};
var pigmentOf = (name) => PIGMENTS[name] || (name ? [`color-mix(in srgb, ${name} 42%, #0d1211)`, `color-mix(in srgb, ${name} 32%, #ffffff)`] : PIGMENTS.grey);
var BASE_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); --on: var(--look-on, var(--h-accent)); --ink: ${INK}; }
  ${P} .card { border:0; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none; }
`;
var ROOM_PIGMENT = `
  ${P} .card { background: var(--deep); color:#fff; padding:0 16px 16px; gap:8px;
    --h-text:#fff; --h-muted: var(--tint); --look-on: var(--tint); --on: var(--tint); --home-tile: rgba(255,255,255,.09); }
  ${P} .card::before { display:none; }
  ${P} .head { display:grid; grid-template-columns: minmax(0,1fr) auto; gap:8px 12px; align-items:start; padding:20px 4px 0; }
  ${P} .head .dot { width:24px; height:24px; background:none; color:#fff; border-radius:0; }
  ${P} .head .dot ha-icon { --mdc-icon-size:24px; }
  ${P} .title { grid-row:2; }
  ${P} .title b { font-size:1.55em; line-height:1.08; letter-spacing:-.025em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  ${P} .title small { font-size:.78em; margin-top:4px; }
  ${P} .clim { grid-area:1 / 2 / 3 / 3; }
  ${P} .clim b { font-size:2.3em; letter-spacing:-.045em; }
  ${P} .clim small { display:block; font-size:.78em; margin-top:5px; }
  ${P} .clim small[data-level] { color: var(--tint); font-weight:500; }
  /* the last day's temperature: a wave; below it the card is a shade darker */
  ${P} .graph, ${P} .graph:empty { display:block; height:44px; margin:-4px -16px 2px; }
  ${P} .graph:empty { height:10px; margin-bottom:6px; }
  ${P} .graph::after { content:''; position:absolute; left:0; right:0; top:100%; height:4000px; background: rgba(0,0,0,.2); pointer-events:none; }
  ${P} .graph .a { fill: rgba(0,0,0,.2); }
  ${P} .graph .t, ${P} .graph .h { display:none; }
  ${P} .chips { gap:8px; }
  ${P} .chip { height:44px; padding:0 14px; border-radius:14px; gap:8px; font-size:.84em; background: var(--home-tile); transition: background-color .2s, color .2s; }
  ${P} .chip .dot, ${P} .chip .dot.on { width:auto; height:auto; background:none; color:inherit; }
  ${P} .chip .dot ha-icon { --mdc-icon-size:19px; }
  ${P} .chip small { color:inherit; font-size:.92em; }
  ${P} .chip.on, ${P} .chip.confirm { background: var(--tint); color: var(--ink); }
  ${P} .chip.confirm small { color:inherit; }
  ${P} .err { color: var(--tint); }
`;
var LIGHTS_PIGMENT = `
  ${P} .tile { transition: background-color .2s, color .2s; border-radius:18px; }
  ${P}([compact]) .tile { border-radius:18px; }
  ${P} .tile::before { display:none; }
  ${P} .tile.on { background: var(--on); color: var(--ink); --h-text: var(--ink); --h-muted: var(--ink); }
  ${P} .ic, ${P} .tile.on .ic { background:none; color:inherit; width:22px; height:22px; }
  ${P} .ic ha-icon { --mdc-icon-size:21px; }
  ${P} .top { align-items:center; }
  ${P} .pct { font-size:.78em; color:inherit; }
  ${P} .bar, ${P} .bar .fill { border-radius:3px; }
  ${P} .bar { height:6px; background: rgba(127,127,127,.3); }
  ${P} .bar::after { inset:-12px -4px -14px; }
  ${P} .bar .fill { background: currentColor; }
  ${P} .sub { color:inherit; }
`.replaceAll(`${P}([compact])`, ':host([look="pigment"][compact])') + `
  :host([look="pigment"][compact]) .grid { grid-template-columns: repeat(2, minmax(0,1fr)); }
  :host([look="pigment"][compact]) .tile:last-child:nth-child(odd) { grid-column: 1 / -1; }
  :host([look="pigment"][compact]) .tile { padding:13px 14px 14px; }
  :host([look="pigment"][compact]) .tile.on { background: var(--on); }
  :host([look="pigment"][compact]) .tile .ic { width:22px; height:22px; }
  :host([look="pigment"][compact]) .tile .ic ha-icon { --mdc-icon-size:21px; }
  :host([look="pigment"][compact]) .name { font-size:.88em; margin-top:8px; }
  :host([look="pigment"][compact]) .bar { height:6px; border-radius:3px; margin-top:9px; }
  :host([look="pigment"][compact]) .sub { font-size:.72em; margin-top:0; padding-top:0; min-height:15px; line-height:15px; }
`;
var CLIMATE_PIGMENT = `
  ${P} .row { border-radius:18px; border:0; box-shadow:none; transition: background-color .2s, color .2s; }
  ${P} .row::before { display:none; }
  ${P} .row, ${P} .row[data-tone] { --tone: currentColor; --tone-text: inherit; }
  ${P} .row.active[data-tone="heat"] { background:#ffc9ae; }
  ${P} .row.active[data-tone="cool"] { background:#bfddf7; }
  ${P} .row.active[data-tone="heat"], ${P} .row.active[data-tone="cool"] { color: var(--ink); --h-text: var(--ink); --h-muted: var(--ink); }
  ${P} .row .dot, ${P} .row:not(.off) .dot, ${P} .row.active .dot { background:none; color:inherit; width:28px; }
  ${P} .row .dot ha-icon { --mdc-icon-size:22px; }
  ${P} .nm b { font-size:.88em; }
  ${P} .nm small, ${P} .row.active .nm small { font-size:.74em; color:inherit; }
  ${P} .step button { border-radius:13px; background: rgba(127,127,127,.24); }
  ${P} .row .step span { font-weight:600; }
  ${P} .row.off .step span { color:inherit; }
  ${P} .bar { height:6px; border-radius:3px; background: rgba(127,127,127,.3); }
  ${P} .row .bar .fill, ${P} .row.active .bar .fill { background: currentColor; }
  ${P} .bar .now { background: currentColor; box-shadow:none; top:-4px; bottom:-4px; }
`;
var WEATHER_PIGMENT = `
  ${P} .card { background:#bcdcf5; color: var(--ink); --h-text: var(--ink); --h-muted:#2b3d49; --home-sun: var(--ink); --home-tile: transparent; --h-accent:#184468; }
  ${P} .temp { font-weight:500; letter-spacing:-.06em; }
  ${P} .card.today .temp { font-size:2.75em; line-height:.85; }
  ${P} .now .big, ${P} .hour ha-icon, ${P} .day ha-icon { color: var(--ink) !important; }
  ${P} .facts span { background: rgba(16,23,21,.08); }
  ${P} .card.today .facts span { background:none; }
  ${P} .card.today .hours { padding:7px 0 2px; }
  ${P} .hour .t { font-weight:600; }
`;
var ALERTS_PIGMENT = `
  ${P} .chip { border:0; border-radius:20px; padding:5px 16px 5px 8px; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .chip .dot { background:none; color:inherit; width:30px; }
  ${P} .chip.small { border-radius:14px; padding:0 8px 0 5px; }
  ${P} .chip.small .dot { width:18px; }
  ${P} .chip.warn { background:#f3dcae; color: var(--ink); }
  ${P} .chip.bad { background:#ffc9ae; color: var(--ink); }
`;
var COMMUTE_PIGMENT = `
  ${P} .box { border:0; box-shadow:none; border-radius:20px; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .box.go { background:#cfea7c; } ${P} .box.care { background:#f3dcae; } ${P} .box.no { background:#ffc9ae; }
  ${P} .box.go, ${P} .box.care, ${P} .box.no { color: var(--ink); --h-text: var(--ink); --h-muted:#36423c; --home-tile: rgba(16,23,21,.08); --c: var(--ink); }
  ${P} .top .dot { background:none; color:inherit; width:36px; height:40px; }
  ${P} .box.go, ${P} .box.care, ${P} .box.no { --h-accent: var(--ink); --h-accent-text: var(--ink); }
  ${P} .box .radar { --h-accent:#cfea7c; --h-text:#f1f5f2; --h-muted:#a3afa9; }
  ${P} .ride.dry, ${P} .ride.wet, ${P} .ride.bad { --c: var(--ink); }
`;
var PRINTER_PIGMENT = `
  ${P} .card::before { display:none; }
  ${P} .view { background:#232d2a; }
  ${P} .pct { font-size:3.6em; font-weight:500; letter-spacing:-.06em; line-height:.9; }
  ${P} .pct small { font-size:.4em; color:inherit; }
  ${P} .ib { border-radius:14px; background:#232d2a; }
  ${P} .ib.on { background: var(--h-accent); color: var(--ink); }
  ${P} .ticks i.on, ${P} .ticks i.now { border-radius:3px; }
  ${P} .t, ${P} .sp.one { background:#232d2a; }
  ${P} .t .tb i { background:#ff8a5c; }
  ${P} .btn { border-radius:16px; background:#232d2a; }
  ${P} .btn.primary { background: var(--h-accent); }
  ${P} .btn.stop.confirm { background:#ffc9ae; color: var(--ink); }
  ${P} .speed { border-radius:16px; background:#232d2a; }
  ${P} .speed button.on { background:#f1f5f2; color: var(--ink); box-shadow:none; }
`;
var PROXMOX_PIGMENT = `
  ${P} .m { background:#232d2a; }
  ${P} .m b { font-weight:600; }
  ${P} .m .l { stroke:#f1f5f2; } ${P} .m .f { fill:#f1f5f2; }
  ${P} .bar i { background:#f1f5f2; }
  ${P} .bar.warn i, ${P} .bar.bad i { background:#ff8a5c; }
`;
var DOCK_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); }
  ${P} nav, ${P} .menu { background: var(--home-dock-background, #232d2a); border:0; box-shadow: 0 10px 30px rgba(0,0,0,.45); -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} button { color:#f1f5f2; }
  ${P} nav span { font-size:12px; letter-spacing:0; }
  ${P} button.on { background:#f1f5f2; color:${INK}; }
`;
var TABS_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); }
  ${P} .switch { border:0; background:#232d2a; }
  ${P} button.on { background:#f1f5f2; color:${INK}; }
`;
var PLAN_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); }
  ${P} svg.plan { background:#18201e; }
  ${P} .room { fill:#232d2a; stroke:#2b3633; }
  ${P} .door { stroke:#18201e; }
`;
var MEDIA_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); }
  ${P} ha-card { background:#18201e !important; border:0; box-shadow:none; --mh-mark: var(--mh-accent); --mh-on-mark:${INK}; }
  ${P} ha-card::after { display:none; }
  ${P} .art { border-radius:18px; box-shadow:none; }
  ${P} .title { font-size:1.3em; font-weight:600; letter-spacing:-.025em; line-height:1.12; }
  ${P} .speaker-btn { height:28px; border-radius:10px; background:#232d2a; color:#f1f5f2; }
  ${P} .controls .play { width:58px; border-radius:17px; background: var(--mh-accent); color:${INK}; }
  ${P} .controls .play:hover { background: var(--mh-accent); }
  ${P} .bar, ${P} .bar .fill { border-radius:3px; }
  ${P} .bar { height:6px; background:#232d2a; }
  ${P} .bar .fill { background:#f1f5f2; }
  ${P} .volume input { --fill:#a3afa9; --rest:#2b3633; }
  ${P} .speakers { background:#101715; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .sp.current { background:#232d2a; }
  ${P} .tab.on { background:#f1f5f2; color:${INK}; }
  ${P} .tile { background:#232d2a; border:0; border-radius:14px; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .tile .cover { box-shadow:none; }
  ${P} .tile .cover.plain { background:#101715; }
  ${P} .tile.on, ${P} .tile.starting { background: var(--mh-accent); color:${INK}; }
  ${P} .tile.on .ts, ${P} .tile.starting .ts, ${P} .tile.on .badge, ${P} .tile.starting .badge { color:${INK}; }
`;
var SHORTCUTS_PIGMENT = `
  ${P} button { border:0; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none; background: var(--deep); color:#fff; }
  ${P} button ha-icon { color: var(--tint); }
  ${P} button i { background: var(--tint); }
`;
var SHOPPING_PIGMENT = `
  ${P} { --ring-in:#0d1211; }
  ${P} .find, ${P} .rail, ${P} .side, ${P} .group, ${P} .empty { border:0; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .group { background: var(--deep); color:#fff; --plate: rgba(255,255,255,.1); }
  ${P} .group h2 { color: var(--tint); font-weight:500; }
  ${P} .basket { background: var(--card-background-color); color: var(--h-text); }
  ${P} .basket h2 { color: var(--h-text); }
`;

// www/floorplan/home/pages.js
var rooms = /* @__PURE__ */ new Set();
var leads = /* @__PURE__ */ new Set();
var pager = null;
function nextStart({ prev, prevHeight = 0, top, view, lead, tail: tail2 }) {
  return Math.max(top - lead, prev + Math.max(view, prevHeight ? prevHeight + lead + tail2 : 0));
}
var pagesFit = (width, height) => width < 768 && height >= 480;
var parentOf = (el) => el.assignedSlot || el.parentElement || el.getRootNode() && el.getRootNode().host || null;
function scrollerOf(el) {
  for (let p = parentOf(el); p && p !== document.body && p !== document.documentElement; p = parentOf(p)) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}
var roomList = () => [...rooms].filter((el) => el.isConnected && el.getClientRects().length).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
function goToRoom(el) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!pager || !pager.go(el, calm)) el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
}
function addRoom(el) {
  rooms.add(el);
  if (pager) pager.queue();
}
function dropRoom(el) {
  rooms.delete(el);
  if (pager) pager.queue();
}
function addLead(el) {
  leads.add(el);
  if (pager) pager.queue();
}
function dropLead(el) {
  leads.delete(el);
  if (pager) pager.queue();
}
var LAYER_CSS = "position:absolute; left:0; top:0; width:1px; height:0; pointer-events:none; visibility:hidden;";
var MAX_FIT = 5;
function fitRoom(el, view) {
  const min = parseFloat(getComputedStyle(el).minHeight) || 0;
  const key = `${el.offsetWidth}|${view}|${min}|${el.fitKey}`;
  if (el._fitted === key && el._fittedHeight === el.offsetHeight) return;
  for (let level2 = 0; level2 <= MAX_FIT; level2++) {
    el.fit = level2;
    if (el.offsetHeight <= min + 1) break;
  }
  el._fitted = key;
  el._fittedHeight = el.offsetHeight;
}
var LEAD_FIT = 4;
function fitLeads(list, zero, limit) {
  if (!list.length || list.some((el) => el.fitPause)) return;
  const end = () => Math.round(Math.max(...list.map((el) => el.getBoundingClientRect().bottom)) - zero);
  const key = () => `${limit}|${list.length}|${list[0].offsetWidth}|${end()}|${list.map((el) => el.offsetHeight)}`;
  if (fitLeads.last === key()) return;
  for (let level2 = 0; level2 <= LEAD_FIT; level2++) {
    list.forEach((el) => {
      if (level2) el.setAttribute("fit", level2);
      else el.removeAttribute("fit");
    });
    if (end() <= limit) break;
  }
  fitLeads.last = key();
}
var TAIL = 92;
function startPages(paused = () => false) {
  if (pager) pager.stop();
  let frame = 0;
  let scroller = null;
  let layer = null;
  let dots = null;
  let list = [];
  let starts = [];
  const snapEl = () => scroller || document.documentElement;
  const view = () => scroller ? scroller.clientHeight : window.innerHeight;
  const scrolled = () => scroller ? scroller.scrollTop : window.scrollY;
  const clear = () => {
    for (const el of rooms) {
      el.removeAttribute("page");
      el.fit = 0;
      el._fitted = null;
      el.style.removeProperty("margin-top");
    }
    leads.forEach((el) => {
      el.removeAttribute("fit");
      el.removeAttribute("page");
    });
    fitLeads.last = null;
    if (layer) layer.remove();
    if (dots) dots.remove();
    if (list.length) snapEl().style.removeProperty("scroll-snap-type");
    layer = null;
    dots = null;
    list = [];
  };
  const mark = () => {
    if (!dots) return;
    const at = scrolled() + view() / 2;
    let on2 = 0;
    starts.forEach((s, i) => {
      if (s <= at) on2 = i;
    });
    [...dots.children].forEach((d, i) => {
      d.style.opacity = i === on2 ? "1" : ".32";
      d.style.height = i === on2 ? "16px" : "6px";
    });
  };
  const layout = () => {
    frame = 0;
    if (from || release != null) return;
    const shown2 = [...rooms].filter((el) => el.isConnected && el.getClientRects().length);
    if (paused() || !shown2.length || !pagesFit(window.innerWidth, window.innerHeight)) {
      clear();
      return;
    }
    shown2.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    if (!layer || !layer.isConnected || shown2.length !== list.length || shown2.some((el, i) => el !== list[i])) {
      clear();
      list = shown2;
      scroller = scrollerOf(list[0]);
      if (scroller && getComputedStyle(scroller).position === "static") scroller.style.position = "relative";
      layer = document.createElement("div");
      layer.style.cssText = LAYER_CSS;
      layer.innerHTML = "<i></i>".repeat(list.length + 1);
      (scroller || document.body).appendChild(layer);
      dots = document.createElement("div");
      dots.style.cssText = "position:fixed; z-index:4; right:3px; top:50%; transform:translateY(-50%); display:flex; flex-direction:column; gap:6px; pointer-events:none;";
      dots.setAttribute("aria-hidden", "true");
      const color = getComputedStyle(list[0]).getPropertyValue("--primary-text-color").trim() || "#888";
      dots.innerHTML = "<i></i>".repeat(list.length + 1);
      for (const d of dots.children) d.style.cssText = `display:block; width:5px; border-radius:3px; background:${color}; transition: height .2s, opacity .2s;`;
      document.body.appendChild(dots);
      list.forEach((el) => el.setAttribute("page", ""));
    }
    const vh = view();
    list.forEach((el) => fitRoom(el, vh));
    const first = list[0].getBoundingClientRect().top;
    const before = [...leads].filter((el) => el.isConnected && el.getClientRects().length && el.getBoundingClientRect().top < first);
    before.forEach((el) => el.setAttribute("page", ""));
    fitLeads(before, layer.getBoundingClientRect().top, vh - 84 - bottomInset(list[0]));
    const probe = list[0];
    const inset = parseFloat(getComputedStyle(probe).scrollMarginTop) || 0;
    const lead = 12 + inset;
    const zero = layer.getBoundingClientRect().top;
    starts = [0];
    list.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const margin = parseFloat(el.style.marginTop) || 0;
      const own = r.top - zero - margin;
      starts.push(nextStart({ prev: starts[i], prevHeight: i ? list[i - 1].offsetHeight : 0, top: own, view: vh, lead, tail: TAIL + bottomInset(el) }));
      const want = Math.max(0, Math.round(starts[i + 1] + lead - own));
      if (Math.abs(want - margin) > 1) el.style.marginTop = `${want}px`;
    });
    [...layer.children].forEach((m, i) => {
      const next = starts[i + 1];
      const height = next != null ? next - starts[i] : Math.max(vh, list[i - 1].offsetHeight + lead + TAIL + bottomInset(list[i - 1]));
      m.style.cssText = `position:absolute; left:0; width:1px; top:${starts[i]}px; height:${height}px; scroll-snap-align:start; scroll-snap-stop:always;`;
    });
    const free = before.some((el) => el.fitPause) && starts[1] > vh + 12;
    snapEl().style.scrollSnapType = free ? "none" : "y mandatory";
    mark();
  };
  const bottomInset = (el) => parseFloat(getComputedStyle(el).scrollMarginBottom) || 0;
  const queue = () => {
    if (!frame) frame = requestAnimationFrame(layout);
  };
  const sizes = new ResizeObserver(queue);
  sizes.observe(document.body);
  const watch = () => [...rooms, ...leads].forEach((el) => sizes.observe(el));
  watch();
  let from = null;
  let release = null;
  const hold = (i) => {
    if (!layer || release === i) return;
    if (release != null && layer.children[release]) layer.children[release].style.scrollSnapAlign = "start";
    release = i;
    if (i != null) layer.children[i].style.scrollSnapAlign = "none";
  };
  let back = 0;
  const onTouch = (e) => {
    clearTimeout(back);
    hold(null);
    if (!layer || e.touches.length !== 1) {
      from = null;
      return;
    }
    const y = scrolled();
    let i = 0;
    starts.forEach((s, n3) => {
      if (s <= y + 2) i = n3;
    });
    const end = (starts[i + 1] != null ? starts[i + 1] : Infinity) - view();
    const near = Math.min(60, Math.max(12, (end - starts[i]) / 2));
    from = { y, i, top: y <= starts[i] + near, bottom: y >= end - near };
  };
  const onLift = () => {
    from = null;
    clearTimeout(back);
    back = setTimeout(() => hold(null), 900);
  };
  const onScroll = () => {
    if (from) {
      const d = scrolled() - from.y;
      hold(d > 36 && from.bottom || d < -36 && from.top && from.i > 0 ? from.i : null);
    }
    mark();
  };
  window.addEventListener("touchstart", onTouch, { passive: true, capture: true });
  window.addEventListener("touchend", onLift, { passive: true, capture: true });
  window.addEventListener("touchcancel", onLift, { passive: true, capture: true });
  window.addEventListener("resize", queue);
  window.addEventListener("scroll", onScroll, { passive: true, capture: true });
  const timer3 = setInterval(() => {
    watch();
    queue();
  }, 1e3);
  queue();
  const me = {
    queue,
    go(el, calm) {
      const i = list.indexOf(el);
      if (i < 0) return false;
      (scroller || window).scrollTo({ top: starts[i + 1], behavior: calm ? "auto" : "smooth" });
      return true;
    },
    stop() {
      cancelAnimationFrame(frame);
      clearInterval(timer3);
      clearTimeout(back);
      window.removeEventListener("touchstart", onTouch, { capture: true });
      window.removeEventListener("touchend", onLift, { capture: true });
      window.removeEventListener("touchcancel", onLift, { capture: true });
      sizes.disconnect();
      window.removeEventListener("resize", queue);
      window.removeEventListener("scroll", onScroll, { capture: true });
      clear();
      if (pager === me) pager = null;
    }
  };
  pager = me;
  return me.stop;
}
var PAGE_STYLE = `
  :host([page]) { display:flex; flex-direction:column; box-sizing:border-box;
    scroll-margin-top: env(safe-area-inset-top, 0px); scroll-margin-bottom: env(safe-area-inset-bottom, 0px);
    min-height: calc(100vh - 104px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
    min-height: calc(100svh - 104px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)); }
  :host([page]) .card { flex:1; }
  /* the temperature takes the room that is left, the switches sit low, near the thumb */
  :host([page]) .graph:not(:empty) { flex:1 1 46px; min-height:46px; max-height:none; }
  :host([page]) .graph:empty { display:block; flex:1 1 0; }
  :host([page]) .graph svg { position:absolute; inset:auto 0 0; height:min(100%, 170px); }
  /* tighter steps, set by fitRoom */
  :host([page][fit]) .graph:not(:empty) { flex-basis:26px; min-height:26px; }
  :host([page][fit]) .cam:not(.on) { aspect-ratio:auto; height:58px; }
  :host([page][fit]) .cam .play { flex-direction:row; justify-content:flex-start; gap:12px; padding:0 12px; }
  :host([page][fit]) .cam .play i { width:38px; height:38px; }
  :host([page][fit]) .cam .play i ha-icon { --mdc-icon-size:22px; }
  :host([page][fit]) .cam .play small { margin:0 0 0 auto; }
  :host([page][fit="2"]) .chip:not(.confirm):not(.vac) small, :host([page][fit="3"]) .chip:not(.confirm):not(.vac.on) small,
  :host([page][fit="4"]) .chip:not(.confirm):not(.vac.on) small { display:none; }
  :host([page][fit="2"]) .chip, :host([page][fit="3"]) .chip, :host([page][fit="4"]) .chip { height:40px; }
  :host([page][fit="3"]) .card, :host([page][fit="4"]) .card { gap:6px; padding-bottom:10px; }
  :host([page][fit="3"]) .chip, :host([page][fit="4"]) .chip { padding:0 10px 0 8px; }
  :host([page][fit="4"]) .head { padding-top:12px; }
  :host([page][fit="4"]) .head .dot, :host([page][fit="4"]) .graph { display:none; }
`;
var FIT_LIGHTS = `
  :host([compact][fit]) .tile { display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:0 8px; padding:12px 12px 13px; min-height:58px; box-sizing:border-box; }
  :host([compact][fit]) .top { display:contents; }
  :host([compact][fit]) .tile .ic { grid-area:1 / 1; }
  :host([compact][fit]) .name { grid-area:1 / 2; margin:0; }
  :host([compact][fit]) .pct { grid-area:1 / 3; }
  :host([compact][fit]) .bar { grid-area:2 / 1 / 3 / 4; margin-top:9px; }
  :host([compact][fit]) .sub { display:none; }
  :host([compact][fit="3"]) .tile, :host([compact][fit="4"]) .tile { padding:8px 10px 9px; min-height:46px; }
  :host([compact][fit="3"]) .bar, :host([compact][fit="4"]) .bar { margin-top:6px; }
  :host([compact][fit="3"]) .grid, :host([compact][fit="4"]) .grid { gap:6px; }
`;
var FIT_CLIMATE = `
  .short { display:none; }
  :host([compact][fit]) .bar { display:none; }
  :host([compact][fit]) .in { box-sizing:border-box; height:58px; padding:0 12px; align-content:center; }
  :host([compact][fit]) .dot::after { inset:-12px -6px; }
  :host([compact][fit="4"]) .in, :host([compact][fit="5"]) .in { height:48px; }
  :host([compact][fit="4"]) .grid, :host([compact][fit="5"]) .grid { gap:6px; }
  @container (max-width: 249px) {
    :host([compact][fit]) .in { padding:0 10px; }
    :host([compact][fit]) .row:not(.open) .step, :host([compact][fit]) .row.open .dot, :host([compact][fit]) .row.open .nm { display:none; }
    :host([compact][fit]) .full { display:none; }
    :host([compact][fit]) .short { display:inline; }
    :host([compact][fit]) .nm { align-self:stretch; }
  }
`;
var since = (n3, css3) => [1, 2, 3, 4].slice(n3 - 1).map((i) => css3.replaceAll("@", `:host([fit="${i}"])`)).join("\n");
var LEAD_WEATHER = since(1, `
  @ .card.today { padding:10px 14px 9px; }
  @ .card.today .hours { margin-top:4px; padding:5px 0 0; }`) + since(2, `
  @ .card.today .hour .p { display:none; }`) + since(3, `
  @ .card.today .temp { font-size:2.1em; }`) + since(4, `
  @ .card.today .hours { display:none; }`);
var LEAD_SHORTCUTS = since(2, `
  @ button { height:46px; gap:1px; border-radius:15px; }
  @ button ha-icon { --mdc-icon-size:18px; }`);
var LEAD_COMMUTE = since(1, `
  @ .box:not(.open) .say b, @ .box:not(.open) .say span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  @ .box:not(.open) .say b { font-size:.88em; }
  @ .box:not(.open) .say span { font-size:.78em; }
  @ .box:not(.open) .top { padding-top:5px; padding-bottom:5px; }`);
var LEAD_MEDIA = since(1, `
  @ .title { -webkit-line-clamp:1; font-size:1.1em; }
  @ .progress { margin-top:6px; }`) + since(2, `
  @ .hero { padding-top:8px; padding-bottom:0; }
  @ .browse { padding-bottom:8px; }
  @ .tabbar { margin-bottom:2px; }
  @ .meta { min-height:0; gap:1px; }`) + since(3, `
  @ .art { width:54px; height:54px; }
  @ .controls .play { height:40px; }
  @ .controls { margin-top:-2px; }
  @ .pane { min-height:0; }`) + `
  :host([data-keep]) ha-card { height:var(--keep); display:flex; flex-direction:column; }
  :host([data-keep]) .hero { flex:none; }
  :host([data-keep][data-speakers]) .deck, :host([data-keep][data-speakers]) .browse { display:none !important; }
  :host([data-keep][data-speakers]) .speakers { flex:1 1 0; min-height:0; overflow-y:auto; overscroll-behavior:contain; display:flex; flex-direction:column; padding:4px 6px; margin:6px 10px 10px; }
  :host([data-keep]) .speakers .how { order:1; }
  :host([data-keep]) .sp { flex:none; padding:3px 6px; }
  :host([data-keep]) .sp .nm { min-height:26px; }
  :host([data-keep]) .sp .vol, :host([data-keep]) .sp .vol input { height:25px; }
  :host([data-keep]) .browse { flex:1 1 0; min-height:0; overflow-y:auto; overscroll-behavior:contain; }
  :host([data-keep]) .results { max-height:none; overflow:visible; }
  :host([data-keep]) ha-card:has(.search input:not(:placeholder-shown)) .deck { display:none; }
`;

// www/floorplan/media-card.js
init_plan_render();
var F = {
  PAUSE: 1,
  SEEK: 2,
  VOLUME_SET: 4,
  VOLUME_MUTE: 8,
  PREVIOUS: 16,
  NEXT: 32,
  PLAY_MEDIA: 512,
  STOP: 4096,
  CLEAR_PLAYLIST: 8192,
  PLAY: 16384,
  SHUFFLE: 32768,
  REPEAT: 262144,
  GROUPING
};
var has = (stateObj, bit) => !!stateObj && ((stateObj.attributes.supported_features || 0) & bit) !== 0;
function normalizeSpeakers(config) {
  const list = config.entities || (config.entity ? [config.entity] : []);
  return list.map((e) => typeof e === "string" ? { entity: e } : { ...e }).filter((e) => e && typeof e.entity === "string" && e.entity.startsWith("media_player."));
}
function normalizeStations(list = []) {
  return (list || []).filter((s) => s && (s.url || s.uri || s.script || s.service || s.media_content_id || s.search)).map((s, i) => {
    const name = s.name || s.url || s.uri || s.script || `Stacja ${i + 1}`;
    const base = {
      name,
      icon: s.icon || "mdi:radio",
      image: s.image || null,
      match: s.match || null,
      colors: s.color ? [s.color, s.color] : null
    };
    if (s.search) return { ...base, kind: "search", query: s.search === true ? name : String(s.search) };
    if (s.script) return { ...base, kind: "script", script: s.script };
    if (s.service) return { ...base, kind: "service", service: s.service, data: s.data || {} };
    if (s.uri) return { ...base, kind: "ma", uri: s.uri };
    return { ...base, kind: "url", url: s.url || s.media_content_id, type: s.media_content_type || "music" };
  });
}
function stationCalls(station, entity) {
  const me = { entity_id: entity };
  switch (station.kind) {
    case "script":
      return [["script", "turn_on", { variables: { entity_id: entity } }, { entity_id: station.script }]];
    case "service": {
      const [domain, service] = station.service.split(".");
      return [[domain, service, station.data, me]];
    }
    case "ma":
      return [["music_assistant", "play_media", { media_id: station.uri, media_type: "radio", enqueue: "replace" }, me]];
    default:
      return [["media_player", "play_media", { media_content_id: station.url, media_content_type: station.type }, me]];
  }
}
function activeStationIndex(stations, stateObj) {
  if (!stateObj || !["playing", "paused", "buffering"].includes(stateObj.state)) return -1;
  const a = stateObj.attributes;
  const id = String(a.media_content_id || "");
  const text = [a.media_title, a.media_artist, a.media_album_name, a.media_channel, a.app_name].filter(Boolean).join(" ").toLowerCase();
  return stations.findIndex((s) => {
    if (s.url && id && id === s.url) return true;
    if (s.uri && id && id === s.uri) return true;
    const needle = String(s.match || s.name).toLowerCase();
    return needle.length > 2 && text.includes(needle);
  });
}
var ACTIVE = ["playing", "paused", "buffering"];
var isMaPlayer = (hass, id) => !!(hass.entities && hass.entities[id] && hass.entities[id].platform === "music_assistant");
function pickSpeaker(hass, speakers, picked) {
  const ok = (id) => id && hass.states[id] && hass.states[id].state !== "unavailable";
  if (picked && hass.states[picked] && speakers.some((s) => s.entity === picked)) return picked;
  const by = (states) => speakers.find((s) => ok(s.entity) && states.includes(hass.states[s.entity].state));
  const found = by(["playing", "buffering"]) || by(["paused"]) || speakers.find((s) => ok(s.entity) && isMaPlayer(hass, s.entity)) || speakers.find((s) => ok(s.entity)) || speakers[0];
  return found ? found.entity : null;
}
function pickSession(hass, speakers, picked, fallback) {
  const st = picked && speakers.some((s) => s.entity === picked) ? hass.states[picked] : null;
  if (st && st.state !== "unavailable" && nowPlayingInfo(hass.states[leaderOf(hass, picked)]).active) return picked;
  const playing = speakers.find((s) => hass.states[s.entity] && ["playing", "buffering"].includes(hass.states[s.entity].state));
  if (playing) return leaderIn(hass, speakers, playing.entity);
  if (st && st.state !== "unavailable") return picked;
  return pickSpeaker(hass, speakers, fallback);
}
var leaderIn = (hass, speakers, id) => {
  const lead = leaderOf(hass, id);
  return speakers.some((s) => s.entity === lead) ? lead : id;
};
function moveKind(hass, from, to) {
  const lead = hass.states[from];
  if (from === to || !nowPlayingInfo(lead).active) return "pick";
  const other = (id) => !!(hass.entities && hass.entities[id]) && !isMaPlayer(hass, id);
  return other(from) || other(to) ? "foreign" : "move";
}
function groupVolumes(hass, members, from, to) {
  return members.filter((id) => hass.states[id] && typeof hass.states[id].attributes.volume_level === "number").map((id) => [id, Math.round(Math.max(0, Math.min(1, hass.states[id].attributes.volume_level + to - from)) * 100) / 100]);
}
function leaderOf(hass, entity) {
  const st = hass.states[entity];
  const members = st && st.attributes.group_members || [];
  return members.length > 1 && hass.states[members[0]] ? members[0] : entity;
}
function speakerName(hass, speakers, entity) {
  const conf = speakers.find((s) => s.entity === entity);
  const st = hass.states[entity];
  return conf && conf.name || st && st.attributes.friendly_name || entity;
}
function nowPlayingInfo(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  const active = !!stateObj && (ACTIVE.includes(stateObj.state) || ["idle", "on", "standby"].includes(stateObj.state) && !!a.media_title);
  return {
    active,
    playing: !!stateObj && stateObj.state === "playing",
    title: active ? a.media_title || a.media_channel || a.app_name || "Bez tytu\u0142u" : "Nic nie gra",
    artist: active ? a.media_artist || a.media_album_artist || "" : "",
    album: active ? a.media_album_name || "" : "",
    picture: active ? safeImageUrl(a.entity_picture_local || a.entity_picture, stateObj) : null,
    volume: typeof a.volume_level === "number" ? a.volume_level : 0,
    muted: !!a.is_volume_muted,
    shuffle: !!a.shuffle,
    repeat: a.repeat || "off"
  };
}
function mediaProgress(stateObj, now = Date.now()) {
  const a = stateObj && stateObj.attributes || {};
  const duration2 = Number(a.media_duration) || 0;
  let position = Number(a.media_position) || 0;
  if (stateObj && stateObj.state === "playing" && a.media_position_updated_at) {
    const since2 = (now - new Date(a.media_position_updated_at).getTime()) / 1e3;
    if (since2 > 0) position += since2;
  }
  if (duration2) position = Math.min(position, duration2);
  return { position, duration: duration2, pct: duration2 ? Math.max(0, Math.min(100, position / duration2 * 100)) : 0 };
}
function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s % 3600 / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
var nextRepeat = (r) => ({ off: "all", all: "one", one: "off" })[r] || "off";
function imageOf(item) {
  const img = item.image || item.metadata && item.metadata.images && item.metadata.images[0];
  if (!img) return null;
  return typeof img === "string" ? img : img.path || img.url || null;
}
function artistsOf(item) {
  const list = item.artists || (item.artist ? [item.artist] : []);
  return list.map((a) => typeof a === "string" ? a : a && a.name).filter(Boolean).join(", ");
}
function libraryItem(item) {
  const type = item.media_type || "track";
  return {
    uri: item.uri,
    name: item.name || item.uri,
    type,
    image: imageOf(item),
    subtitle: type === "track" || type === "album" ? artistsOf(item) : type === "playlist" ? item.owner || "" : ""
  };
}
var SEARCH_SECTIONS = [
  ["tracks", "Utwory"],
  ["albums", "Albumy"],
  ["artists", "Wykonawcy"],
  ["playlists", "Playlisty"],
  ["radio", "Radio"]
];
function searchSections(response) {
  const r = response || {};
  return SEARCH_SECTIONS.map(([key, label]) => ({ key, label, items: (r[key] || []).map(libraryItem) })).filter((s) => s.items.length);
}
function playItemCall(item, entity) {
  return [
    "music_assistant",
    "play_media",
    { media_id: item.uri, media_type: item.type, enqueue: item.type === "track" ? "play" : "replace" },
    { entity_id: entity }
  ];
}
function maPanelUrl(hass, configured) {
  if (configured) return configured;
  const panels = hass && hass.panels || {};
  const hit = Object.values(panels).find((p) => /music[ _-]?assistant/i.test(`${p.title || ""} ${p.url_path || ""}`));
  return hit ? `/${hit.url_path}` : null;
}
var TABS = {
  radio: { label: "Radio", icon: "mdi:radio" },
  playlists: { label: "Playlisty", icon: "mdi:playlist-music" },
  albums: { label: "Albumy", icon: "mdi:album" },
  artists: { label: "Wykonawcy", icon: "mdi:account-music" },
  tracks: { label: "Ulubione", icon: "mdi:heart" },
  search: { label: "Szukaj", icon: "mdi:magnify" }
};
function visibleTabs(config, { stations, ma }) {
  const wanted = config.tabs || ["radio", "playlists", "albums", "artists", "search"];
  return wanted.filter((t) => TABS[t] && (t === "radio" ? stations > 0 || ma : ma));
}
async function maLibrary(hass, entryId, mediaType, limit) {
  const res = await hass.callWS({
    type: "call_service",
    domain: "music_assistant",
    service: "get_library",
    service_data: {
      config_entry_id: entryId,
      media_type: mediaType,
      limit,
      ...mediaType === "track" ? { favorite: true } : {},
      order_by: mediaType === "artist" ? "name" : "last_played_desc"
    },
    return_response: true
  });
  return (res && res.response && res.response.items || []).map(libraryItem);
}
function stopTargets(hass, target, speakers, extra = []) {
  const st = hass.states[target];
  const group = /* @__PURE__ */ new Set([target, ...st && st.attributes.group_members || []]);
  const ids2 = [...speakers.map((s) => s.entity), ...extra || []];
  return [...new Set(ids2)].filter((id) => !group.has(id) && hass.states[id] && ["playing", "buffering"].includes(hass.states[id].state) && !(hass.states[id].attributes.group_members || []).includes(target));
}
async function maRadioUri(hass, entryId, query) {
  const res = await hass.callWS({
    type: "call_service",
    domain: "music_assistant",
    service: "search",
    service_data: { config_entry_id: entryId, name: query, media_type: ["radio"], limit: 5 },
    return_response: true
  });
  const list = res && res.response && res.response.radio || [];
  const want = query.toLowerCase();
  const hit = list.find((r) => String(r.name || "").toLowerCase() === want) || list[0];
  return hit ? hit.uri : null;
}
async function maSearch(hass, entryId, name, limit = 8) {
  const res = await hass.callWS({
    type: "call_service",
    domain: "music_assistant",
    service: "search",
    service_data: { config_entry_id: entryId, name, limit },
    return_response: true
  });
  return searchSections(res && res.response);
}
var TAB_TYPE = { radio: "radio", playlists: "playlist", albums: "album", artists: "artist", tracks: "track" };
var STYLE2 = `
  :host { display:block; font-size: var(--media-hub-font-size, 16.5px); --mh-accent: var(--primary-color, #5b6cf0); }
  ha-card { overflow:hidden; position:relative; }
  button { font:inherit; color:inherit; background:none; border:0; padding:0; cursor:pointer; }
  ha-icon { --mdc-icon-size: 20px; display:inline-flex; }

  /* A dark card with a soft wash of the cover's colours; a clear cover, the text beside it,
     then progress, controls and volume in one even column. */
  ha-card { position:relative; overflow:hidden; isolation:isolate; color:#fff;
            /* the card is dark in both themes: a lighter accent for marks, dark text on it */
            --mh-mark: color-mix(in srgb, var(--mh-accent) 60%, #fff); --mh-on-mark: #14161f;
            --primary-text-color:#fff; --secondary-text-color: rgba(255,255,255,.66); --divider-color: rgba(255,255,255,.08);
            /* no cover: the theme's accent, so the card belongs to the dashboard */
            background: linear-gradient(140deg, color-mix(in srgb, var(--mh-accent) 42%, rgb(20,24,40)) 0%, rgb(22,26,44) 60%, color-mix(in srgb, var(--mh-accent) 18%, rgb(16,19,32)) 100%) !important;
            /* Mobile Chrome and Safari let blurred or animated children spill over rounded corners:
               cut the card to its own shape. */
            clip-path: inset(0 round var(--ha-card-border-radius, 24px));
            -webkit-mask-image: -webkit-radial-gradient(white, black); }
  /* the cover stays in its square: no picture behind the card */
  .bg { display:none !important; }
  ha-card::after { content:''; position:absolute; inset:0; z-index:0; pointer-events:none;
                   background: linear-gradient(180deg, transparent 0%, rgba(12,14,24,.25) 70%, rgba(12,14,24,.45) 100%); }
  .hero, .speakers, .alert-host, .browse { position:relative; z-index:1; }
  ha-card { container: mh / inline-size; }
  .hero { padding: 12px 14px 4px; display:grid; grid-template-columns: minmax(0,1fr) auto; grid-template-areas: "head icons" "deck deck"; column-gap:8px; }
  .head { grid-area:head; min-width:0; }
  .deck { grid-area:deck; min-width:0; }
  .hero > .icons { grid-area:icons; }

  .head { display:flex; gap:12px; align-items:center; }
  .art { width:64px; height:64px; flex:none; border-radius:12px; background: rgba(255,255,255,.07) center/cover no-repeat;
         box-shadow: 0 8px 22px rgba(0,0,0,.35); display:flex; align-items:center; justify-content:center; color: rgba(255,255,255,.35); }
  .art ha-icon { --mdc-icon-size:28px; }
  .art.empty { box-shadow:none; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.1); color: rgba(255,255,255,.55); }
  .meta { flex:1; min-width:0; min-height:58px; display:flex; flex-direction:column; justify-content:center; gap:3px; }
  .title { font-size:1.08em; font-weight:700; letter-spacing:-.015em; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
  .title:empty { display:none; }
  .sub { font-size:.88em; color: rgba(255,255,255,.62); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sub:has(.artist:empty) { display:none; }
  .album:not(:empty)::before { content:' \xB7 '; }
  .hint { font-size:.82em; color: rgba(255,255,255,.55); }
  .hint:empty { display:none; }
  .speaker-btn { align-self:flex-start; display:inline-flex; align-items:center; gap:5px; margin-top:2px; height:24px; padding:0 10px 0 7px; border-radius:13px;
                 font-size:.76em; font-weight:600; color: rgba(255,255,255,.85); background: rgba(255,255,255,.09); max-width:100%; }
  .speaker-btn:hover, .speaker-btn.open { background: rgba(255,255,255,.16); }
  .speaker-btn ha-icon { --mdc-icon-size:15px; }
  .speaker-btn .sn { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .speaker-btn .count { min-width:16px; height:16px; border-radius:8px; background: var(--mh-mark); color: var(--mh-on-mark); font-size:.85em;
                        display:inline-flex; align-items:center; justify-content:center; padding:0 4px; box-sizing:border-box; }
  .speaker-btn .count:empty { display:none; }
  .icons { align-self:flex-start; flex:none; display:flex; gap:2px; }
  .icons button[hidden] { display:none; }
  .icons button { position:relative; width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; color: rgba(255,255,255,.7); }
  .icons button::after { content:''; position:absolute; inset:-4px -1px; }
  .icons button:hover { background: rgba(255,255,255,.1); color:#fff; }
  .icons ha-icon { --mdc-icon-size:20px; }
  .eq { display:none; align-items:flex-end; gap:2px; height:11px; margin-right:6px; vertical-align:baseline; }
  :host([data-playing]) .eq { display:inline-flex; }
  .eq i { width:3px; border-radius:1px; background: var(--mh-mark); animation: eq 1s ease-in-out infinite; }
  .eq i:nth-child(2) { animation-delay:-.35s; } .eq i:nth-child(3) { animation-delay:-.7s; }
  @keyframes eq { 0%,100% { height:3px; } 50% { height:11px; } }

  .progress { margin-top:10px; font-size:.72em; font-variant-numeric: tabular-nums; }
  .progress .times { display:flex; justify-content:space-between; margin-top:3px; color: rgba(255,255,255,.55); }
  .bar { position:relative; height:4px; border-radius:2px; background: rgba(255,255,255,.14); cursor:pointer; touch-action:none; }
  .bar::before { content:''; position:absolute; inset:-10px 0; }
  .bar .fill { position:absolute; left:0; top:0; bottom:0; border-radius:2px; width:0; background: var(--mh-mark); }
  .bar .knob { position:absolute; top:50%; width:12px; height:12px; margin:-6px 0 0 -6px; border-radius:50%; background:#fff; left:0;
               box-shadow: 0 1px 4px rgba(0,0,0,.4); opacity:0; transition: opacity .15s; }
  .bar:hover .knob, .bar.drag .knob { opacity:1; }
  .bar.static { cursor:default; }
  .bar.static .knob { display:none; }
  .progress.is-live .bar, .progress.is-live .times { visibility:hidden; }

  .controls { display:flex; align-items:center; justify-content:center; gap: clamp(8px, 4cqw, 24px); margin-top:2px; }
  .controls button { flex:none; width:38px; height:38px; border-radius:50%; display:flex; align-items:center; justify-content:center;
                     color: rgba(255,255,255,.88); transition: background .15s, transform .1s; }
  .controls button { position:relative; }
  .controls button::before { content:''; position:absolute; inset:-3px; } /* 44 px to touch */
  .controls button:hover { background: rgba(255,255,255,.08); }
  .controls button:active { transform: scale(.92); }
  .controls button[hidden] { display:none; }
  .controls .prev ha-icon, .controls .next ha-icon { --mdc-icon-size:26px; }
  .controls .play { width:46px; height:46px; background:#fff; color:#14161f; }
  .controls .play:hover { background:#fff; filter: brightness(.94); }
  .controls .play ha-icon { --mdc-icon-size:26px; }

  .volume { display:flex; align-items:center; gap:8px; margin-top:0; }
  .volume button { width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex:none; color: rgba(255,255,255,.75); margin-left:-8px; }
  .volume button:hover { background: rgba(255,255,255,.08); }
  .volume ha-icon { --mdc-icon-size:20px; }
  .volume .pct { width:34px; text-align:right; font-size:.72em; color: rgba(255,255,255,.55); font-variant-numeric: tabular-nums; flex:none; }
  .toggle { color: rgba(255,255,255,.55) !important; position:relative; }
  .toggle.on { color: var(--mh-mark) !important; }
  .toggle.on::after { content:''; position:absolute; bottom:5px; left:50%; width:4px; height:4px; margin-left:-2px; border-radius:50%; background: currentColor; }
  .toggle ha-icon { --mdc-icon-size:21px; }

  /* nothing plays: the same layout, controls greyed out (play still starts the first station) */
  :host([data-idle]) .controls button { opacity:.3; pointer-events:none; }
  :host([data-idle]) .controls .play { opacity:.4; pointer-events:auto; }
  :host([data-idle]) .bar { cursor:default; }
  :host([data-idle]) .bar .fill, :host([data-idle]) .bar .knob { display:none; }
  :host([data-idle]) .progress .times { visibility:hidden; }

  /* Sliders: the whole row takes the pointer; a thin track, a big thumb. */
  input[type=range] { -webkit-appearance:none; appearance:none; flex:1; min-width:0; height:36px; margin:0; padding:0; background:transparent; cursor:pointer; touch-action:none; }
  input[type=range]:focus { outline:none; }
  input[type=range]:focus-visible, button:focus-visible { outline:2px solid var(--mh-mark); outline-offset:1px; }
  input[type=range]::-webkit-slider-runnable-track { height:4px; border-radius:2px;
        background: linear-gradient(to right, var(--fill, rgba(255,255,255,.85)) var(--v, 0%), var(--rest, rgba(255,255,255,.14)) var(--v, 0%)); }
  input[type=range]::-moz-range-track { height:4px; border-radius:2px;
        background: linear-gradient(to right, var(--fill, rgba(255,255,255,.85)) var(--v, 0%), var(--rest, rgba(255,255,255,.14)) var(--v, 0%)); }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:18px; height:18px; margin-top:-7px; border-radius:50%; background:#fff; box-shadow: 0 1px 4px rgba(0,0,0,.45); transition: transform .1s; }
  input[type=range]::-moz-range-thumb { width:18px; height:18px; border:0; border-radius:50%; background:#fff; box-shadow: 0 1px 4px rgba(0,0,0,.45); }
  input[type=range]:active::-webkit-slider-thumb { transform: scale(1.15); }

  @container mh (max-width: 340px) {
    .art { width:56px; height:56px; }
    .controls button { width:34px; height:34px; }
    .controls .play { width:42px; height:42px; }
  }

  /* speakers */
  .speakers { display:none; padding:4px 8px 6px; margin: 0 10px; border-radius:16px; background: rgba(20,18,28,.55); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  :host([data-speakers]) .speakers { display:block; }
  .sp { display:grid; grid-template-columns: 32px 1fr auto; grid-template-areas: "ic name act" "ic vol vol"; column-gap:10px; row-gap:0;
        align-items:center; padding:6px; border-radius:12px; }
  .sp.current { background: color-mix(in srgb, var(--mh-accent) 14%, transparent); }
  /* the icon and the name pick the speaker; the volume row never does */
  .sp .ic, .sp .nm { position:relative; cursor:pointer; }
  .sp .ic::after { content:''; position:absolute; inset:-12px -6px; }
  .sp .nm::after { content:''; position:absolute; inset:-8px 0 -4px; }
  .sp .nm:hover b { text-decoration: underline; text-underline-offset:3px; }
  .sp .ic { grid-area:ic; width:32px; height:32px; border-radius:10px; display:flex; align-items:center; justify-content:center;
            background: rgba(127,127,127,.14); color: var(--secondary-text-color, #9aa3ad); }
  .sp .ic ha-icon { --mdc-icon-size:18px; }
  .sp.playing .ic { color: var(--mh-mark); }
  .sp.current .ic { background: color-mix(in srgb, var(--mh-accent) 25%, transparent); color: var(--mh-mark); }
  .sp .nm { grid-area:name; min-width:0; min-height:30px; text-align:left; display:flex; align-items:center; gap:8px; }
  .sp .nm b { font-weight:500; font-size:.84em; white-space:nowrap; }
  .sp .nm small { font-size:.7em; color: var(--secondary-text-color, #9aa3ad); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sp .link, .sp .off, .speaker-btn { position:relative; }
  .sp .link::after, .sp .off::after { content:''; position:absolute; inset:-12px -4px -5px; } /* clear of the volume below */
  .speaker-btn::after { content:''; position:absolute; inset:-9px -4px; } /* about 40 px to touch */
  .sp .link { grid-area:act; display:flex; align-items:center; gap:4px; font-size:.74em; padding:4px 10px; border-radius:999px;
              border:1px solid var(--divider-color, rgba(127,127,127,.3)); color: var(--secondary-text-color, #9aa3ad); }
  .sp .link ha-icon { --mdc-icon-size:14px; }
  .sp .off { grid-area:act; display:flex; align-items:center; gap:4px; font-size:.74em; padding:4px 10px; border-radius:999px; background: rgba(255,255,255,.12); }
  .sp .off ha-icon { --mdc-icon-size:14px; }
  .speakers .how { padding:6px 8px 4px; font-size:.74em; color: rgba(255,255,255,.62); }
  .sp .link.on { background: var(--mh-mark); border-color: var(--mh-mark); color: var(--mh-on-mark); }
  .sp .link[disabled] { opacity:.35; cursor:not-allowed; }
  .sp .link.busy { opacity:.5; pointer-events:none; }
  .sp .vol input { height:28px; }
  .sp .vol { grid-area:vol; display:flex; align-items:center; gap:8px; height:28px; }
  .sp .vol input { --fill: var(--mh-mark); --rest: rgba(127,127,127,.25); }
  .sp .vol span { width:30px; text-align:right; font-size:.66em; color: var(--secondary-text-color, #9aa3ad); font-variant-numeric: tabular-nums; }
  .sp.unavailable { opacity:.45; pointer-events:none; }

  /* alert */
  .alert { margin:8px 10px 0; padding:8px 10px; border-radius:12px; font-size:.78em; line-height:1.35;
           background: rgba(229,57,53,.12); border:1px solid rgba(229,57,53,.35); display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
  .alert span { flex:1 1 200px; }
  .alert button { font-size:.74em; padding:4px 9px; border-radius:12px; background: rgba(127,127,127,.18); }
  .alert button.primary { background: var(--mh-mark); color: var(--mh-on-mark); }

  /* browse: tabs as quiet text, covers as large pills */
  .browse { padding:2px 14px 12px; }
  .tabbar { display:flex; gap:2px; align-items:center; margin-bottom:6px; }
  .tabs { display:flex; gap:2px; overflow-x:auto; scrollbar-width:none; flex:1; min-width:0; padding:4px 0; margin:-4px 0;
          -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent); padding-right:16px; }
  .tabs::-webkit-scrollbar { display:none; }
  .tab { display:flex; align-items:center; gap:5px; flex:none; position:relative; height:36px; min-width:42px; box-sizing:border-box; justify-content:center; padding:0 11px; border-radius:999px; font-size:.82em;
         color: rgba(255,255,255,.55); transition: background .15s, color .15s; }
  .tab::after { content:''; position:absolute; inset:-4px 0; }
  .tab ha-icon { --mdc-icon-size:18px; }
  .tab:not(.on) .tl { display:none; } /* only the open tab has its name, so all of them fit */
  .tab:hover { color:#fff; background: rgba(255,255,255,.06); }
  .tab.on { color:#fff; background: rgba(255,255,255,.1); }
  .tab.icon { padding:0; }
  .pane { min-height:50px; }
  .grid { display:flex; gap:8px; overflow-x:auto; scrollbar-width:none; padding: 2px 0 4px; scroll-snap-type:x proximity; }
  .grid::-webkit-scrollbar { display:none; }
  .tile { flex:none; display:flex; align-items:center; gap:10px; height:44px; max-width:220px; padding:4px 14px 4px 4px; border-radius:12px;
          background: rgba(20,18,28,.35); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
          color:#fff; text-align:left; scroll-snap-align:start; transition: background .15s; border:1px solid rgba(255,255,255,.06); }
  .tile:hover { background: rgba(255,255,255,.1); }
  .tile .cover { position:relative; width:36px; height:36px; flex:none; border-radius:9px; background:#2a2635 center/cover no-repeat;
         display:flex; align-items:center; justify-content:center; color:#fff; box-shadow: 0 4px 12px rgba(0,0,0,.35); }
  .tile .cover ha-icon { --mdc-icon-size:19px; }
  .tile.round .cover { border-radius:50%; }
  .tile .cover.plain { background: linear-gradient(135deg, color-mix(in srgb, var(--mh-accent) 35%, #2a2635), #221f2c); }
  .tile .txt { min-width:0; }
  .tile .tn { font-size:.88em; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .tile .ts { font-size:.7em; color: rgba(255,255,255,.55); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:1px; }
  .tile .badge { display:none; color:#fff; margin-left:6px; }
  .tile .badge ha-icon { --mdc-icon-size:18px; }
  .tile.on, .tile.starting { background: color-mix(in srgb, var(--mh-accent) 18%, rgba(20,18,28,.35));
          border-color: color-mix(in srgb, var(--mh-accent) 50%, transparent); }
  .tile.on .badge, .tile.starting .badge { display:inline-flex; }
  .tile.starting .cover { animation: pulse 1s ease-in-out infinite; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 3px var(--mh-accent); } }
  .skeleton { width:170px; }
  .skeleton .cover { background: linear-gradient(90deg, rgba(255,255,255,.06), rgba(255,255,255,.12), rgba(255,255,255,.06)); background-size:200% 100%;
         animation: shimmer 1.2s linear infinite; box-shadow:none; }
  .skeleton .tn { height:9px; width:80px; border-radius:4px; background: rgba(255,255,255,.1); }
  .rows { display:flex; flex-direction:column; }
  .row { display:flex; align-items:center; gap:10px; padding:4px; border-radius:8px; text-align:left; color: var(--primary-text-color); }
  .row:hover { background: rgba(127,127,127,.1); }
  .row .rc { width:34px; height:34px; border-radius:6px; flex:none; background:#2b333e center/cover no-repeat; display:flex; align-items:center; justify-content:center; color:rgba(255,255,255,.6); }
  .row .rm { flex:1; min-width:0; }
  .row .rm b { display:block; font-weight:500; font-size:.8em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .row .rm small { display:block; font-size:.7em; color: var(--secondary-text-color, #9aa3ad); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .row > ha-icon { opacity:.5; --mdc-icon-size:18px; }
  .row.starting { background: color-mix(in srgb, var(--mh-accent) 16%, transparent); }
  .section-label { font-size:.64em; letter-spacing:.08em; text-transform:uppercase; color: var(--secondary-text-color, #9aa3ad); margin:8px 2px 5px; }
  .section-label:first-child { margin-top:0; }
  .search { display:flex; align-items:center; gap:6px; padding:0 10px; height:40px; box-sizing:border-box; border-radius:10px; background: rgba(127,127,127,.1); margin-bottom:6px; }
  .search input { flex:1; min-width:0; border:0; outline:0; background:none; color: var(--primary-text-color); font:inherit; font-size:16px; } /* less than 16 px makes an iPhone zoom in */
  .search ha-icon { opacity:.6; --mdc-icon-size:17px; }
  .results { max-height:260px; overflow-y:auto; }
  .msg { color: var(--secondary-text-color, #9aa3ad); font-size:.78em; padding:10px 4px; text-align:center; }
  @keyframes shimmer { to { background-position: -200% 0; } }
  /* Phone: no empty place where the progress would be. */
  @container mh (max-width: 499px) {
    .progress.is-live { display:none; }
    .progress.is-live + .controls { margin-top:12px; }
    :host([data-idle]) .progress .times { display:none; }
  }
  /* Wide card: cover and title on the left, progress, controls and volume on the right;
     below, the tabs as icons and the stations in one row, Music Assistant and more at its end. */
  @container mh (min-width: 500px) {
    .hero { grid-template-columns: clamp(230px, 39cqw, 320px) minmax(0, 1fr); grid-template-areas: "head deck"; column-gap:16px; align-items:center;
            padding: 8px 16px 5px; min-height:125px; box-sizing:border-box; }
    :host(:not([data-browse])) .hero { grid-template-columns: clamp(230px, 39cqw, 320px) minmax(0, 1fr) auto; grid-template-areas: "head deck icons"; }
    /* the icons sit at the end of the browse row: placed against the card, not the hero */
    :host([data-browse]) .hero { position:static; }
    :host([data-browse]) .hero > .head, :host([data-browse]) .hero > .deck { position:relative; z-index:1; }
    :host([data-browse]) .hero > .icons { position:absolute; right:10px; top: calc(var(--mh-browse-top, 126px) + 10px); z-index:2; }
    .hero > .icons button { width:32px; height:36px; border-radius:10px; }
    .art { width:76px; height:76px; }
    .meta { min-height:0; }
    .title { font-size:1.03em; }
    .sub { font-size:.82em; line-height:1.3; }
    .hint { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; line-height:1.2; }
    .speaker-btn { margin-top:4px; height:26px; }
    .progress { margin-top:2px; }
    .controls { gap:4px; margin-top:0; }
    .controls button { width:36px; height:36px; }
    .controls .play { width:42px; height:42px; }
    .volume button { width:28px; height:28px; margin-left:0; }
    .speakers { margin: 0 16px 10px; }
    .volume input { height:28px; }
    .browse { display:flex; align-items:flex-start; gap:8px; padding: 8px 84px 12px 14px; border-top: 1px solid rgba(255,255,255,.07); }
    .tabbar { flex:none; margin:2px 0 0; }
    .search { margin:0; }
    .tip { display:none; }
    .results:not(:has(.tip)) { margin-top:8px; }
    .tabs { -webkit-mask-image:none; mask-image:none; padding-right:0; overflow:visible; }
    .tab { min-width:36px; padding:0 8px; border-radius:10px; }
    .tab ha-icon { --mdc-icon-size:19px; }
    .pane { flex:1; min-width:0; min-height:0; }
    .grid { padding:0; gap:6px; -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent); }
    .tile { height:40px; padding:3px 12px 3px 3px; border-radius:11px; }
    .tile .cover { width:32px; height:32px; border-radius:8px; box-shadow:none; }
    .tile .tn { font-size:.85em; }
  }

  @media (prefers-reduced-motion: reduce) { * { animation:none !important; transition:none !important; } }
` + MEDIA_PIGMENT + LEAD_MEDIA;
var css = (v) => String(v).replace(/["\\]/g, "\\$&");
var bgCss = (url) => url ? `background-image:url("${css(url)}")` : "";
var bgImage = (url) => escapeHtml(bgCss(url));
if (typeof HTMLElement !== "undefined" && !customElements.get("media-hub-card")) {
  class MediaHubCard extends HTMLElement {
    static getStubConfig(hass) {
      const players = Object.keys(hass && hass.states || {}).filter((id) => id.startsWith("media_player."));
      return {
        entities: players.slice(0, 3),
        stations: [{ name: "Radio", url: "https://example.com/stream.mp3" }]
      };
    }
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._picked = null;
      this._tab = null;
      this._lists = {};
      this._search = { query: "", loading: false, sections: [], error: null };
      this._turn = 0;
      this._linking = /* @__PURE__ */ new Set();
    }
    setConfig(config) {
      if (!config) throw new Error("Brak konfiguracji");
      const speakers = normalizeSpeakers(config);
      if (!speakers.length) throw new Error("Podaj co najmniej jeden media_player w `entities`");
      this._config = config;
      this._speakers = speakers;
      this._stations = normalizeStations(config.stations);
      this._shared = config.single_stream !== false;
      this._picked = this._shared ? null : config.default || null;
      this._lists = {};
      this._tab = null;
      this.shadowRoot.innerHTML = "";
      if (this._hass) this._render();
    }
    set hass(hass) {
      const first = !this._hass;
      this._hass = live(hass, this);
      followLook(this, hass);
      if (!this._config) return;
      if (!this.shadowRoot.firstChild) this._render();
      else this._update();
      if (first) this._detectMa();
    }
    get hass() {
      return this._hass;
    }
    getCardSize() {
      return 4;
    }
    getGridOptions() {
      return { columns: 12, min_columns: 6, rows: "auto" };
    }
    // On a phone that shows the home screen by screen the card keeps its height: speakers and search results open
    // inside it, in place of the controls, and scroll there.
    _keepHeight(open) {
      const card = this.shadowRoot.querySelector("ha-card");
      if (!open) {
        this.removeAttribute("data-keep");
        card.style.removeProperty("--keep");
      } else if (this.hasAttribute("page") && !this.hasAttribute("data-keep")) {
        card.style.setProperty("--keep", `${card.offsetHeight}px`);
        this.setAttribute("data-keep", "");
      }
    }
    connectedCallback() {
      addLead(this);
      clearInterval(this._timer);
      this._timer = setInterval(() => this._tick(), 1e3);
    }
    disconnectedCallback() {
      dropLead(this);
      clearInterval(this._timer);
    }
    get _entity() {
      if (!this._shared) return pickSpeaker(this._hass, this._speakers, this._picked);
      if (this._moving) return this._moveFrom;
      return pickSession(this._hass, this._speakers, this._picked, this._config.default);
    }
    get _stateObj() {
      return this._hass.states[this._entity];
    }
    // The queue's owner: playback controls go to the group leader.
    get _target() {
      return leaderOf(this._hass, this._entity);
    }
    async _detectMa() {
      if (this._config.music_assistant === false) {
        this._ma = null;
        return this._renderTabs();
      }
      try {
        this._ma = this._config.ma_config_entry_id || await findMaEntryId(this._hass);
      } catch (err) {
        this._ma = null;
      }
      if (!this._ma && (this._maTries = (this._maTries || 0) + 1) < 20) {
        clearTimeout(this._maTimer);
        this._maTimer = setTimeout(() => this.isConnected && this._detectMa(), 3e4);
      }
      const now = `${this._ma}`;
      if (now === this._maShown) return;
      this._maShown = now;
      this._renderTabs();
    }
    // --- what is on its way: a station being started, the next track, the music changing speakers
    _sign() {
      const a = (actual(this._hass, this._target) || {}).attributes || {};
      return JSON.stringify([a.media_title, a.media_artist, a.media_content_id]);
    }
    _begin(kind, text, key = null) {
      const st = actual(this._hass, this._target);
      const l = { kind, text, key, base: this._sign(), silent: !st || st.state !== "playing" };
      if (kind === "start") l.turn = ++this._turn;
      clearTimeout(this._loadTimer);
      this._loading = l;
      if (kind !== "move") {
        this._loadTimer = setTimeout(() => {
          if (this._loading !== l) return;
          const now = actual(this._hass, this._target);
          this._end(l);
          if (kind === "start" && !(now && now.state === "playing")) this._setAlert({ kind: "generic", text: "G\u0142o\u015Bnik nie zacz\u0105\u0142 gra\u0107. Spr\xF3buj jeszcze raz." });
        }, kind === "start" ? 2e4 : 6e3);
      }
      this._update();
      return l;
    }
    _end(l) {
      if (!l || this._loading !== l) return;
      clearTimeout(this._loadTimer);
      this._loading = null;
      this._update();
    }
    // Has it arrived? (the real state counts, not what we expect)
    _arrived() {
      const l = this._loading;
      if (!l || l.kind === "move") return;
      const st = actual(this._hass, this._target);
      const playing = !!st && st.state === "playing";
      const fresh = this._sign() !== l.base;
      const done = l.kind === "skip" ? fresh : playing && (fresh || l.silent || l.sentAt && Date.now() - l.sentAt > 4e3);
      if (!done) return;
      clearTimeout(this._loadTimer);
      this._loading = null;
    }
    _stale(l) {
      return l.turn !== this._turn;
    }
    // --- render ---
    _render() {
      this.shadowRoot.innerHTML = `
        <style>${STYLE2}</style>
        <ha-card>
          <div class="bg"></div>
          <div class="hero">
            <div class="head">
              <div class="art empty"><ha-icon icon="mdi:music-note"></ha-icon></div>
              <div class="meta">
                <div class="title"></div>
                <div class="sub"><span class="artist"></span><span class="album"></span></div>
                <div class="hint"></div>
                <button class="speaker-btn" aria-expanded="false" title="G\u0142o\u015Bniki"><ha-icon icon="mdi:speaker"></ha-icon><span class="sn"></span><span class="count"></span><ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>
              </div>
            </div>
            <div class="icons">
              <button class="ma" title="Otw\xF3rz Music Assistant" hidden><ha-icon icon="mdi:music-box-multiple-outline"></ha-icon></button>
              <button class="more" title="Wi\u0119cej"><ha-icon icon="mdi:dots-vertical"></ha-icon></button>
            </div>
            <div class="deck">
            <div class="progress">
              <div class="bar"><div class="fill"></div><div class="knob"></div></div>
              <span class="times"><span class="pos">0:00</span><span class="dur"></span></span>
            </div>
            <div class="controls">
              <button class="toggle shuffle" title="Losowo"><ha-icon icon="mdi:shuffle-variant"></ha-icon></button>
              <button class="prev" title="Poprzedni"><ha-icon icon="mdi:skip-previous"></ha-icon></button>
              <button class="play" title="Odtw\xF3rz / pauza"><ha-icon icon="mdi:play"></ha-icon></button>
              <button class="stop" title="Wy\u0142\u0105cz muzyk\u0119"><ha-icon icon="mdi:stop"></ha-icon></button>
              <button class="next" title="Nast\u0119pny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
              <button class="toggle repeat" title="Powtarzaj"><ha-icon icon="mdi:repeat"></ha-icon></button>
            </div>
            <div class="volume">
              <button class="mute" title="Wycisz"><ha-icon icon="mdi:volume-high"></ha-icon></button>
              <input class="vol" type="range" min="0" max="1" step="0.01" aria-label="G\u0142o\u015Bno\u015B\u0107">
              <span class="pct"></span>
            </div>
            </div>
          </div>
          <div class="speakers"></div>
          <div class="alert-host"></div>
          <div class="browse"${this._config.browse === false ? " hidden" : ""}>
            <div class="tabbar"><div class="tabs"></div><div class="tab-end"></div></div>
            <div class="pane"></div>
          </div>
        </ha-card>`;
      this._bind();
      this._update();
      this._renderTabs();
      if (this._sizes) this._sizes.disconnect();
      if (typeof ResizeObserver !== "undefined") {
        const $ = (sel) => this.shadowRoot.querySelector(sel);
        this._sizes = new ResizeObserver(() => $("ha-card").style.setProperty("--mh-browse-top", `${$(".browse").offsetTop}px`));
        [".hero", ".speakers", ".alert-host"].forEach((sel) => this._sizes.observe($(sel)));
      }
    }
    _bind() {
      const $ = (s) => this.shadowRoot.querySelector(s);
      $(".speaker-btn").addEventListener("click", () => {
        const open = !this.hasAttribute("data-speakers");
        this._keepHeight(open || this._tab === "search");
        this.toggleAttribute("data-speakers", open);
        $(".speaker-btn").setAttribute("aria-expanded", String(open));
        $(".speaker-btn").classList.toggle("open", open);
        $(".chev").setAttribute("icon", open ? "mdi:chevron-up" : "mdi:chevron-down");
        this._speakersKey = null;
        this._renderSpeakers();
      });
      const media = (service, data = {}) => {
        if (this._moving) return Promise.resolve(false);
        this._keep();
        return this._call("media_player", service, data, { entity_id: this._target });
      };
      $(".play").addEventListener("click", () => {
        const st = this._hass.states[this._target];
        if (this._moving) return;
        const start = () => media(has(st, F.PAUSE) && !has(st, F.PLAY) ? "media_play_pause" : "media_play");
        if (this._loading && this._loading.kind === "start") return;
        if (!st || !ACTIVE.includes(st.state)) {
          if (this._stations.length && (!st || !st.attributes.media_title)) return this._playStation(0);
          return start();
        }
        if (st.state !== "playing") return start();
        if (!st.attributes.supported_features || has(st, F.PAUSE)) return media("media_pause");
        return this._turnOff();
      });
      const skip = (service, text) => {
        if (this._moving) return;
        const wait = !this._loading || this._loading.kind === "skip" ? this._begin("skip", text) : null;
        media(service).then((ok) => {
          if (!ok) this._end(wait);
        });
      };
      $(".prev").addEventListener("click", () => skip("media_previous_track", "Poprzedni utw\xF3r\u2026"));
      $(".more").addEventListener("click", () => this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: this._entity }, bubbles: true, composed: true })));
      $(".next").addEventListener("click", () => skip("media_next_track", "Nast\u0119pny utw\xF3r\u2026"));
      $(".stop").addEventListener("click", () => this._turnOff());
      $(".ma").addEventListener("click", () => {
        const url = maPanelUrl(this._hass, this._config.ma_url);
        if (!url) return;
        if (/^https?:/.test(url)) window.open(url, "_blank", "noopener");
        else {
          history.pushState(null, "", url);
          window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
        }
      });
      $(".shuffle").addEventListener("click", () => media("shuffle_set", { shuffle: !nowPlayingInfo(this._hass.states[this._target]).shuffle }));
      $(".repeat").addEventListener("click", () => media("repeat_set", { repeat: nextRepeat(nowPlayingInfo(this._hass.states[this._target]).repeat) }));
      $(".mute").addEventListener("click", () => {
        const st = this._stateObj;
        if (has(st, F.VOLUME_MUTE)) this._call("media_player", "volume_mute", { is_volume_muted: !st.attributes.is_volume_muted }, { entity_id: this._together() });
        else this._setVolume(0);
      });
      this._bindRange($(".vol"), (v) => this._setVolume(v), $(".pct"));
      this._bindSeek($(".bar"));
    }
    // Using the card holds it on this speaker, also when it is paused and another one plays.
    _keep() {
      if (this._shared) this._picked = this._entity;
    }
    // The speakers that play together now (from the card's point of view: one).
    _together() {
      const st = this._stateObj;
      const members = (st && st.attributes.group_members || []).filter((id) => this._hass.states[id]);
      return this._shared && members.length > 1 ? members : [this._entity];
    }
    async _setVolume(v) {
      const members = this._together();
      if (members.length < 2) return this._call("media_player", "volume_set", { volume_level: v }, { entity_id: this._entity });
      const from = nowPlayingInfo(this._stateObj).volume;
      const done = await Promise.all(groupVolumes(this._hass, members, from, v).map(([id, level2]) => this._call("media_player", "volume_set", { volume_level: level2 }, { entity_id: id })));
      return done.every(Boolean);
    }
    // The music goes to `entity` and leaves the speaker it was on.
    async _moveTo(entity) {
      if (this._moving) {
        this._nextMove = entity;
        this._redrawSpeakers();
        return;
      }
      const from = this._target;
      const kind = moveKind(this._hass, from, entity);
      if (kind === "move") {
        this._moveFrom = this._entity;
        this._moving = entity;
        const l = this._begin("move", `Przenosz\u0119: ${speakerName(this._hass, this._speakers, entity)}\u2026`);
        this._redrawSpeakers();
        const late = new Promise((ok2) => setTimeout(() => ok2(null), 1e4));
        const ok = await Promise.race([this._call("music_assistant", "transfer_queue", { source_player: from }, { entity_id: entity }), late]);
        const there = ok !== false && await this._until(() => nowPlayingInfo(actual(this._hass, entity)).active);
        if (ok || there) this._picked = entity;
        else if (ok === null) this._setAlert({ kind: "generic", text: "Muzyka nie przesz\u0142a na ten g\u0142o\u015Bnik. Spr\xF3buj jeszcze raz." });
        this._moving = null;
        this._end(l);
        const next = this._nextMove;
        this._nextMove = null;
        this._redrawSpeakers();
        if (next && next !== this._entity) return this._moveTo(next);
        return;
      }
      this._picked = entity;
      this._redrawSpeakers();
      if (kind === "foreign") this._setAlert({ kind: "generic", text: "Tego g\u0142o\u015Bnika nie obs\u0142uguje Music Assistant, wi\u0119c muzyka tam nie przejdzie. Mo\u017Cesz w\u0142\u0105czy\u0107 na nim co\u015B od nowa." });
    }
    async _joinIn(entity) {
      this._keep();
      const lead = this._target;
      if (!await this._call("media_player", "join", { group_members: [entity] }, { entity_id: lead })) return false;
      const joined = () => ((this._hass.states[lead] || { attributes: {} }).attributes.group_members || []).includes(entity);
      if (await this._until(joined, 8e3)) return true;
      this._setAlert({ kind: "generic", text: `${speakerName(this._hass, this._speakers, entity)} nie do\u0142\u0105czy\u0142. G\u0142o\u015Bniki r\xF3\u017Cnych system\xF3w (np. Google i Echo) cz\u0119sto nie graj\u0105 razem. Dotknij jego nazwy, a muzyka si\u0119 tam przeniesie.` });
      return false;
    }
    async _until(test, ms = 5e3) {
      const end = Date.now() + ms;
      while (!test() && Date.now() < end) await new Promise((ok) => setTimeout(ok, 150));
      return test();
    }
    _redrawSpeakers() {
      this._speakersKey = null;
      this._update();
    }
    _bindRange(input, commit, label) {
      const show = () => {
        input.style.setProperty("--v", `${input.value * 100}%`);
        if (label) label.textContent = `${Math.round(input.value * 100)}%`;
      };
      holdRange(input, () => {
        this._speakersKey = null;
        this._update();
      });
      input.addEventListener("pointerdown", (e) => e.stopPropagation());
      input.addEventListener("click", (e) => e.stopPropagation());
      input.addEventListener("input", show);
      input.addEventListener("change", () => {
        commit(Number(input.value));
      });
    }
    _bindSeek(bar) {
      const at = (e) => {
        const r = bar.getBoundingClientRect();
        return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      };
      const show = (f) => {
        bar.querySelector(".fill").style.width = `${f * 100}%`;
        bar.querySelector(".knob").style.left = `${f * 100}%`;
        const { duration: duration2 } = mediaProgress(this._hass.states[this._target]);
        this.shadowRoot.querySelector(".pos").textContent = formatTime(f * duration2);
      };
      bar.addEventListener("pointerdown", (e) => {
        const st = this._hass.states[this._target];
        if (!has(st, F.SEEK) || !mediaProgress(st).duration) return;
        bar.setPointerCapture(e.pointerId);
        bar.classList.add("drag");
        this._seeking = at(e);
        show(this._seeking);
      });
      bar.addEventListener("pointermove", (e) => {
        if (this._seeking == null) return;
        this._seeking = at(e);
        show(this._seeking);
      });
      const end = () => {
        if (this._seeking == null) return;
        const { duration: duration2 } = mediaProgress(this._hass.states[this._target]);
        const pos = Math.round(this._seeking * duration2);
        this._seeking = null;
        bar.classList.remove("drag");
        this._call("media_player", "media_seek", { seek_position: pos }, { entity_id: this._target });
      };
      bar.addEventListener("pointerup", end);
      bar.addEventListener("pointercancel", end);
    }
    _update() {
      const root = this.shadowRoot;
      if (!root.querySelector(".hero")) return;
      const $ = (s) => root.querySelector(s);
      this._arrived();
      const coming = this._loading;
      const entity = this._entity;
      const self = this._hass.states[entity];
      const lead = this._hass.states[this._target] || self;
      const np = nowPlayingInfo(lead);
      this.toggleAttribute("data-playing", np.playing);
      const idle = !!self && self.state !== "unavailable" && !np.active && !coming;
      this.toggleAttribute("data-idle", idle);
      $(".title").innerHTML = idle ? "" : `<span class="eq"><i></i><i></i><i></i></span>${escapeHtml(coming ? coming.text : np.title)}`;
      $(".artist").textContent = coming ? "" : np.artist;
      $(".album").textContent = coming ? "" : np.album;
      $(".hint").textContent = !self ? "G\u0142o\u015Bnik niedost\u0119pny" : self.state === "unavailable" ? "G\u0142o\u015Bnik niedost\u0119pny" : this._strayText();
      const art = $(".art");
      if (art.dataset.pic !== String(np.picture)) {
        art.dataset.pic = String(np.picture);
        art.style.cssText = bgCss(np.picture);
        art.classList.toggle("empty", !np.picture);
        art.querySelector("ha-icon").style.display = np.picture ? "none" : "";
        $(".bg").style.cssText = np.picture ? bgCss(np.picture) : "display:none";
        this.toggleAttribute("data-noart", !np.picture);
      }
      const live2 = np.active && !mediaProgress(lead).duration;
      art.querySelector("ha-icon").setAttribute("icon", live2 ? "mdi:radio" : np.active ? "mdi:music-note" : "mdi:music-note-eighth");
      const members = (self && self.attributes.group_members || []).filter((m) => this._hass.states[m]);
      $(".sn").textContent = speakerName(this._hass, this._speakers, this._moving || entity);
      $(".count").textContent = members.length > 1 ? `+${members.length - 1}` : "";
      $(".speaker-btn").style.display = this._speakers.length > 1 || members.length > 1 ? "" : "none";
      const feats = lead && lead.attributes.supported_features;
      const can = (bit) => !feats || has(lead, bit);
      $(".prev").hidden = !can(F.PREVIOUS);
      $(".next").hidden = !can(F.NEXT);
      $(".stop").hidden = !can(F.STOP) || !!feats && !has(lead, F.PAUSE) && np.playing;
      $(".ma").hidden = !maPanelUrl(this._hass, this._config.ma_url);
      $(".shuffle").hidden = !feats || !has(lead, F.SHUFFLE);
      $(".repeat").hidden = !feats || !has(lead, F.REPEAT);
      $(".shuffle").classList.toggle("on", np.shuffle);
      $(".repeat").classList.toggle("on", np.repeat !== "off");
      $(".repeat ha-icon").setAttribute("icon", np.repeat === "one" ? "mdi:repeat-once" : "mdi:repeat");
      const pauseIcon = lead && has(lead, F.PAUSE) ? "mdi:pause" : "mdi:stop";
      $(".play ha-icon").setAttribute("icon", np.playing ? feats ? pauseIcon : "mdi:pause" : "mdi:play");
      const selfNp = nowPlayingInfo(self);
      const vol = $(".vol");
      if (!vol._held) {
        vol.value = String(selfNp.volume);
        vol.style.setProperty("--v", `${selfNp.volume * 100}%`);
        $(".pct").textContent = `${Math.round(selfNp.volume * 100)}%`;
      }
      $(".mute ha-icon").setAttribute("icon", selfNp.muted || selfNp.volume === 0 ? "mdi:volume-off" : selfNp.volume < 0.34 ? "mdi:volume-low" : selfNp.volume < 0.67 ? "mdi:volume-medium" : "mdi:volume-high");
      vol.disabled = !!feats && self && !has(self, F.VOLUME_SET);
      this._tick();
      this._renderSpeakers();
      this._markActive();
    }
    // Other music still playing elsewhere (started by voice or in another app).
    _strays() {
      return this._shared ? stopTargets(this._hass, this._target, this._speakers) : [];
    }
    _strayText() {
      const names = this._moving ? [] : this._strays().map((id) => speakerName(this._hass, this._speakers, id));
      return names.length ? `Co innego gra: ${names.join(", ")}` : "";
    }
    _tick() {
      if (!this._hass || !this._config) return;
      const root = this.shadowRoot;
      const bar = root.querySelector(".bar");
      if (!bar || this._seeking != null) return;
      if (this._loading) {
        this._arrived();
        if (!this._loading) {
          this._update();
          return;
        }
      }
      const lead = this._hass.states[this._target];
      const np = nowPlayingInfo(lead);
      const p = this._loading && this._loading.kind !== "move" ? { position: 0, duration: 0, pct: 0 } : mediaProgress(lead);
      const progress = root.querySelector(".progress");
      progress.classList.toggle("is-live", np.active && !this._loading && !p.duration);
      progress.style.display = "";
      bar.classList.toggle("static", !has(lead, F.SEEK));
      bar.querySelector(".fill").style.width = `${p.pct}%`;
      bar.querySelector(".knob").style.left = `${p.pct}%`;
      root.querySelector(".pos").textContent = formatTime(p.position);
      root.querySelector(".dur").textContent = p.duration ? formatTime(p.duration) : "";
    }
    _renderSpeakers() {
      const host = this.shadowRoot.querySelector(".speakers");
      if (!host || !this.hasAttribute("data-speakers")) return;
      const hass = this._hass;
      const current = this._entity;
      const cur = hass.states[current];
      const curMembers = cur && cur.attributes.group_members || [current];
      const canGroupCur = has(cur, F.GROUPING);
      const shared = this._shared;
      const strays = this._strays();
      const rows2 = this._speakers.map((s) => {
        const st = hass.states[s.entity];
        const np = nowPlayingInfo(st);
        const joined = s.entity !== current && (curMembers.includes(s.entity) || (st && st.attributes.group_members || []).includes(current));
        return {
          entity: s.entity,
          name: speakerName(hass, this._speakers, s.entity),
          icon: s.icon || "mdi:speaker",
          state: st ? st.state : "unavailable",
          stray: strays.includes(s.entity),
          leads: shared && s.entity === current && curMembers.length > 1,
          sub: !st || st.state === "unavailable" ? "Niedost\u0119pny" : shared ? this._moving === s.entity || this._nextMove === s.entity ? "Przenosz\u0119 muzyk\u0119\u2026" : s.entity === current || joined ? nowPlayingInfo(hass.states[this._target]).playing ? "Gra" : nowPlayingInfo(hass.states[this._target]).active ? "Pauza" : "Wybrany" : strays.includes(s.entity) ? `Gra co innego: ${np.title}` : "" : np.active ? `${np.playing ? "Gra" : "Pauza"} \xB7 ${np.title}${np.artist ? " \u2013 " + np.artist : ""}` : st.state === "off" ? "Wy\u0142\u0105czony" : "Wolny",
          volume: np.volume,
          current: s.entity === current,
          playing: shared ? np.playing && (s.entity === current || joined) : np.playing,
          joined,
          busy: this._linking.has(s.entity),
          canGroup: canGroupCur && has(st, F.GROUPING) && s.entity !== current
        };
      });
      const key = JSON.stringify(rows2.map(({ volume, ...r }) => r));
      if (key === this._speakersKey) {
        rows2.forEach((r) => {
          const input = host.querySelector(`.sp[data-entity="${CSS.escape(r.entity)}"] input`);
          if (input && !input._held) {
            input.value = String(r.volume);
            input.style.setProperty("--v", `${r.volume * 100}%`);
            input.nextElementSibling.textContent = `${Math.round(r.volume * 100)}%`;
          }
        });
        return;
      }
      this._speakersKey = key;
      const many = rows2.length > 1;
      paint(host, (shared && many ? '<div class="how">Dotknij nazwy g\u0142o\u015Bnika, \u017Ceby przenie\u015B\u0107 tam muzyk\u0119. \u201EDo\u0142\u0105cz\u201D gra na kilku naraz.</div>' : "") + rows2.map((r) => `
        <div class="sp ${r.current || shared && r.joined ? "current" : ""} ${r.playing ? "playing" : ""} ${r.state === "unavailable" ? "unavailable" : ""}"
             data-entity="${escapeHtml(r.entity)}">
          <div class="ic"><ha-icon icon="${escapeHtml(r.icon)}"></ha-icon></div>
          <button class="nm" aria-pressed="${r.current}"><b>${escapeHtml(r.name)}</b><small>${escapeHtml(r.sub)}</small></button>
          ${r.stray ? '<button class="off" title="Wy\u0142\u0105cz t\u0119 drug\u0105 muzyk\u0119"><ha-icon icon="mdi:stop"></ha-icon>Wy\u0142\u0105cz</button>' : r.current && !r.leads ? "<button hidden></button>" : r.leads ? `<button class="link on ${r.busy ? "busy" : ""}" aria-pressed="true" title="Przesta\u0144 gra\u0107 tutaj"><ha-icon icon="mdi:link-variant"></ha-icon>Razem</button>` : `<button class="link ${r.joined ? "on" : ""} ${r.busy ? "busy" : ""}" ${r.canGroup ? "" : 'disabled title="Grupowanie niedost\u0119pne"'}
              aria-pressed="${r.joined}" title="${r.joined ? "Od\u0142\u0105cz od grupy" : "Graj razem"}">
              <ha-icon icon="${r.joined ? "mdi:link-variant" : "mdi:plus"}"></ha-icon>${r.joined ? "Razem" : "Do\u0142\u0105cz"}</button>`}
          <div class="vol"><input type="range" min="0" max="1" step="0.01" value="${r.volume}" style="--v:${r.volume * 100}%" aria-label="G\u0142o\u015Bno\u015B\u0107 ${escapeHtml(r.name)}"><span>${Math.round(r.volume * 100)}%</span></div>
        </div>`).join(""));
      host.querySelectorAll(".sp").forEach((el) => {
        const entity = el.dataset.entity;
        const row = rows2.find((x) => x.entity === entity);
        const pick = () => {
          if (shared) {
            if (!row.current && !row.joined) this._moveTo(entity);
            return;
          }
          this._picked = entity;
          this._speakersKey = null;
          this._update();
        };
        on(el.querySelector(".nm"), "click", pick);
        on(el.querySelector(".ic"), "click", pick);
        const input = el.querySelector("input");
        if (!input._range) this._bindRange(input, (v) => this._call("media_player", "volume_set", { volume_level: v }, { entity_id: entity }), input.nextElementSibling);
        const off = el.querySelector(".off");
        if (off) on(off, "click", (e) => {
          e.stopPropagation();
          this._call("media_player", "media_stop", {}, { entity_id: entity });
        });
        const link = el.querySelector(".link");
        if (link) {
          on(link, "click", async (e) => {
            e.stopPropagation();
            if (this._linking.has(entity)) return;
            this._linking.add(entity);
            this._renderSpeakers();
            if (row.joined || row.leads) await this._call("media_player", "unjoin", {}, { entity_id: entity });
            else if (shared) await this._joinIn(entity);
            else await this._call("media_player", "join", { group_members: [entity] }, { entity_id: this._target });
            this._linking.delete(entity);
            this._speakersKey = null;
            this._renderSpeakers();
          });
        }
      });
    }
    _renderTabs() {
      const host = this.shadowRoot.querySelector(".tabs");
      if (!host) return;
      const tabs = visibleTabs(this._config, { stations: this._stations.length, ma: !!this._ma });
      const browse = this.shadowRoot.querySelector(".browse");
      browse.style.display = tabs.length && this._config.browse !== false ? "" : "none";
      this.toggleAttribute("data-browse", !!tabs.length && this._config.browse !== false);
      if (!tabs.includes(this._tab)) this._tab = tabs[0] || null;
      const bar = this.shadowRoot.querySelector(".tabbar");
      bar.style.display = tabs.length > 1 ? "" : "none";
      const btn = (t) => t === "search" ? `<button class="tab icon ${t === this._tab ? "on" : ""}" data-tab="${t}" title="${TABS[t].label}" aria-label="${TABS[t].label}" aria-pressed="${t === this._tab}"><ha-icon icon="${TABS[t].icon}"></ha-icon></button>` : `<button class="tab ${t === this._tab ? "on" : ""}" data-tab="${t}" title="${TABS[t].label}" aria-label="${TABS[t].label}" aria-pressed="${t === this._tab}"><ha-icon icon="${TABS[t].icon}"></ha-icon><span class="tl">${TABS[t].label}</span></button>`;
      host.innerHTML = tabs.filter((t) => t !== "search").map(btn).join("");
      bar.querySelector(".tab-end").innerHTML = tabs.includes("search") ? btn("search") : "";
      bar.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
        this._tab = b.dataset.tab;
        this._keepHeight(this._tab === "search" || this.hasAttribute("data-speakers"));
        bar.querySelectorAll(".tab").forEach((x) => {
          x.classList.toggle("on", x === b);
          x.setAttribute("aria-pressed", String(x === b));
        });
        this._renderPane();
        if (this._tab === "search") this.shadowRoot.querySelector(".search input").focus();
      }));
      this._renderPane();
    }
    async _load(tab) {
      if (this._lists[tab] && !this._lists[tab].error) return;
      this._lists[tab] = { loading: true, items: [], error: null };
      this._renderPane();
      try {
        const limit = this._config.limit || 24;
        this._lists[tab] = { loading: false, items: await maLibrary(this._hass, this._ma, TAB_TYPE[tab], limit), error: null };
      } catch (err) {
        console.warn("media-hub-card: get_library failed", err);
        this._lists[tab] = { loading: false, items: [], error: err };
      }
      if (this._tab === tab) this._renderPane();
    }
    _renderPane() {
      const pane = this.shadowRoot.querySelector(".pane");
      if (!pane || !this._tab) return;
      const tab = this._tab;
      if (tab === "search") return this._renderSearch(pane);
      if (tab === "radio") return this._renderRadio(pane);
      if (!this._ma) {
        pane.innerHTML = "";
        return;
      }
      if (!this._lists[tab]) {
        this._load(tab);
        return;
      }
      const list = this._lists[tab];
      if (list.loading) pane.innerHTML = this._skeleton();
      else if (list.error) pane.innerHTML = '<div class="msg">Nie uda\u0142o si\u0119 pobra\u0107 biblioteki Music Assistant.<br><button class="tab again">Spr\xF3buj ponownie</button></div>';
      else if (!list.items.length) pane.innerHTML = '<div class="msg">Pusto \u2013 nic tu jeszcze nie ma.</div>';
      else {
        pane.innerHTML = tab === "tracks" ? this._rowsHtml(list.items) : this._tilesHtml(list.items);
        this._bindItems(pane, list.items);
      }
      const again = pane.querySelector(".again");
      if (again) again.addEventListener("click", () => this._load(tab));
      this._markActive();
    }
    _skeleton() {
      return `<div class="grid">${'<div class="tile skeleton"><div class="cover"></div><div class="tn"></div></div>'.repeat(4)}</div>`;
    }
    _renderRadio(pane) {
      const ma = this._ma && this._config.ma_radio !== false;
      if (ma && !this._lists.radio) this._load("radio");
      const fromMa = ma && this._lists.radio && this._lists.radio.items || [];
      const stationTiles = this._stations.map((s, i) => `
        <button class="tile station" data-station="${i}" title="${escapeHtml(s.name)}">
          <div class="cover ${s.image || s.colors ? "" : "plain"}" style="${s.image ? bgImage(safeImageUrl(s.image)) : s.colors ? `background:${escapeHtml(s.colors[0])}` : ""}">
            ${s.image ? "" : `<ha-icon icon="${escapeHtml(s.icon)}"></ha-icon>`}
          </div>
          <div class="txt"><div class="tn">${escapeHtml(s.name)}</div></div>
          <span class="badge"><ha-icon icon="mdi:play"></ha-icon></span>
        </button>`).join("");
      let html = stationTiles || fromMa.length ? `<div class="grid">${stationTiles}${this._tilesHtml(fromMa, 0, false)}</div>` : "";
      if (!html) html = this._lists.radio && this._lists.radio.loading ? this._skeleton() : '<div class="msg">Dodaj stacje w konfiguracji karty (`stations`).</div>';
      pane.innerHTML = html;
      pane.querySelectorAll(".station").forEach((b) => b.addEventListener("click", () => this._playStation(Number(b.dataset.station))));
      this._bindItems(pane, fromMa);
      this._markActive();
    }
    _tilesHtml(items, offset = 0, wrap = true) {
      const tiles = items.map((it, i) => `
        <button class="tile ${it.type === "artist" ? "round" : ""}" data-item="${i + offset}" data-uri="${escapeHtml(it.uri || "")}" title="${escapeHtml(it.name)}">
          <div class="cover" style="${bgImage(safeImageUrl(it.image))}">
            ${it.image ? "" : `<ha-icon icon="${{ playlist: "mdi:playlist-music", album: "mdi:album", artist: "mdi:account-music", radio: "mdi:radio", track: "mdi:music-note" }[it.type] || "mdi:music"}"></ha-icon>`}
          </div>
          <div class="txt"><div class="tn">${escapeHtml(it.name)}</div>${it.subtitle ? `<div class="ts">${escapeHtml(it.subtitle)}</div>` : ""}</div>
          <span class="badge"><ha-icon icon="mdi:equalizer"></ha-icon></span>
        </button>`).join("");
      return wrap ? `<div class="grid">${tiles}</div>` : tiles;
    }
    _rowsHtml(items, offset = 0) {
      return `<div class="rows">${items.map((it, i) => `
        <button class="row" data-item="${i + offset}" data-uri="${escapeHtml(it.uri || "")}">
          <div class="rc" style="${bgImage(safeImageUrl(it.image))}">${it.image ? "" : '<ha-icon icon="mdi:music-note"></ha-icon>'}</div>
          <div class="rm"><b>${escapeHtml(it.name)}</b>${it.subtitle ? `<small>${escapeHtml(it.subtitle)}</small>` : ""}</div>
          <ha-icon icon="mdi:play-circle-outline"></ha-icon>
        </button>`).join("")}</div>`;
    }
    _bindItems(root, items) {
      root.querySelectorAll("[data-item]").forEach((b) => b.addEventListener("click", () => {
        const item = items[Number(b.dataset.item)];
        if (!item) return;
        this._playItem(item);
      }));
    }
    async _playItem(item) {
      const l = this._begin("start", `W\u0142\u0105czam: ${item.name}\u2026`, `i${item.uri}`);
      if (this._moving) await this._until(() => !this._moving, 15e3);
      await this._stopOthers();
      if (this._stale(l)) return;
      const [d, s, data, target] = playItemCall(item, this._target);
      if (await this._call(d, s, data, target)) l.sentAt = Date.now();
      else this._end(l);
    }
    // Highlight the station that is on air.
    _markActive() {
      const coming = this._loading && this._loading.key;
      const idx = coming ? -1 : activeStationIndex(this._stations, this._hass.states[this._target]);
      this.shadowRoot.querySelectorAll(".station, [data-item]").forEach((b) => {
        b.classList.toggle("starting", !!coming && coming === (b.dataset.station !== void 0 ? `s${b.dataset.station}` : `i${b.dataset.uri}`));
      });
      this.shadowRoot.querySelectorAll(".station").forEach((b) => {
        const on2 = Number(b.dataset.station) === idx;
        b.classList.toggle("on", on2);
        const icon = b.querySelector(".badge ha-icon");
        if (icon) icon.setAttribute("icon", on2 && nowPlayingInfo(this._hass.states[this._target]).playing ? "mdi:equalizer" : "mdi:play");
      });
    }
    // Music off. Music Assistant's stop keeps the queue, so the track stays there as if paused:
    // clearing the queue ends it and the card goes back to its idle look.
    async _turnOff() {
      const turn = ++this._turn;
      this._end(this._loading && this._loading.kind !== "move" ? this._loading : null);
      if (this._moving) await this._until(() => !this._moving, 15e3);
      this._picked = this._shared ? this._entity : this._picked;
      const id = this._target;
      const clears = has(this._hass.states[id], F.CLEAR_PLAYLIST);
      const sent = this._call("media_player", "media_stop", {}, { entity_id: id });
      const undo = clears ? expect(this._hass, this, id, {
        state: { value: "idle", ok: (s) => !ACTIVE.includes(s), ms: 1e4 },
        media_title: { value: void 0, ok: (v, now, base) => v !== base.attributes.media_title, ms: 1e4 }
      }) : () => {
      };
      if (!await sent) return undo();
      if (!clears || turn !== this._turn) return;
      try {
        await this._hass.callService("media_player", "clear_playlist", {}, { entity_id: id }, false);
      } catch (err) {
        console.warn("media-hub-card: clear_playlist failed", err);
        undo();
      }
    }
    // One thing at a time: stop the other speakers (and `stop_also` players) that play
    // something else, so a station here does not run next to Spotify there.
    async _stopOthers() {
      if (!this._shared) return;
      this._keep();
      const ids2 = stopTargets(this._hass, this._target, this._speakers, this._config.stop_also);
      const late = new Promise((ok) => setTimeout(ok, 4e3));
      await Promise.race([late, Promise.all(ids2.map((id) => this._call("media_player", "media_stop", {}, { entity_id: id })))]);
    }
    async _playStation(i) {
      const station = this._stations[i];
      if (!station) return false;
      const l = this._begin("start", `W\u0142\u0105czam: ${station.name}\u2026`, `s${i}`);
      if (this._moving) await this._until(() => !this._moving, 15e3);
      await this._stopOthers();
      if (this._stale(l)) return false;
      const target = this._target;
      let calls;
      if (station.kind === "search") {
        try {
          const uri = await maRadioUri(this._hass, this._ma, station.query);
          if (this._stale(l)) return false;
          if (!uri) throw new Error(`Music Assistant nie znalaz\u0142 stacji \u201E${station.query}\u201D`);
          calls = [["music_assistant", "play_media", { media_id: uri, media_type: "radio", enqueue: "replace" }, { entity_id: target }]];
        } catch (err) {
          if (this._stale(l)) return false;
          this._end(l);
          this._setAlert({ kind: "generic", text: err && err.message || String(err), retry: () => this._playStation(i) });
          return false;
        }
      } else calls = stationCalls(station, target);
      for (const [d, s, data, to] of calls) {
        if (this._stale(l)) return false;
        if (!await this._call(d, s, data, to)) {
          this._end(l);
          return false;
        }
      }
      l.sentAt = Date.now();
      return true;
    }
    _renderSearch(pane) {
      if (!pane.querySelector(".search")) {
        pane.innerHTML = `<label class="search"><ha-icon icon="mdi:magnify"></ha-icon>
            <input type="search" placeholder="Utw\xF3r, album, wykonawca, stacja\u2026" aria-label="Szukaj"></label>
          <div class="results"></div>`;
        const input = pane.querySelector("input");
        input.value = this._search.query;
        input.addEventListener("input", () => {
          clearTimeout(this._searchTimer);
          this._searchTimer = setTimeout(() => this._runSearch(input.value.trim()), 400);
        });
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            clearTimeout(this._searchTimer);
            this._runSearch(input.value.trim());
          }
        });
      }
      this._renderResults();
    }
    async _runSearch(query) {
      if (query === this._search.query && !this._search.error) return;
      this._search = { query, loading: query.length >= 2, sections: [], error: null };
      this._renderResults();
      if (query.length < 2) return;
      try {
        const sections = await maSearch(this._hass, this._ma, query, this._config.search_limit || 8);
        if (this._search.query !== query) return;
        this._search = { query, loading: false, sections, error: null };
      } catch (err) {
        console.warn("media-hub-card: search failed", err);
        if (this._search.query !== query) return;
        this._search = { query, loading: false, sections: [], error: err };
      }
      this._renderResults();
    }
    _renderResults() {
      const host = this.shadowRoot.querySelector(".results");
      if (!host) return;
      const s = this._search;
      if (s.query.length < 2) {
        host.innerHTML = '<div class="msg tip">Wpisz co najmniej 2 znaki.</div>';
        return;
      }
      if (s.loading) {
        host.innerHTML = this._skeleton();
        return;
      }
      if (s.error) {
        host.innerHTML = '<div class="msg">Wyszukiwanie nie powiod\u0142o si\u0119.</div>';
        return;
      }
      if (!s.sections.length) {
        host.innerHTML = `<div class="msg">Nic nie znaleziono dla \u201E${escapeHtml(s.query)}\u201D.</div>`;
        return;
      }
      const all = [];
      host.innerHTML = s.sections.map((sec) => {
        const offset = all.length;
        all.push(...sec.items);
        return `<div class="section-label">${escapeHtml(sec.label)}</div>${sec.key === "tracks" ? this._rowsHtml(sec.items, offset) : this._tilesHtml(sec.items, offset)}`;
      }).join("");
      this._bindItems(host, all);
    }
    // --- service calls and errors ---
    async _call(domain, service, data = {}, target) {
      try {
        await this._hass.callService(domain, service, data, target, false);
        if (this._alertFor && (this._alertFor === service || ["play_media", "media_play"].includes(service))) this._setAlert(null);
        return true;
      } catch (err) {
        console.warn(`media-hub-card: ${domain}.${service} failed`, err);
        this._setAlert({ ...friendlyError(err), retry: () => this._call(domain, service, data, target) });
        this._alertFor = service;
        return false;
      }
    }
    _setAlert(alert) {
      const host = this.shadowRoot.querySelector(".alert-host");
      if (!host) return;
      this._alertFor = alert ? "message" : null;
      if (!alert) {
        host.innerHTML = "";
        return;
      }
      const others = alert.kind === "stream_limit" ? this._speakers.filter((s) => s.entity !== this._entity && !(this._stateObj && this._stateObj.attributes.group_members || []).includes(s.entity) && this._hass.states[s.entity] && this._hass.states[s.entity].state === "playing") : [];
      host.innerHTML = `<div class="alert" role="alert"><span>${escapeHtml(alert.text)}</span>
        ${others.map((o) => `<button class="primary" data-stop="${escapeHtml(o.entity)}">Zatrzymaj: ${escapeHtml(speakerName(this._hass, this._speakers, o.entity))}</button>`).join("")}
        <button class="x" aria-label="Zamknij">\u2715</button></div>`;
      host.querySelector(".x").addEventListener("click", () => this._setAlert(null));
      host.querySelectorAll("[data-stop]").forEach((b) => b.addEventListener("click", async () => {
        if (await this._call("media_player", "media_stop", {}, { entity_id: b.dataset.stop })) alert.retry();
      }));
    }
  }
  customElements.define("media-hub-card", MediaHubCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "media-hub-card",
    name: "Media Hub \u2013 odtwarzacz",
    description: "Teraz gra, sterowanie, g\u0142o\u015Bno\u015B\u0107, wyb\xF3r i grupowanie g\u0142o\u015Bnik\xF3w, radio, playlisty i wyszukiwarka Music Assistant",
    preview: true
  });
}

// www/floorplan/home/header-card.js
init_paint();

// www/floorplan/home/common.js
init_plan_render();
init_live();
var TILE = `
  background: var(--ha-card-background, var(--card-background-color, #fff));
  border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, rgba(0,0,0,.06)));
  box-shadow: var(--ha-card-box-shadow, 0 6px 20px rgba(0,0,0,.06));
  border-radius: var(--ha-card-border-radius, 24px);
  -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4);
`;
var BASE = `
  :host { display:block; min-width:0; font-size: var(--home-font-size, 17px); --h-accent: var(--home-accent, var(--primary-color, #5b6cf0)); --h-accent-2: var(--home-accent-2, #8a9bff); --h-on-accent: var(--home-on-accent, var(--card-background-color, #fff)); --h-accent-text: var(--home-accent-text, #3a4bc4);
          --h-text: var(--primary-text-color, #2b2420); 
          /* small texts: the theme's secondary colour pulled towards the main one, readable on the tinted tiles too */
          --h-muted: color-mix(in srgb, var(--secondary-text-color, #8a7f76) 70%, var(--primary-text-color, #2b2420));
          --h-warn-text: color-mix(in srgb, #d98a2b 55%, var(--primary-text-color, #2b2420)); --h-bad-text: color-mix(in srgb, #e05555 70%, var(--primary-text-color, #2b2420));
          color: var(--h-text); }
  button { font:inherit; color:inherit; background:none; border:0; padding:0; cursor:pointer; }
  button, [role="button"] { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  /* Sent, the device has not confirmed yet. */
  .wait { animation: wait 1.1s ease-in-out .5s infinite alternate; }
  @keyframes wait { to { opacity:.45; } }
  ha-icon { display:inline-flex; --mdc-icon-size:20px; }
  .muted { color: var(--h-muted); }
  /* Round icons are quiet by default; only what is on gets the warm accent. */
  .dot { width:34px; height:34px; border-radius:50%; flex:none; display:flex; align-items:center; justify-content:center;
         color: var(--h-text); background: var(--dot, rgba(127,127,127,.12)); transition: background .2s, color .2s; }
  .dot.on { color: var(--h-accent-text, var(--h-accent)); background: var(--dot-on, color-mix(in srgb, var(--h-accent) 20%, transparent)); }
  .dot ha-icon { --mdc-icon-size:19px; }
  .card { ${TILE} padding:18px; }
  .card-head { display:flex; align-items:baseline; justify-content:space-between; gap:10px; margin-bottom:12px; }
  .card-head h2 { margin:0; font-size:1.05em; font-weight:600; letter-spacing:-.01em; }
  .card-head span { font-size:.75em; color: var(--h-muted); }
  @media (prefers-reduced-motion: reduce) { * { animation:none !important; transition:none !important; } }
` + BASE_PIGMENT;
var COLORS = {
  orange: "linear-gradient(135deg,#ffb547,#f59e0b)",
  amber: "linear-gradient(135deg,#ffcf6b,#f5a524)",
  red: "linear-gradient(135deg,#ff8a7a,#ef4444)",
  pink: "linear-gradient(135deg,#f9a8d4,#ec4899)",
  purple: "linear-gradient(135deg,#c4b5fd,#8b5cf6)",
  indigo: "linear-gradient(135deg,#a5b4fc,#6366f1)",
  blue: "linear-gradient(135deg,#7cc4ff,#3b82f6)",
  cyan: "linear-gradient(135deg,#7ee8f2,#06b6d4)",
  teal: "linear-gradient(135deg,#6ee7c8,#14b8a6)",
  green: "linear-gradient(135deg,#86efac,#22c55e)",
  brown: "linear-gradient(135deg,#d6a77a,#a16207)",
  grey: "linear-gradient(135deg,#cfc8c1,#a8a29e)"
};
var ROOM_COLORS = {
  orange: "#f5a524",
  amber: "#f59e0b",
  red: "#ef4444",
  pink: "#ec4899",
  purple: "#8b5cf6",
  indigo: "#6366f1",
  blue: "#3b82f6",
  cyan: "#06b6d4",
  teal: "#14b8a6",
  green: "#22c55e",
  brown: "#a16207",
  grey: "#a8a29e"
};
var roomColor = (name) => name ? ROOM_COLORS[name] || name : null;
var DOMAIN_COLOR = {
  light: "orange",
  switch: "orange",
  media_player: "indigo",
  climate: "red",
  vacuum: "green",
  fan: "cyan",
  humidifier: "blue",
  sensor: "blue",
  binary_sensor: "blue",
  lock: "green",
  cover: "purple",
  camera: "grey",
  script: "purple"
};
function colorOf(name, entity) {
  if (name && COLORS[name]) return COLORS[name];
  if (name) return name;
  return COLORS[DOMAIN_COLOR[String(entity || "").split(".")[0]] || "grey"];
}
var domainOf2 = (id) => String(id || "").split(".")[0];
var IDLE = [
  "off",
  "idle",
  "standby",
  "unavailable",
  "unknown",
  "docked",
  "none",
  "closed",
  "locked",
  "not_home",
  "inactive",
  "ready",
  "finished",
  "paused",
  ""
];
function isActive(stateObj, now = Date.now()) {
  if (!stateObj) return false;
  const s = String(stateObj.state);
  if (stateObj.attributes.device_class === "timestamp") {
    const t = Date.parse(s);
    return Number.isFinite(t) && t > now;
  }
  if (domainOf2(stateObj.entity_id) === "climate") return s !== "off" && s !== "unavailable";
  return !IDLE.includes(s.toLowerCase());
}
function timeLeft(iso, now = Date.now()) {
  const ms = Date.parse(iso) - now;
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const min = Math.round(ms / 6e4);
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}
var clock = (date) => date.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
function plural(n3, one, few, many) {
  const t = n3 % 100;
  if (n3 === 1) return one;
  if (t % 10 >= 2 && t % 10 <= 4 && (t < 12 || t > 14)) return few;
  return many;
}
function greeting(hour) {
  if (hour >= 5 && hour < 12) return "Dzie\u0144 dobry";
  if (hour >= 12 && hour < 18) return "Mi\u0142ego popo\u0142udnia";
  if (hour >= 18 && hour < 23) return "Dobry wiecz\xF3r";
  return "Dobranoc";
}
var nameOf = (hass, conf) => {
  const id = typeof conf === "string" ? conf : conf.entity;
  const st = hass.states[id];
  return typeof conf === "object" && conf.name || st && st.attributes.friendly_name || id;
};
function brightnessPct(stateObj) {
  if (!stateObj || stateObj.state !== "on") return 0;
  const b = stateObj.attributes.brightness;
  return typeof b === "number" ? Math.max(1, Math.round(b / 255 * 100)) : 100;
}
function dimmable(stateObj) {
  const modes = stateObj && stateObj.attributes.supported_color_modes || [];
  return modes.some((m) => m !== "onoff");
}
function lightColor(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  if (stateObj && stateObj.state === "on" && Array.isArray(a.rgb_color) && ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(a.color_mode)) {
    const [r, g, b] = a.rgb_color;
    return `rgb(${r},${g},${b})`;
  }
  return null;
}
var ids = (list = []) => (list || []).map((e) => typeof e === "string" ? e : e && e.entity).filter(Boolean);
function stateText(hass, stateObj) {
  if (!stateObj) return "niedost\u0119pny";
  if (typeof hass.formatEntityState === "function") return hass.formatEntityState(stateObj);
  const unit = stateObj.attributes.unit_of_measurement;
  return unit ? `${stateObj.state} ${unit}` : stateObj.state;
}
function moreInfo(el, entityId) {
  el.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
}
function navigate(path) {
  if (!path) return;
  history.pushState(null, "", path);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
}
function bindPress(el, onTap, onHold) {
  let timer3 = null;
  let held = false;
  el.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    held = false;
    timer3 = setTimeout(() => {
      held = true;
      onHold && onHold();
    }, 500);
  });
  const cancel = () => clearTimeout(timer3);
  el.addEventListener("pointerup", cancel);
  el.addEventListener("pointerleave", cancel);
  el.addEventListener("pointercancel", cancel);
  el.addEventListener("contextmenu", (e) => {
    if (onHold) e.preventDefault();
  });
  el.addEventListener("click", (e) => {
    if (held) {
      e.preventDefault();
      e.stopPropagation();
      held = false;
      return;
    }
    onTap(e);
  });
}
var HomeCard = class extends (typeof HTMLElement !== "undefined" ? HTMLElement : class {
}) {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  setConfig(config) {
    this.validate(config || {});
    this._config = config || {};
    this.shadowRoot.innerHTML = "";
    if (this._hass) this.render();
  }
  validate() {
  }
  set hass(hass) {
    const old = this._hass;
    this._hass = live(hass, this);
    followLook(this, hass);
    if (!this._config) return;
    if (!this.shadowRoot.firstChild) this.render();
    else if (!old || this.changed(old, this._hass)) this.update();
  }
  get hass() {
    return this._hass;
  }
  // Entities this card shows; it redraws only when one of them changes.
  watched() {
    return null;
  }
  changed(old, hass) {
    const list = this.watched();
    if (!list) return true;
    return list.some((id) => old.states[id] !== hass.states[id]);
  }
  call(domain, service, data = {}, target) {
    return this._hass.callService(domain, service, data, target);
  }
};

// www/floorplan/home/header-card.js
var LIGHT_WORDS = ["\u015Bwiat\u0142o w\u0142\u0105czone", "\u015Bwiat\u0142a w\u0142\u0105czone", "\u015Bwiate\u0142 w\u0142\u0105czonych"];
function lightsOnList(hass, lights) {
  const list = lights && lights.length ? ids(lights) : Object.keys(hass.states).filter((id) => id.startsWith("light."));
  return list.filter((id) => hass.states[id] && hass.states[id].state === "on");
}
function chipFor(hass, conf, now = Date.now()) {
  if (conf.type === "lights") {
    const on2 = lightsOnList(hass, conf.entities);
    if (!on2.length) return [];
    return [{
      key: "lights",
      icon: conf.icon || "mdi:lightbulb-on",
      on: true,
      title: `${on2.length} ${plural(on2.length, ...LIGHT_WORDS)}`,
      sub: on2.slice(0, 2).map((id2) => nameOf(hass, id2)).join(", ") + (on2.length > 2 ? ` +${on2.length - 2}` : ""),
      action: { icon: "mdi:power", title: "Zga\u015B wszystkie", calls: [["light", "turn_off", {}, { entity_id: on2 }]] }
    }];
  }
  if (conf.type === "media") {
    const players = conf.entities ? ids(conf.entities) : Object.keys(hass.states).filter((id2) => id2.startsWith("media_player."));
    const seen = /* @__PURE__ */ new Set();
    return players.map((id2) => hass.states[id2]).filter((st2) => st2 && (st2.state === "playing" || st2.state === "paused")).filter((st2) => {
      const m = st2.attributes.group_members || [];
      const lead = m.length > 1 ? m[0] : st2.entity_id;
      if (seen.has(lead)) return false;
      seen.add(lead);
      return !!st2.attributes.media_title;
    }).map((st2) => ({
      key: st2.entity_id,
      entity: st2.entity_id,
      icon: "mdi:music",
      image: safeImageUrl(st2.attributes.entity_picture, st2),
      title: st2.attributes.media_title,
      sub: [st2.attributes.media_artist, nameOf(hass, st2.entity_id)].filter(Boolean).join(" \xB7 "),
      action: {
        icon: st2.state === "playing" ? "mdi:pause" : "mdi:play",
        title: "Pauza / graj",
        calls: [["media_player", st2.state === "playing" ? "media_pause" : "media_play", {}, { entity_id: st2.entity_id }]]
      }
    }));
  }
  const id = conf.entity;
  const st = hass.states[id];
  if (!st) return [];
  const gate = conf.active ? hass.states[conf.active] : st;
  if (conf.show !== "always" && !isActive(gate, now)) return [];
  const name = conf.name || st.attributes.friendly_name || id;
  const a = st.attributes;
  let title = name;
  let sub = stateText(hass, st);
  const domain = domainOf2(id);
  if (a.device_class === "timestamp") {
    title = `${timeLeft(st.state, now)} do ko\u0144ca`;
    sub = `${name} \xB7 ${clock(new Date(st.state))}`;
  } else if (domain === "climate") {
    title = `${name}`;
    sub = [
      a.current_temperature != null && `${a.current_temperature}\xB0`,
      a.temperature != null && `\u2192 ${a.temperature}\xB0`,
      a.hvac_action && { heating: "grzeje", cooling: "ch\u0142odzi", idle: "czeka", fan: "wentylator", drying: "osusza" }[a.hvac_action]
    ].filter(Boolean).join(" ");
  } else if (domain === "media_player") {
    title = `${name} ${st.state === "off" ? "" : "w\u0142\u0105czony"}`.trim();
    sub = a.app_name || a.source || a.media_title || stateText(hass, st);
  } else if (domain === "vacuum") {
    sub = [stateText(hass, st), a.battery_level != null && `${a.battery_level}%`].filter(Boolean).join(" \xB7 ");
  }
  return [{
    key: id,
    entity: id,
    icon: conf.icon || a.icon || "mdi:information-outline",
    color: conf.color ? colorOf(conf.color) : null,
    title: conf.title || title,
    sub: conf.sub || sub
  }];
}
var STYLE3 = BASE + `
  :host { padding: 4px 2px 0; }
  .top { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; }
  .date { font-size:.85em; color: var(--h-muted); }
  .date::first-letter { text-transform: uppercase; }
  h1 { margin:2px 0 0; font-size: clamp(1.6em, 4vw, 2.3em); font-weight:700; letter-spacing:-.035em; line-height:1.1; }
  .summary { margin-top:4px; font-size:.88em; color: var(--h-muted); }
  .clock { font-size: clamp(2.6em, 7vw, 4em); font-weight:300; letter-spacing:-.04em; line-height:1; font-variant-numeric: tabular-nums; }
  .chips { display:flex; gap:10px; overflow-x:auto; margin: 16px -2px 0; padding: 2px 2px 10px; scrollbar-width:none; scroll-snap-type:x proximity; }
  .chips::-webkit-scrollbar { display:none; }
  .chip { ${TILE} border-radius:999px; display:flex; align-items:center; gap:10px; padding:6px 8px 6px 6px; flex:none; max-width:300px;
          cursor:pointer; scroll-snap-align:start; transition: transform .12s; }
  .chip:active { transform: scale(.97); }
  .chip .dot.img { background-size:cover; background-position:center; }
  .chip .txt { min-width:0; padding-right:6px; }
  .chip b { display:block; font-size:.82em; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .chip small { display:block; font-size:.72em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:200px; }
  .chip .act { width:30px; height:30px; border-radius:50%; flex:none; display:flex; align-items:center; justify-content:center;
               background: rgba(127,127,127,.12); }
  .chip .act:hover { background: rgba(127,127,127,.22); }
  .chip .act ha-icon { --mdc-icon-size:17px; }
  .chips:empty { display:none; }
  @media (max-width: 500px) { .top { align-items:flex-start; flex-direction:column-reverse; gap:4px; } .clock { font-size:2.2em; } }
`;
var DEFAULT_CHIPS = [{ type: "lights" }, { type: "media" }];
if (typeof HTMLElement !== "undefined" && !customElements.get("home-header-card")) {
  class HomeHeaderCard extends HomeCard {
    static getStubConfig() {
      return { chips: DEFAULT_CHIPS };
    }
    connectedCallback() {
      clearInterval(this._timer);
      this._timer = setInterval(() => this._tick(), 15e3);
    }
    disconnectedCallback() {
      clearInterval(this._timer);
    }
    getCardSize() {
      return 3;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
    // Header text depends on many entities (all lights): redraw on any change, it is cheap.
    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE3}</style>
        <div class="top">
          <div><div class="date"></div><h1></h1><div class="summary"></div></div>
          <div class="clock"></div>
        </div>
        <div class="chips"></div>`;
      this.update();
    }
    _tick() {
      if (this._hass && this.shadowRoot.firstChild) this.update();
    }
    update() {
      const hass = this._hass;
      const c = this._config;
      const now = /* @__PURE__ */ new Date();
      const $ = (s) => this.shadowRoot.querySelector(s);
      $(".date").textContent = now.toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
      const user = c.name || (hass.user && hass.user.name ? hass.user.name.split(" ")[0] : "");
      $("h1").textContent = `${greeting(now.getHours())}${user ? `, ${user}` : ""}.`;
      const lightConf = (c.chips || DEFAULT_CHIPS).find((x) => x.type === "lights");
      const on2 = lightsOnList(hass, lightConf && lightConf.entities || c.lights);
      $(".summary").textContent = c.summary || (on2.length ? `${on2.length} ${plural(on2.length, ...LIGHT_WORDS)}` : "Wszystkie \u015Bwiat\u0142a zgaszone");
      $(".clock").textContent = c.clock === false ? "" : clock(now);
      const chips = (c.chips || DEFAULT_CHIPS).flatMap((conf) => chipFor(hass, typeof conf === "string" ? { entity: conf } : conf, now.getTime()));
      const key = JSON.stringify(chips);
      if (key === this._key) return;
      this._key = key;
      const host = $(".chips");
      paint(host, chips.map((ch, i) => `
        <div class="chip" data-i="${i}" role="button" tabindex="0">
          <span class="dot ${ch.on ? "on" : ""} ${ch.image ? "img" : ""}" style="${ch.image ? `--dot:center/cover url(&quot;${escapeHtml(ch.image)}&quot;)` : ch.color ? `--dot:${escapeHtml(ch.color)};color:#fff` : ""}">${ch.image ? "" : `<ha-icon icon="${escapeHtml(ch.icon)}"></ha-icon>`}</span>
          <span class="txt"><b>${escapeHtml(ch.title)}</b><small>${escapeHtml(ch.sub || "")}</small></span>
          ${ch.action ? `<button class="act" title="${escapeHtml(ch.action.title)}"><ha-icon icon="${ch.action.icon}"></ha-icon></button>` : ""}
        </div>`).join(""));
      host.querySelectorAll(".chip").forEach((el) => {
        const ch = chips[Number(el.dataset.i)];
        on(el, "click", () => ch.entity && moreInfo(this, ch.entity));
        const act = el.querySelector(".act");
        if (act) on(act, "click", (e) => {
          e.stopPropagation();
          ch.action.calls.forEach(([d, s, data, target]) => this.call(d, s, data, target));
        });
      });
    }
  }
  customElements.define("home-header-card", HomeHeaderCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-header-card", name: "Home \u2013 nag\u0142\xF3wek", description: "Powitanie, zegar i chipy wszystkiego, co teraz dzia\u0142a" });
}

// www/floorplan/home/weather-card.js
var CONDITIONS = {
  "clear-night": ["Bezchmurnie", "mdi:weather-night", "#7c86d8"],
  cloudy: ["Pochmurno", "mdi:weather-cloudy", "#9aa4b2"],
  exceptional: ["Uwaga", "mdi:alert-circle-outline", "#ef4444"],
  fog: ["Mg\u0142a", "mdi:weather-fog", "#9aa4b2"],
  hail: ["Grad", "mdi:weather-hail", "#60a5fa"],
  lightning: ["Burza", "mdi:weather-lightning", "#8b5cf6"],
  "lightning-rainy": ["Burza z deszczem", "mdi:weather-lightning-rainy", "#8b5cf6"],
  partlycloudy: ["Cz\u0119\u015Bciowe zachmurzenie", "mdi:weather-partly-cloudy", "#f5a524"],
  pouring: ["Ulewa", "mdi:weather-pouring", "#3b82f6"],
  rainy: ["Deszcz", "mdi:weather-rainy", "#3b82f6"],
  snowy: ["\u015Anieg", "mdi:weather-snowy", "#7dd3fc"],
  "snowy-rainy": ["Deszcz ze \u015Bniegiem", "mdi:weather-snowy-rainy", "#7dd3fc"],
  sunny: ["S\u0142onecznie", "mdi:weather-sunny", "#f5a524"],
  windy: ["Wietrznie", "mdi:weather-windy", "#9aa4b2"],
  "windy-variant": ["Wietrznie", "mdi:weather-windy-variant", "#9aa4b2"]
};
var condition = (c) => CONDITIONS[c] || [c || "", "mdi:weather-cloudy", "#9aa4b2"];
var iconColor = (c, colors) => colors ? condition(c)[2] : ["sunny", "partlycloudy"].includes(c) ? "var(--home-sun, #f2b544)" : "var(--h-muted)";
var num2 = (v) => (Math.round(v * 10) / 10).toLocaleString("pl-PL");
var DAYS = ["Nd", "Pn", "Wt", "\u015Ar", "Cz", "Pt", "So"];
function dailyRows(forecast, today = /* @__PURE__ */ new Date()) {
  const days = (forecast || []).filter((d) => typeof d.temperature === "number");
  if (!days.length) return [];
  const lows = days.map((d) => typeof d.templow === "number" ? d.templow : d.temperature);
  const min = Math.min(...lows);
  const max = Math.max(...days.map((d) => d.temperature));
  const span = Math.max(1, max - min);
  return days.map((d, i) => {
    const date = new Date(d.datetime);
    const low = lows[i];
    const sameDay2 = date.toDateString() === today.toDateString();
    return {
      label: sameDay2 ? "Dzi\u015B" : DAYS[date.getDay()],
      condition: d.condition,
      high: Math.round(d.temperature),
      low: Math.round(low),
      precipitation: d.precipitation || 0,
      from: (low - min) / span * 100,
      to: (d.temperature - min) / span * 100
    };
  });
}
function hourlyItems(forecast, count = 8) {
  return (forecast || []).slice(0, count).map((h, i) => ({
    label: i === 0 ? "Teraz" : String(new Date(h.datetime).getHours()).padStart(2, "0"),
    condition: h.condition,
    temp: Math.round(h.temperature),
    precipitation: h.precipitation || 0
  }));
}
function tempColor(t) {
  if (t <= 0) return "#60a5fa";
  if (t <= 10) return "#2dd4bf";
  if (t <= 20) return "#a3e635";
  if (t <= 27) return "#fbbf24";
  return "#f97316";
}
var STYLE4 = BASE + `
  .card { display:grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 22px; }
  .now { display:flex; align-items:center; gap:14px; cursor:pointer; }
  .now .big { --mdc-icon-size: 60px; }
  .temp { font-size: 3.2em; font-weight: 300; letter-spacing: -.05em; line-height: 1; }
  .cond { font-weight: 600; font-size: .95em; margin-top: 4px; }
  .hl { font-size: .78em; color: var(--h-muted); }
  .facts { display:flex; gap:6px; flex-wrap:wrap; margin: 14px 0 12px; }
  .facts span { display:flex; align-items:center; gap:4px; font-size:.75em; padding: 4px 9px; border-radius: 999px; background: rgba(127,127,127,.1); }
  .facts ha-icon { --mdc-icon-size:14px; opacity:.7; }
  .hours { display:grid; grid-template-columns: repeat(8, minmax(0,1fr)); gap: 2px; padding: 10px 6px; border-radius: 16px; background: var(--home-tile, rgba(127,127,127,.07)); }
  .hour { display:flex; flex-direction:column; align-items:center; gap:4px; font-size:.72em; }
  .hour .h { color: var(--h-muted); }
  .hour ha-icon { --mdc-icon-size: 18px; }
  .hour .p { font-size:.92em; color: var(--h-muted); min-height: 9px; }
  .hour .t { font-weight: 600; }
  .days { display:flex; flex-direction:column; justify-content:space-between; gap: 6px; }
  .day { display:grid; grid-template-columns: 42px 22px 44px 28px 1fr 28px; align-items:center; gap: 8px; font-size: .82em; }
  .day .l { font-weight: 600; }
  .day ha-icon { --mdc-icon-size: 18px; }
  .day .p { font-size: .7em; color: var(--h-muted); }
  .day .lo { color: var(--h-muted); text-align:right; }
  .day .hi { font-weight: 600; }
  .track { position:relative; height: 5px; border-radius: 3px; background: rgba(127,127,127,.14); }
  .range { position:absolute; top:0; bottom:0; border-radius: 3px; }
  .empty { color: var(--h-muted); font-size: .8em; }
  /* days: 0 \u2192 today only, compact: now and the facts in one row, the hours under them */
  .card.today { grid-template-columns: 1fr; padding: 14px 16px; }
  .card.today .days { display:none; }
  .card.today > div:first-child { display:grid; grid-template-columns: minmax(0,1fr) auto; grid-template-areas: "now facts" "hours hours"; align-items:center; column-gap:10px; }
  .card.today .now { grid-area: now; gap:10px; }
  .card.today .now .big { --mdc-icon-size: 42px; }
  .card.today .temp { font-size: 2.3em; }
  .card.today .cond { font-size: .85em; margin-top:2px; }
  .card.today .hl { font-size: .72em; }
  .card.today .facts { grid-area: facts; flex-direction:column; align-items:flex-end; gap:3px; margin:0; }
  .card.today .facts span { background:none; padding:0; font-size:.72em; color: var(--h-muted); }
  .card.today .hours { grid-area: hours; margin-top:10px; padding: 7px 4px; border-radius: 14px; gap:0; }
  .card.today .hour { gap:2px; font-size:.68em; }
  .card.today .hour ha-icon { --mdc-icon-size: 16px; }
  .card.today .hour .p { min-height:0; }
  @container (max-width: 560px) { .card { grid-template-columns: 1fr; } }
  :host { container-type: inline-size; }
` + WEATHER_PIGMENT + LEAD_WEATHER;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-weather-card")) {
  class HomeWeatherCard extends HomeCard {
    static getStubConfig(hass) {
      const w = Object.keys(hass && hass.states || {}).find((id) => id.startsWith("weather."));
      return { entity: w || "weather.home" };
    }
    validate(config) {
      if (!config.entity || !config.entity.startsWith("weather.")) throw new Error("Podaj encj\u0119 weather.* w `entity`");
    }
    getCardSize() {
      return 5;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
    watched() {
      return [this._config.entity];
    }
    connectedCallback() {
      addLead(this);
      if (this._hass) this._subscribe();
    }
    disconnectedCallback() {
      dropLead(this);
      this._unsubscribe();
    }
    _unsubscribe() {
      (this._subs || []).forEach((p) => Promise.resolve(p).then((un) => typeof un === "function" && un()).catch(() => {
      }));
      this._subs = null;
    }
    // Forecasts come by subscription since HA 2023.9; the old `forecast` attribute is the fallback.
    _subscribe() {
      if (this._subs || !this._hass || !this._hass.connection || !this.isConnected) return;
      this._forecast = this._forecast || {};
      this._subs = ["hourly", "daily"].map((type) => this._hass.connection.subscribeMessage((msg) => {
        this._forecast[type] = msg.forecast || [];
        this.update();
      }, { type: "weather/subscribe_forecast", forecast_type: type, entity_id: this._config.entity }).catch(() => null));
    }
    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE4}</style>
        <div class="card">
          <div>
            <div class="now"><ha-icon class="big"></ha-icon><div><div class="temp"></div><div class="cond"></div><div class="hl"></div></div></div>
            <div class="facts"></div>
            <div class="hours"></div>
          </div>
          <div class="days"></div>
        </div>`;
      this.shadowRoot.querySelector(".card").classList.toggle("today", this._config.days === 0);
      this.shadowRoot.querySelector(".now").addEventListener("click", () => moreInfo(this, this._config.entity));
      this._subscribe();
      this.update();
    }
    update() {
      const root = this.shadowRoot;
      if (!root.querySelector(".card")) return;
      const st = this._hass.states[this._config.entity];
      if (!st) {
        root.querySelector(".cond").textContent = "Brak encji pogody";
        return;
      }
      const a = st.attributes;
      const [label, icon] = condition(st.state);
      const fc = this._forecast || {};
      const daily = fc.daily || a.forecast || [];
      const hourly = fc.hourly || [];
      const rows2 = dailyRows(daily.slice(0, this._config.days === 0 ? 1 : this._config.days || 6));
      const big = root.querySelector(".big");
      big.setAttribute("icon", icon);
      big.style.color = iconColor(st.state, this._config.colors);
      root.querySelector(".temp").textContent = `${Math.round(a.temperature)}\xB0`;
      root.querySelector(".cond").textContent = label;
      root.querySelector(".hl").textContent = rows2[0] ? `max ${rows2[0].high}\xB0 \xB7 min ${rows2[0].low}\xB0${rows2[0].precipitation ? ` \xB7 opady ${num2(rows2[0].precipitation)} mm` : ""}` : "";
      const facts = [
        a.wind_speed != null && ["mdi:weather-windy", `${Math.round(a.wind_speed)} ${a.wind_speed_unit || "km/h"}`],
        a.humidity != null && ["mdi:water-percent", `${Math.round(a.humidity)}%`],
        a.uv_index != null && ["mdi:white-balance-sunny", `UV ${a.uv_index}`],
        a.pressure != null && ["mdi:gauge", `${Math.round(a.pressure)} ${a.pressure_unit || "hPa"}`]
      ].filter(Boolean).slice(0, 3);
      root.querySelector(".facts").innerHTML = facts.map(([i, t]) => `<span><ha-icon icon="${i}"></ha-icon>${escapeHtml(t)}</span>`).join("");
      const hours = hourlyItems(hourly, this._config.hours || (this._config.days === 0 ? 10 : 8));
      const hoursEl = root.querySelector(".hours");
      hoursEl.style.display = hours.length ? "" : "none";
      hoursEl.style.gridTemplateColumns = `repeat(${hours.length || 1}, minmax(0,1fr))`;
      hoursEl.innerHTML = hours.map((h) => {
        const [, ic] = condition(h.condition);
        return `<div class="hour"><span class="h">${h.label}</span><ha-icon icon="${ic}" style="color:${iconColor(h.condition, this._config.colors)}"></ha-icon>
          <span class="p">${h.precipitation ? num2(h.precipitation) : ""}</span><span class="t">${h.temp}\xB0</span></div>`;
      }).join("");
      root.querySelector(".days").innerHTML = rows2.length ? rows2.map((d) => {
        const [, ic] = condition(d.condition);
        const bar = this._config.colors ? `linear-gradient(90deg,${tempColor(d.low)},${tempColor(d.high)})` : "linear-gradient(90deg, color-mix(in srgb, var(--h-accent) 45%, transparent), var(--h-accent))";
        return `<div class="day"><span class="l">${d.label}</span><ha-icon icon="${ic}" style="color:${iconColor(d.condition, this._config.colors)}"></ha-icon>
          <span class="p">${d.precipitation ? `${num2(d.precipitation)} mm` : ""}</span><span class="lo">${d.low}\xB0</span>
          <span class="track"><span class="range" style="left:${d.from}%;right:${100 - d.to}%;background:${bar}"></span></span>
          <span class="hi">${d.high}\xB0</span></div>`;
      }).join("") : '<div class="empty">Prognoza si\u0119 \u0142aduje\u2026</div>';
    }
  }
  customElements.define("home-weather-card", HomeWeatherCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-weather-card", name: "Home \u2013 pogoda", description: "Teraz, godziny i dni z paskami temperatur" });
}

// www/floorplan/home/rooms-card.js
init_paint();
init_vacuum();
var num3 = (hass, id, digits = 1) => {
  const st = id && hass.states[id];
  const v = st ? Number(st.state) : NaN;
  return Number.isFinite(v) ? v.toFixed(digits).replace(".", ",") : null;
};
var VACUUM_WORDS = { cleaning: "sprz\u0105ta", returning: "wraca do stacji", paused: "wstrzymany", error: "b\u0142\u0105d" };
function humidityNote(hass, room) {
  const st = room.humidity && hass.states[room.humidity];
  const v = st ? Number(st.state) : NaN;
  if (!Number.isFinite(v)) return null;
  const [lo, hi] = Array.isArray(room.humidity_range) ? room.humidity_range.map(Number) : [35, 60];
  const pct = `${Math.round(v)}%`;
  if (v < lo) return { text: `${pct} \xB7 sucho`, level: "low" };
  if (v > hi) return { text: `${pct} \xB7 wilgotno`, level: "high" };
  return room.humidity_always ? { text: `${pct} wilg.`, level: "ok" } : null;
}
function roomInfo(hass, room) {
  const lights = ids(room.lights).filter((id) => hass.states[id]);
  const on2 = lights.filter((id) => hass.states[id].state === "on");
  const parts = [];
  if (on2.length) parts.push(`${on2.length} ${plural(on2.length, "\u015Bwiat\u0142o", "\u015Bwiat\u0142a", "\u015Bwiate\u0142")}`);
  for (const id of ids(room.media)) {
    const st = hass.states[id];
    if (st && st.state === "playing") parts.push(`${nameOf(hass, id)} gra`);
  }
  for (const conf of room.devices || []) {
    const id = typeof conf === "string" ? conf : conf.entity;
    const st = hass.states[id];
    if (!st || !isActive(st)) continue;
    const name = nameOf(hass, conf);
    if (domainOf2(id) === "climate") {
      if (st.attributes.hvac_action === "heating") parts.push(`${name} grzeje`);
      else if (st.attributes.hvac_action === "cooling" || st.state === "cool") parts.push(`${name} ch\u0142odzi`);
    } else parts.push(`${name} ${{ vacuum: "sprz\u0105ta", fan: "dzia\u0142a", humidifier: "dzia\u0142a", media_player: "w\u0142\u0105czony" }[domainOf2(id)] || "w\u0142."}`);
  }
  const vac = room.vacuum && hass.states[room.vacuum];
  const vacuum = vac ? {
    entity: room.vacuum,
    state: vac.state,
    busy: ["cleaning", "returning"].includes(vac.state),
    battery: typeof vac.attributes.battery_level === "number" ? vac.attributes.battery_level : null
  } : null;
  if (vacuum && VACUUM_WORDS[vac.state]) parts.push(`Odkurzacz ${VACUUM_WORDS[vac.state]}`);
  const temp = num3(hass, room.temperature);
  const hum = num3(hass, room.humidity, 0);
  return {
    lights,
    on: on2,
    vacuum,
    active: parts.length > 0,
    summary: parts.length ? parts.join(" \xB7 ") : lights.length ? "Cisza, \u015Bwiat\u0142a zgaszone" : "Cisza",
    temp: temp != null ? `${temp}\xB0` : "",
    hum: hum != null ? `${hum}%` : "",
    humNote: humidityNote(hass, room)
  };
}
function roomSegment(room, segments) {
  if (room.vacuum_segment != null) return Number(room.vacuum_segment);
  const want = normName(room.vacuum_room || room.name);
  const hit = segments.find((s) => normName(s.name) === want) || segments.find((s) => normName(s.name).startsWith(want + " ") || want.startsWith(normName(s.name) + " "));
  return hit ? hit.segment : null;
}
function unknownRoom(room, segments) {
  const known = (segments || []).map((s) => s.name).filter(Boolean);
  return `nie znam pokoju \u201E${room.vacuum_room || room.name}\u201D${known.length ? ` (na mapie: ${known.join(", ")})` : ", mapa jest niedost\u0119pna"}. Wpisz \`vacuum_segment\` albo \`vacuum_room\`.`;
}
var STYLE6 = BASE + `
  .list { display:flex; flex-direction:column; gap:2px; margin: 0 -8px; }
  .room { display:flex; align-items:center; gap:12px; padding:8px; border-radius:16px; cursor:pointer; transition: background .15s; }
  .room:hover { background: var(--home-tile, rgba(127,127,127,.07)); }
  .room .dot { border-radius: 12px; width:38px; height:38px; }
  /* Active rooms: a soft tint, not a full colour block. */
  .room .dot.on { background: color-mix(in srgb, var(--h-accent) 16%, transparent); color: var(--h-accent-text, color-mix(in srgb, var(--h-accent) 85%, #000)); box-shadow:none; }
  .meta { flex:1; min-width:0; }
  .meta b { display:block; font-size:.9em; font-weight:600; }
  .meta small { display:block; font-size:.74em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .clim { text-align:right; font-size:.82em; font-weight:600; font-variant-numeric: tabular-nums; }
  .clim small { display:block; font-weight:400; font-size:.7em; color: var(--h-muted); }
  .btn { height:34px; min-width:34px; border-radius:17px; display:flex; align-items:center; justify-content:center; gap:6px; flex:none;
         background: rgba(127,127,127,.1); color: var(--h-muted); transition: background .15s, color .15s, padding .15s; font-size:.74em; font-weight:600; }
  .btn:hover { background: rgba(127,127,127,.18); }
  .btn ha-icon { --mdc-icon-size:18px; }
  .btn.on { background: color-mix(in srgb, var(--h-accent) 20%, transparent); color: var(--h-accent-text, var(--h-accent)); }
  .btn .n { font-variant-numeric: tabular-nums; }
  .btn.lights.on { padding: 0 10px 0 8px; }
  .btn.confirm { padding: 0 12px 0 10px; background: var(--h-accent); color: var(--home-on-accent, #fff); }
  .btn.busy { opacity:.6; pointer-events:none; }
  .btn.vac.on ha-icon { animation: wiggle 1.6s ease-in-out infinite; }
  @keyframes wiggle { 0%,100% { transform: rotate(-8deg); } 50% { transform: rotate(8deg); } }
  .err { font-size:.72em; color:#dc2626; padding: 2px 8px 6px 58px; }
`;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-rooms-card")) {
  class HomeRoomsCard extends HomeCard {
    static getStubConfig() {
      return { title: "Pokoje", rooms: [{ name: "Salon", icon: "mdi:sofa", lights: [] }] };
    }
    validate(config) {
      if (!Array.isArray(config.rooms) || !config.rooms.length) throw new Error("Podaj pokoje w `rooms`");
    }
    getCardSize() {
      return 1 + this._config.rooms.length;
    }
    watched() {
      return this._config.rooms.flatMap((r) => [...ids(r.lights), ...ids(r.media), ...ids(r.devices), r.temperature, r.humidity, r.vacuum].filter(Boolean));
    }
    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE6}</style>
        <div class="card"><div class="card-head"><h2>${escapeHtml(this._config.title || "Pokoje")}</h2><span class="n"></span></div>
        <div class="list"></div></div>`;
      this._confirm = null;
      this._error = null;
      this.update();
    }
    update() {
      const hass = this._hass;
      const rooms2 = this._config.rooms.map((r) => ({ r, info: roomInfo(hass, r) }));
      const active = rooms2.filter((x) => x.info.active).length;
      this.shadowRoot.querySelector(".n").textContent = active ? `${active} ${plural(active, "aktywny", "aktywne", "aktywnych")}` : "";
      const key = JSON.stringify([rooms2.map((x) => x.info), this._confirm, this._error]);
      if (key === this._key) return;
      this._key = key;
      const list = this.shadowRoot.querySelector(".list");
      this._rooms = rooms2;
      paint(list, rooms2.map(({ r, info }, i) => {
        const v = info.vacuum;
        const confirm = this._confirm === i;
        return `
        <div class="room ${info.active ? "active" : ""}" data-i="${i}" role="button" tabindex="0">
          <span class="dot ${info.active ? "on" : ""}" style="${r.color && info.active ? `background:${escapeHtml(colorOf(r.color))};color:#fff` : ""}"><ha-icon icon="${escapeHtml(r.icon || "mdi:door")}"></ha-icon></span>
          <span class="meta"><b>${escapeHtml(r.name)}</b><small>${escapeHtml(info.summary)}</small></span>
          ${info.temp ? `<span class="clim">${info.temp}${info.hum ? `<small>${info.hum}</small>` : ""}</span>` : ""}
          ${v ? `<button class="btn vac ${v.busy ? "on" : ""} ${confirm ? "confirm" : ""}" title="${v.busy ? "Ode\u015Blij do stacji" : `Posprz\u0105taj: ${escapeHtml(r.name)}`} (przytrzymaj: wi\u0119cej)">
              <ha-icon icon="${v.busy ? "mdi:home-import-outline" : "mdi:robot-vacuum"}"></ha-icon>${confirm ? "Sprz\u0105ta\u0107?" : ""}</button>` : ""}
          ${info.lights.length ? `<button class="btn lights ${info.on.length ? "on" : ""}" title="${info.on.length ? "Zga\u015B" : "Zapal"} \u015Bwiat\u0142a">
              <ha-icon icon="mdi:lightbulb${info.on.length ? "-on" : "-outline"}"></ha-icon>${info.on.length ? `<span class="n">${info.on.length}</span>` : ""}</button>` : ""}
        </div>${this._error && this._error.i === i ? `<div class="err">${escapeHtml(this._error.text)}</div>` : ""}`;
      }).join(""));
      list.querySelectorAll(".room").forEach((el) => {
        const i = Number(el.dataset.i);
        const { r, info } = rooms2[i];
        on(el, "click", () => {
          if (r.navigation_path) navigate(r.navigation_path);
          else if (r.temperature) moreInfo(this, r.temperature);
        });
        const btn = el.querySelector(".lights");
        if (btn) on(btn, "click", (e) => {
          e.stopPropagation();
          const off = info.on.length > 0;
          this.call("light", off ? "turn_off" : "turn_on", {}, { entity_id: off ? info.on : info.lights });
        });
        const vac = el.querySelector(".vac");
        if (vac && !vac._bound) {
          vac._bound = true;
          vac.addEventListener("pointerdown", (e) => e.stopPropagation());
          const now = () => Number(vac.closest(".room").dataset.i);
          bindPress(vac, (e) => {
            e.stopPropagation();
            const n3 = now();
            this._vacuumTap(n3, this._rooms[n3].r, this._rooms[n3].info.vacuum, vac);
          }, () => moreInfo(this, this._rooms[now()].r.vacuum));
        }
      });
    }
    // First tap asks, second tap starts cleaning this room; while busy, a tap sends it home.
    async _vacuumTap(i, room, v, btn) {
      this._error = null;
      if (v.busy) {
        this._confirm = null;
        this.call("vacuum", "return_to_base", {}, { entity_id: v.entity });
        return;
      }
      if (this._confirm !== i) {
        this._confirm = i;
        clearTimeout(this._confirmTimer);
        this._confirmTimer = setTimeout(() => {
          this._confirm = null;
          this.update();
        }, 4e3);
        this.update();
        return;
      }
      this._confirm = null;
      clearTimeout(this._confirmTimer);
      btn.classList.add("busy");
      try {
        let segment = room.vacuum_segment != null ? Number(room.vacuum_segment) : null;
        if (segment == null && room.vacuum_room !== false) {
          this._segments = this._segments || {};
          if (!(this._segments[v.entity] || []).length) this._segments[v.entity] = await fetchSegments(this._hass, v.entity).catch(() => []);
          segment = roomSegment(room, this._segments[v.entity]);
        }
        if (segment != null) {
          const [d, s, data] = segmentCleanCall(v.entity, [segment]);
          await this._hass.callService(d, s, data);
        } else if (room.vacuum_room === false) {
          await this._hass.callService("vacuum", "start", {}, { entity_id: v.entity });
        } else throw new Error(unknownRoom(room, this._segments[v.entity]));
      } catch (err) {
        this._error = { i, text: `Odkurzacz: ${err && err.message || err}` };
      }
      btn.classList.remove("busy");
      this._key = null;
      this.update();
    }
  }
  customElements.define("home-rooms-card", HomeRoomsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-rooms-card", name: "Home \u2013 pokoje", description: "Lista pokoi: co dzia\u0142a, temperatura, \u015Bwiat\u0142a i odkurzacz jednym klikni\u0119ciem" });
}

// www/floorplan/home/lights-card.js
var ICONS = { light: "mdi:lightbulb", switch: "mdi:power-socket-eu", fan: "mdi:fan", input_boolean: "mdi:toggle-switch" };
function lightTile(hass, conf) {
  const id = typeof conf === "string" ? conf : conf.entity;
  const st = hass.states[id];
  const on2 = !!st && st.state === "on";
  const dim = domainOf2(id) === "light" && dimmable(st);
  return {
    entity: id,
    name: nameOf(hass, conf),
    icon: typeof conf === "object" && conf.icon || st && st.attributes.icon || ICONS[domainOf2(id)] || "mdi:lightbulb",
    on: on2,
    unavailable: !st || st.state === "unavailable",
    dim,
    pct: domainOf2(id) === "light" ? brightnessPct(st) : on2 ? 100 : 0,
    color: lightColor(st),
    sub: typeof conf === "object" && conf.subtitle || ""
  };
}
var STYLE7 = BASE + `
  .head { display:flex; align-items:baseline; justify-content:space-between; margin: 0 4px 10px; }
  .head h2 { margin:0; font-size:1.15em; font-weight:600; letter-spacing:-.01em; }
  .head span { font-size:.78em; color: var(--h-muted); }
  .grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(var(--tile-min, 150px), 1fr)); gap: 12px; }
  .tile { ${TILE} position:relative; overflow:hidden; padding:14px; min-height:112px; display:flex; flex-direction:column; cursor:pointer;
          user-select:none; -webkit-user-select:none; transition: background-color .2s; touch-action: manipulation; }
  .tile::before { content:''; position:absolute; inset:0; opacity:0; transition: opacity .25s; pointer-events:none;
          background: linear-gradient(150deg, color-mix(in srgb, var(--lc) 20%, transparent), color-mix(in srgb, var(--lc) 9%, transparent)); }
  .tile.on::before { opacity:1; }
  .tile > * { position:relative; }
  .top { display:flex; align-items:flex-start; justify-content:space-between; }
  .ic { width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center;
        background: rgba(127,127,127,.12); color: var(--h-muted); transition: all .2s; }
  .ic ha-icon { --mdc-icon-size:19px; }
  /* on: a full icon and a tinted tile, no glow */
  .tile.on .ic { background: var(--lc); color: var(--h-on-accent); }
  .pct { font-size:.74em; font-weight:600; color: var(--h-muted); font-variant-numeric: tabular-nums; }
  .tile.on .pct { color: var(--h-text); }
  .name { margin-top:10px; font-size:.88em; font-weight:600; line-height:1.2; }
  .sub { font-size:.7em; color: var(--h-muted); margin-top:auto; padding-top:6px; }
  .bar { margin-top:auto; position:relative; height:22px; border-radius:11px; background: rgba(127,127,127,.12); touch-action:pan-y; cursor: ew-resize; }
  .bar::after { content:''; position:absolute; inset:-4px 0 -10px; } /* easier to hit */
  .bar .fill { position:absolute; left:0; top:0; bottom:0; width:0; border-radius:11px; background: color-mix(in srgb, var(--lc) 70%, transparent); transition: width .2s; }
  .bar.drag .fill { transition:none; }
  .tile:not(.on) .bar .fill { width:0 !important; }
  .tile.unavailable { opacity:.45; }
  /* compact: small tiles inside another card (home-room-card) */
  :host([compact]) .grid { grid-template-columns: repeat(auto-fill, minmax(var(--tile-min, 112px), 1fr)); gap: 8px; }
  :host([compact]) .tile { background: var(--home-tile, rgba(127,127,127,.07)); border: 0; box-shadow: none; -webkit-backdrop-filter:none; backdrop-filter:none;
                           border-radius: 16px; padding: 10px; min-height: 0; gap: 0; }
  :host([compact]) .ic { width:30px; height:30px; }
  :host([compact]) .ic ha-icon { --mdc-icon-size:17px; }
  :host([compact]) .name { margin-top:6px; font-size:.8em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  :host([compact]) .bar { height:12px; border-radius:6px; margin-top:8px; }
  :host([compact]) .bar .fill { border-radius:6px; }
  :host([compact]) .sub { padding-top:2px; margin-top:8px; min-height:12px; font-size:.66em; }
` + LIGHTS_PIGMENT + FIT_LIGHTS;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-lights-card")) {
  class HomeLightsCard extends HomeCard {
    static getStubConfig(hass) {
      return { title: "\u015Awiat\u0142a", entities: Object.keys(hass && hass.states || {}).filter((id) => id.startsWith("light.")).slice(0, 4) };
    }
    validate(config) {
      if (!Array.isArray(config.entities) || !config.entities.length) throw new Error("Podaj \u015Bwiat\u0142a w `entities`");
    }
    getCardSize() {
      return 1 + Math.ceil(this._config.entities.length / 2) * 2;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
    watched() {
      return this._config.entities.map((e) => typeof e === "string" ? e : e.entity);
    }
    render() {
      const c = this._config;
      this.toggleAttribute("compact", !!c.compact);
      this.shadowRoot.innerHTML = `<style>${STYLE7}</style>
        ${c.title === false ? "" : `<div class="head"><h2>${escapeHtml(c.title || "\u015Awiat\u0142a")}</h2><span class="n"></span></div>`}
        <div class="grid" style="${c.tile_width ? `--tile-min:${Number(c.tile_width)}px` : ""}"></div>`;
      this.update();
    }
    update() {
      const hass = this._hass;
      const tiles = this._config.entities.map((conf) => lightTile(hass, conf));
      const head = this.shadowRoot.querySelector(".n");
      const on2 = tiles.filter((t) => t.on).length;
      if (head) head.textContent = on2 ? `${on2} ${plural(on2, "w\u0142\u0105czone", "w\u0142\u0105czone", "w\u0142\u0105czonych")}` : "wszystkie zgaszone";
      const grid = this.shadowRoot.querySelector(".grid");
      const key = tiles.map((t) => t.entity).join();
      if (key !== this._key) {
        this._key = key;
        grid.innerHTML = tiles.map((t, i) => `
          <div class="tile" data-i="${i}" role="button" tabindex="0">
            <div class="top"><span class="ic"><ha-icon></ha-icon></span><span class="pct"></span></div>
            <div class="name">${escapeHtml(t.name)}</div>
            ${t.dim ? '<div class="bar"><div class="fill"></div></div>' : `<div class="sub">${escapeHtml(t.sub)}</div>`}
          </div>`).join("");
        grid.querySelectorAll(".tile").forEach((el) => this._bind(el, Number(el.dataset.i)));
      }
      tiles.forEach((t, i) => {
        const el = grid.children[i];
        el.classList.toggle("on", t.on);
        el.classList.toggle("unavailable", t.unavailable);
        el.querySelector(".ic").classList.toggle("wait", waiting(t.entity, "state"));
        el.setAttribute("aria-pressed", String(t.on));
        el.style.setProperty("--lc", this._config.light_colors && t.color || "var(--h-accent)");
        el.querySelector("ha-icon").setAttribute("icon", t.icon);
        if (!el.querySelector(".bar.drag")) el.querySelector(".pct").textContent = t.unavailable ? "Niedost\u0119pne" : t.on ? t.dim ? `${t.pct}%` : "W\u0142." : "Wy\u0142.";
        const fill = el.querySelector(".fill");
        if (fill && !el.querySelector(".bar.drag")) fill.style.width = `${t.pct}%`;
      });
    }
    _bind(el, i) {
      const conf = this._config.entities[i];
      const entity = typeof conf === "string" ? conf : conf.entity;
      bindPress(el, (e) => {
        if (e.target.closest(".bar")) return;
        const st = this._hass.states[entity];
        if (!st || st.state === "unavailable") return moreInfo(this, entity);
        const on2 = st.state === "on";
        this.call("homeassistant", on2 ? "turn_off" : "turn_on", {}, { entity_id: entity });
      }, () => moreInfo(this, entity));
      const bar = el.querySelector(".bar");
      if (!bar) return;
      const fill = bar.querySelector(".fill");
      const at = (e) => {
        const r = bar.getBoundingClientRect();
        return Math.max(1, Math.min(100, Math.round((e.clientX - r.left) / r.width * 100)));
      };
      let value = null;
      let start = null;
      const paint2 = (e) => {
        value = at(e);
        bar.classList.add("drag");
        el.classList.add("on");
        fill.style.width = `${value}%`;
        el.querySelector(".pct").textContent = `${value}%`;
      };
      bar.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        bar.setPointerCapture(e.pointerId);
        start = e.clientX;
      });
      bar.addEventListener("pointermove", (e) => {
        if (start == null || value == null && Math.abs(e.clientX - start) < 6) return;
        paint2(e);
      });
      const end = (e) => {
        if (start == null) return;
        if (value == null) paint2(e);
        const v = value;
        value = null;
        start = null;
        bar.classList.remove("drag");
        this.call("light", "turn_on", { brightness_pct: v }, { entity_id: entity });
      };
      bar.addEventListener("pointerup", end);
      bar.addEventListener("pointercancel", () => {
        value = null;
        start = null;
        bar.classList.remove("drag");
        this.update();
      });
      bar.addEventListener("click", (e) => e.stopPropagation());
    }
  }
  customElements.define("home-lights-card", HomeLightsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-lights-card", name: "Home \u2013 \u015Bwiat\u0142a", description: "Kafelki \u015Bwiate\u0142: klik w\u0142\u0105cza, przeci\u0105gni\u0119cie paska \u015Bciemnia" });
}

// www/floorplan/home/device-card.js
init_registry();
var STYLE8 = BASE + `
  .card { padding: 16px 18px 18px; }
  .card > * { display:block; }
`;
function hostFor(card) {
  return {
    openPopup(el) {
      card._mount(el);
      return true;
    },
    closePopup() {
    },
    planRooms: [],
    planBounds: null,
    setRoomPicker() {
    },
    highlightRooms() {
    },
    get _config() {
      return { entities: card._config.speakers || [{ entity: card._config.entity }] };
    },
    get maEntryId() {
      return card._config.ma_config_entry_id || null;
    }
  };
}
if (typeof HTMLElement !== "undefined" && !customElements.get("home-device-card")) {
  class HomeDeviceCard extends HomeCard {
    static getStubConfig(hass) {
      const id = Object.keys(hass && hass.states || {}).find((e) => /^(vacuum|climate|fan|humidifier)\./.test(e));
      return { entity: id || "vacuum.robot" };
    }
    validate(config) {
      if (!config.entity) throw new Error("Podaj `entity`");
    }
    getCardSize() {
      return 5;
    }
    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE8}</style><div class="card"></div>`;
      this._content = null;
      const conf = { ...this._config };
      delete conf.type;
      const mod = moduleFor(conf);
      const stateObj = this._hass.states[conf.entity];
      const ctx = { hass: this._hass, conf, stateObj, card: hostFor(this), anchor: null };
      if (mod.hold) mod.hold(ctx);
      else mod.tap(ctx);
      if (!this._content) this.shadowRoot.querySelector(".card").textContent = `Brak widoku dla ${conf.entity}`;
    }
    _mount(el) {
      this._content = el;
      this.shadowRoot.querySelector(".card").replaceChildren(el);
      const fix = () => {
        if (!el.shadowRoot || el.shadowRoot.querySelector("style[data-card]")) return;
        const s = document.createElement("style");
        s.dataset.card = "";
        s.textContent = ".head { margin-right:0 !important; }";
        el.shadowRoot.appendChild(s);
      };
      fix();
      requestAnimationFrame(fix);
    }
    update() {
      if (this._content) this._content.hass = this._hass;
    }
  }
  customElements.define("home-device-card", HomeDeviceCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-device-card", name: "Home \u2013 urz\u0105dzenie", description: "Pe\u0142ne sterowanie urz\u0105dzeniem: zmywarka, odkurzacz, grzejnik, oczyszczacz, \u015Bwiat\u0142o" });
}

// www/floorplan/home/room-card.js
init_live();
init_paint();
init_vacuum();

// www/floorplan/home/climate-card.js
init_paint();
function climateRow(hass, conf) {
  const id = typeof conf === "string" ? conf : conf.entity;
  const st = hass.states[id];
  if (!st) return null;
  const a = st.attributes;
  const action = { heating: "grzeje", cooling: "ch\u0142odzi", idle: "czeka", off: "wy\u0142\u0105czony", drying: "osusza", fan: "nawiew" }[a.hvac_action] || { cool: "ch\u0142odzi", heat: "grzanie", dry: "osusza", fan_only: "nawiew", auto: "auto", heat_cool: "auto" }[st.state] || (st.state === "off" ? "wy\u0142\u0105czony" : stateText(hass, st));
  const wait = waiting(id, "state") ? st.state === "off" ? "wy\u0142\u0105czam\u2026" : "w\u0142\u0105czam\u2026" : waiting(id) ? "ustawiam\u2026" : "";
  const off = st.state === "off";
  const gone2 = ["unavailable", "unknown"].includes(st.state);
  return {
    entity: id,
    name: nameOf(hass, conf),
    icon: typeof conf === "object" && conf.icon || (st.state === "cool" ? "mdi:snowflake" : "mdi:radiator"),
    current: a.current_temperature,
    target: a.temperature,
    step: a.target_temp_step || (a.temperature % 1 ? 0.5 : 0.5),
    min: a.min_temp ?? 5,
    max: a.max_temp ?? 35,
    off,
    active: ["heating", "cooling", "drying"].includes(a.hvac_action) || !a.hvac_action && st.state !== "off",
    action: gone2 ? "nie odpowiada" : wait || action,
    gone: gone2,
    // Colour: warm while it heats, blue while it cools; paler when it only keeps the temperature.
    tone: off || gone2 ? "off" : ["cooling", "drying"].includes(a.hvac_action) || !a.hvac_action && ["cool", "dry"].includes(st.state) ? "cool" : a.hvac_action === "heating" || st.state === "heat" ? "heat" : "calm",
    wait: waiting(id, "state")
  };
}
var fmt = (v) => v == null ? "\u2013" : String(Math.round(v * 10) / 10).replace(".", ",");
function barRange(r) {
  const min = Math.max(r.min, 10);
  const max = Math.min(r.max, 30);
  return max > min ? { min, max } : { min: r.min, max: r.max };
}
var barPct = (v, { min, max }) => v == null ? 0 : Math.round(Math.min(1, Math.max(0, (v - min) / (max - min))) * 1e3) / 10;
var snap = (r, v) => Math.round(Math.min(r.max, Math.max(r.min, Math.round(v / r.step) * r.step)) * 100) / 100;
var STYLE9 = BASE + `
  .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(148px, 1fr)); gap:10px; }
  .row { ${TILE} container-type:inline-size; position:relative; overflow:hidden; --tone: var(--h-muted); --tone-text: var(--h-muted); }
  :host([compact]) .grid { gap:8px; }
  :host([compact]) .row { background: var(--home-tile, rgba(127,127,127,.07)); border:0; box-shadow:none; border-radius:16px; -webkit-backdrop-filter:none; backdrop-filter:none; }
  .row[data-tone="heat"] { --tone:#e2733d; --tone-text: color-mix(in srgb, #e2733d 60%, var(--h-text)); }
  .row[data-tone="cool"] { --tone:#3d8fe0; --tone-text: color-mix(in srgb, #3d8fe0 60%, var(--h-text)); }
  .row[data-tone="calm"] { --tone: var(--h-accent); --tone-text: var(--h-accent-text); }
  .row::before { content:''; position:absolute; inset:0; opacity:0; transition: opacity .3s; pointer-events:none; background: color-mix(in srgb, var(--tone) 13%, transparent); }
  .row.active::before { opacity:1; }
  .in { position:relative; padding:10px; display:grid; gap:8px 10px; align-items:center; grid-template-columns: auto minmax(0, 1fr); }
  .dot { width:34px; height:34px; position:relative; }
  .dot::after { content:''; position:absolute; inset:-5px; } /* 44 px to touch */
  .row:not(.off) .dot { background: color-mix(in srgb, var(--tone) 22%, transparent); color: var(--tone-text); }
  .row.active .dot { background: var(--tone); color:#fff; }
  .nm { min-width:0; text-align:left; }
  .nm b, .nm small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .nm b { font-size:.82em; font-weight:600; }
  .nm small { font-size:.7em; color: var(--h-muted); }
  .row.active .nm small { color: var(--tone-text); }
  .step { grid-column: 1 / -1; display:flex; align-items:center; justify-content:space-between; }
  .step button { width:38px; height:38px; border-radius:50%; flex:none; position:relative; display:flex; align-items:center; justify-content:center; background: color-mix(in srgb, var(--h-text) 8%, transparent); }
  .step button::after { content:''; position:absolute; inset:-4px; }
  .step ha-icon { --mdc-icon-size:18px; }
  .step span { min-width:62px; text-align:center; font-size:1.4em; line-height:1; font-weight:500; letter-spacing:-.03em; font-variant-numeric: tabular-nums; }
  .row.off .step span { font-size:.95em; letter-spacing:0; color: var(--h-muted); }
  .bar { grid-column: 1 / -1; position:relative; height:8px; border-radius:4px; background: color-mix(in srgb, var(--h-text) 9%, transparent); cursor:ew-resize; touch-action:pan-y; }
  .bar::after { content:''; position:absolute; inset:-5px -4px -10px; }
  .bar .fill { position:absolute; inset:0 auto 0 0; border-radius:4px; background: color-mix(in srgb, var(--tone) 50%, transparent); transition: width .2s, background-color .3s; }
  .row.active .bar .fill { background: var(--tone); }
  .row.drag .bar .fill { transition:none; }
  .bar .now { position:absolute; top:-2px; bottom:-2px; width:3px; margin-left:-1.5px; border-radius:2px; background: var(--h-text); box-shadow:0 0 0 1.5px var(--card-background-color, #fff); }
  .row.off .bar { opacity:.6; }
  .row.gone { opacity:.5; }
  @container (min-width: 250px) {
    .in { grid-template-columns: auto minmax(0, 1fr) auto; padding:12px; }
    .step { grid-column:auto; gap:4px; }
  }
` + CLIMATE_PIGMENT + FIT_CLIMATE;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-climate-card")) {
  class HomeClimateCard extends HomeCard {
    static getStubConfig(hass) {
      return { entity: Object.keys(hass && hass.states || {}).find((e) => e.startsWith("climate.")) || "climate.salon" };
    }
    validate(config) {
      const list = config.entities || (config.entity ? [config.entity] : []);
      if (!Array.isArray(list) || !list.length) throw new Error("Podaj `entity` albo list\u0119 `entities`");
    }
    getCardSize() {
      return 1 + Math.ceil(this._list.length / 2) * 2;
    }
    getGridOptions() {
      return { columns: this._list.length > 1 ? "full" : 6, rows: "auto", min_columns: 4 };
    }
    get _list() {
      const { type, compact, entities, entity, ...rest } = this._config;
      return entities || [{ ...rest, entity }];
    }
    watched() {
      return this._list.map((e) => typeof e === "string" ? e : e.entity);
    }
    render() {
      this.toggleAttribute("compact", !!this._config.compact);
      if (!this._bound) this._bind();
      this.update();
    }
    // Redrawn in place, bound once to the root: a tap is never lost to a state coming in meanwhile.
    update() {
      this._rows = this._list.map((e) => climateRow(this._hass, e)).filter(Boolean);
      paint(this.shadowRoot, `<style>${STYLE9}</style><div class="grid">${this._rows.map((r, i) => {
        const range = barRange(r);
        return `<div class="row ${r.off ? "off" : ""} ${r.gone ? "gone" : ""} ${r.active && !r.gone ? "active" : ""} ${this._drag === r.entity ? "drag" : ""} ${this._open === r.entity ? "open" : ""}" data-tone="${r.tone}" data-c="${i}"><div class="in">
          <button class="dot ${r.wait ? "wait" : ""}" aria-pressed="${!r.off}" aria-label="${escapeHtml(r.name)}: ${r.off ? "w\u0142\u0105cz" : "wy\u0142\u0105cz"}"><ha-icon icon="${escapeHtml(r.icon)}"></ha-icon></button>
          <button class="nm"><b>${escapeHtml(r.name)}</b><small><span class="full">${r.off && !r.wait ? `teraz ${fmt(r.current)}\xB0` : `${fmt(r.current)}\xB0 \xB7 ${escapeHtml(r.action)}`}</span><span class="short">${r.off || r.gone || r.wait ? escapeHtml(r.action) : `${fmt(r.current)}\xB0 \u2192 ${fmt(r.target)}\xB0`}</span></small></button>
          <div class="step"><button class="minus" aria-label="Ch\u0142odniej"><ha-icon icon="mdi:minus"></ha-icon></button>
            <span>${r.off ? "wy\u0142." : `${fmt(r.target)}\xB0`}</span>
            <button class="plus" aria-label="Cieplej"><ha-icon icon="mdi:plus"></ha-icon></button></div>
          <div class="bar"><div class="fill" style="width:${r.off ? 0 : barPct(r.target, range)}%"></div>${r.current == null ? "" : `<div class="now" title="Teraz ${fmt(r.current)}\xB0" style="left:${barPct(r.current, range)}%"></div>`}</div>
        </div></div>`;
      }).join("")}</div>`);
    }
    // A tile shrunk to fit (see pages.js) opens for a few seconds after the last touch.
    _peek(id) {
      clearTimeout(this._peekTimer);
      this._open = id;
      this._peekTimer = setTimeout(() => {
        this._open = null;
        this.update();
      }, 5e3);
      this.update();
    }
    _set(r, value) {
      setSoon(
        this._hass,
        this,
        r.entity,
        "temperature",
        snap(r, value),
        (temperature) => this.call("climate", "set_temperature", { temperature }, { entity_id: r.entity })
      );
    }
    _bind() {
      this._bound = true;
      const root = this.shadowRoot;
      const rowOf = (e) => {
        const el = e.target.closest(".row");
        return el && climateRow(this._hass, this._rows[Number(el.dataset.c)]);
      };
      root.addEventListener("click", (e) => {
        const r = rowOf(e);
        if (!r) return;
        const el = e.target.closest(".row");
        if (!r.gone && this.hasAttribute("fit") && el.offsetWidth < 250) {
          const was = this._open === r.entity;
          if (was || !e.target.closest(".dot")) this._peek(r.entity);
          if (!was && !e.target.closest(".dot")) return void 0;
          if (e.target.closest(".step span")) return moreInfo(this, r.entity);
        }
        if (r.gone || e.target.closest(".nm")) return moreInfo(this, r.entity);
        const b = e.target.closest(".dot, .step button");
        if (!b) return;
        if (r.off || b.classList.contains("dot")) this.call("climate", r.off ? "turn_on" : "turn_off", {}, { entity_id: r.entity });
        else this._set(r, (r.target ?? 20) + (b.classList.contains("plus") ? r.step : -r.step));
      });
      let bar = null;
      let start = 0;
      root.addEventListener("pointerdown", (e) => {
        const el = e.target.closest(".bar");
        const r = el && rowOf(e);
        if (!r || r.off || r.gone || r.target == null || e.button) return;
        bar = el;
        start = e.clientX;
        el.setPointerCapture(e.pointerId);
      });
      root.addEventListener("pointermove", (e) => {
        if (!bar || !this._drag && Math.abs(e.clientX - start) < 6) return;
        const r = rowOf({ target: bar });
        this._drag = r.entity;
        const range = barRange(r);
        const box = bar.getBoundingClientRect();
        const t = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
        const value = snap(r, range.min + t * (range.max - range.min));
        if (value !== r.target) this._set(r, value);
      });
      const end = () => {
        if (!bar) return;
        bar = null;
        this._drag = null;
        this.update();
      };
      root.addEventListener("pointerup", end);
      root.addEventListener("pointercancel", end);
    }
  }
  customElements.define("home-climate-card", HomeClimateCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-climate-card", name: "Home \u2013 termostat", description: "Ma\u0142y kafelek grzejnika lub klimatyzacji: plus i minus, pasek do przeci\u0105gania, w\u0142\u0105cznik", preview: true });
}

// www/floorplan/modules/camera.js
init_registry();
init_plan_render();
init_popup_style();
var cameraModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    return {
      icon: conf.icon || "mdi:cctv",
      active: ["recording", "streaming"].includes(stateObj.state),
      pulse: false,
      unavailable: stateObj.state === "unavailable"
    };
  },
  tap(ctx) {
    const el = document.createElement("floorplan-camera-popup");
    el.conf = ctx.conf;
    el.card = ctx.card;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  }
};
registerModule("camera", cameraModule);
function streamUrl(stateObj) {
  const token = stateObj && stateObj.attributes.access_token;
  return token ? `/api/camera_proxy_stream/${stateObj.entity_id}?token=${encodeURIComponent(token)}` : null;
}
function snapshotUrl(stateObj, now = Date.now()) {
  const pic = stateObj && stateObj.attributes.entity_picture;
  if (!pic) return null;
  return `${pic}${pic.includes("?") ? "&" : "?"}t=${now}`;
}
function playCamera(img, state, onLive = () => {
}) {
  const live2 = streamUrl(state());
  let mode = "snap";
  let triedLive = false;
  let timer3 = null;
  const snap2 = () => {
    const url = snapshotUrl(state());
    if (url) img.src = url;
  };
  const poll = () => {
    onLive(false);
    if (!timer3) timer3 = setInterval(snap2, 2e3);
  };
  const goLive = () => {
    triedLive = true;
    mode = "live";
    img.src = live2;
    onLive(true);
  };
  const onLoad = () => {
    if (mode === "snap" && !triedLive && live2 && !timer3) goLive();
  };
  const onError = () => {
    if (mode === "live") {
      mode = "snap";
      snap2();
    }
    poll();
  };
  img.addEventListener("load", onLoad);
  img.addEventListener("error", onError);
  if (snapshotUrl(state())) snap2();
  else if (live2) goLive();
  if (!live2) poll();
  return () => {
    clearInterval(timer3);
    img.removeEventListener("load", onLoad);
    img.removeEventListener("error", onError);
    img.removeAttribute("src");
  };
}
var STYLE10 = BASE_STYLE + `
  .view { position:relative; margin-top:12px; border-radius:14px; overflow:hidden; background:#000; aspect-ratio:16/9; }
  .view > * { display:block; width:100%; height:100%; object-fit:contain; }
  .view .msg { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:.85rem; opacity:.7; }
  .actions { display:flex; justify-content:flex-end; margin-top:10px; }
  .actions button { font:inherit; font-size:.8rem; color:inherit; border:0; cursor:pointer; border-radius:14px; padding:7px 12px;
                    background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 8%, transparent); }
  .actions button:hover { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 14%, transparent); }
`;
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-camera-popup")) {
  class FloorplanCameraPopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.wide = true;
    }
    set hass(hass) {
      this._hass = hass;
      const st = hass.states[this.conf.entity];
      if (!this._built) this._build(st);
      this._st = st;
    }
    _build(st) {
      this._built = true;
      const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
      const state = !st ? "niedost\u0119pna" : { recording: "Nagrywa", streaming: "Na \u017Cywo", idle: "Gotowa", unavailable: "Niedost\u0119pna" }[st.state] || st.state;
      this.shadowRoot.innerHTML = `<style>${STYLE10}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub">${escapeHtml(state)}</div></h2></div>
        <div class="view"></div>
        <div class="actions"><button class="more">Szczeg\xF3\u0142y i nagrania</button></div>`;
      this.shadowRoot.querySelector(".more").addEventListener("click", () => {
        if (this.card && this.card.fireMoreInfo) this.card.fireMoreInfo(this.conf.entity);
      });
      const view = this.shadowRoot.querySelector(".view");
      if (!st || st.state === "unavailable") {
        view.innerHTML = '<div class="msg">Kamera jest niedost\u0119pna</div>';
        return;
      }
      if (!snapshotUrl(st) && !streamUrl(st)) {
        view.innerHTML = '<div class="msg">Kamera nie podaje obrazu</div>';
        return;
      }
      const img = document.createElement("img");
      img.alt = name;
      this._stop = playCamera(img, () => this._hass.states[this.conf.entity]);
      view.appendChild(img);
    }
    disconnectedCallback() {
      if (this._stop) this._stop();
      this._stop = null;
    }
  }
  customElements.define("floorplan-camera-popup", FloorplanCameraPopup);
}

// www/floorplan/home/room-card.js
function historyPoints(list) {
  return (list || []).map((p) => [Math.round((p.lu || p.last_updated_ts || Date.parse(p.last_updated) / 1e3) * 1e3), Number(p.s ?? p.state)]).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v));
}
function valueAt(points, t) {
  let v = points[0][1];
  for (const [pt, pv] of points) {
    if (pt > t) break;
    v = pv;
  }
  return v;
}
function smoothSeries(points, from, to, buckets = 48, window2 = 1) {
  if (points.length < 2 || to <= from) return points;
  const step = (to - from) / buckets;
  const out = [];
  for (let i = 0; i < buckets; i++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += valueAt(points, from + step * (i + (k + 0.5) / 4));
    out.push([from + step * (i + 0.5), sum / 4]);
  }
  const half = Math.floor(window2 / 2);
  const avg = half ? out.map(([t], i) => {
    const part = out.slice(Math.max(0, i - half), i + half + 1);
    return [t, part.reduce((a, p) => a + p[1], 0) / part.length];
  }) : out;
  return [[from, avg[0][1]], ...avg, [to, avg[avg.length - 1][1]]];
}
function monotonePath(pts) {
  const n3 = pts.length;
  if (n3 < 2) return "";
  const f = (v) => v.toFixed(1);
  if (n3 === 2) return `M${f(pts[0][0])},${f(pts[0][1])} L${f(pts[1][0])},${f(pts[1][1])}`;
  const dx = [];
  const m = [];
  for (let i = 0; i < n3 - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1));
  }
  const t = [m[0]];
  for (let i = 1; i < n3 - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n3 - 2]);
  for (let i = 0; i < n3 - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n3 - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${f(pts[i][0] + h)},${f(pts[i][1] + t[i] * h)} ${f(pts[i + 1][0] - h)},${f(pts[i + 1][1] - t[i + 1] * h)} ${f(pts[i + 1][0])},${f(pts[i + 1][1])}`;
  }
  return d;
}
function sparkPath(points, w, h, from, to, pad = 3, buckets = 24, minSpan = 0) {
  if (points.length < 2) return "";
  const series = buckets ? smoothSeries(points, from, to, buckets, 3) : [...points, [to, points[points.length - 1][1]]];
  const vals = series.map((p) => p[1]);
  const [lo, hi] = [Math.min(...vals), Math.max(...vals)];
  const span = Math.max(hi - lo, minSpan) || 1;
  const min = hi - lo < span ? (lo + hi - span) / 2 : lo;
  const x = (t) => (Math.max(from, t) - from) / (to - from) * w;
  const y = (v) => h - pad - (v - min) / span * (h - pad * 2);
  return monotonePath(series.map(([t, v]) => [x(t), y(v)]));
}
var STYLE11 = BASE + `
  .card { padding:16px; display:flex; flex-direction:column; gap:12px; position:relative; overflow:hidden; }
  /* The room's colour: a soft wash at the top and the tint of its icon. */
  .card::before { content:''; position:absolute; inset:0 0 auto 0; height:120px; pointer-events:none;
    background: linear-gradient(180deg, color-mix(in srgb, var(--room, transparent) 16%, transparent), transparent); }
  .card > * { position:relative; }
  .head .dot { background: color-mix(in srgb, var(--room, rgba(127,127,127,.5)) 20%, transparent); color: var(--room, var(--h-text)); }
  .head { display:flex; align-items:center; gap:12px; }
  .head .dot { border-radius:12px; width:40px; height:40px; }
  .chip .dot.on { background: var(--h-accent); color: var(--h-on-accent); box-shadow:none; }
  .chip { transition: background-color .2s; }
  .chip.on { background: color-mix(in srgb, var(--h-accent) 14%, transparent); }
  .title { flex:1; min-width:0; }
  .title b { display:block; font-size:1.02em; font-weight:600; letter-spacing:-.01em; }
  .title small { display:block; font-size:.74em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .clim { text-align:right; cursor:pointer; }
  .clim b { display:block; font-size:1.35em; font-weight:500; letter-spacing:-.03em; line-height:1; font-variant-numeric: tabular-nums; }
  .clim small { font-size:.72em; color: var(--h-muted); }
  .clim small[data-level="low"] { color:var(--h-warn-text); font-weight:600; }
  .clim small[data-level="high"] { color: color-mix(in srgb, #4c8fe0 60%, var(--h-text)); font-weight:600; }
  .graph { position:relative; height:46px; margin: -4px -2px 0; cursor:pointer; }
  .graph svg { width:100%; height:100%; display:block; overflow:visible; }
  .graph .t { fill:none; stroke: var(--h-accent); stroke-width:2; stroke-linejoin:round; vector-effect: non-scaling-stroke; }
  .graph .a { fill: url(#fade); stroke:none; }
  .graph .h { fill:none; stroke: var(--h-muted); stroke-width:1.2; stroke-dasharray: 3 3; opacity:.55; vector-effect: non-scaling-stroke; }
  .graph:empty { display:none; }
  .chip.confirm { background: color-mix(in srgb, var(--h-accent) 22%, transparent); }
  .chip.confirm small { color: var(--h-accent-text, var(--h-accent)); font-weight:600; }
  .act { height:30px; padding:0 12px; border-radius:15px; font-size:.74em; font-weight:600; flex:none; display:flex; align-items:center; gap:6px;
         background: rgba(127,127,127,.12); }
  .act ha-icon { --mdc-icon-size:16px; }
  .act:hover { background: rgba(127,127,127,.2); }
  .act.confirm { background: var(--h-accent); color: var(--home-on-accent, #fff); }
  .act.busy { opacity:.6; pointer-events:none; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; }
  .chip { display:flex; align-items:center; gap:7px; height:34px; padding:0 12px 0 5px; border-radius:17px; background: var(--home-tile, rgba(127,127,127,.07));
          font-size:.76em; cursor:pointer; user-select:none; -webkit-user-select:none; max-width:100%; }
  .chip .dot { width:26px; height:26px; }
  .chip .dot ha-icon { --mdc-icon-size:15px; }
  .chip b { font-weight:600; white-space:nowrap; }
  .chip small { color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  /* the camera stays dark until asked for */
  .cam { position:relative; aspect-ratio:16/9; flex:none; border-radius:18px; overflow:hidden; background:#0b0e0d; color:#fff; }
  .cam img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; cursor:pointer; }
  .cam:not(.on) img, .cam.on .play, .cam:not(.on) .stop, .cam:not(.on) .live { display:none; }
  .cam .play { position:absolute; inset:0; width:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; color:inherit; }
  .cam .play i { width:56px; height:56px; border-radius:50%; display:flex; align-items:center; justify-content:center; background: var(--h-accent); color: var(--h-on-accent, #fff); }
  .cam .play i ha-icon { --mdc-icon-size:30px; }
  .cam .play b { font-size:.88em; font-weight:600; }
  .cam .play small { font-size:.74em; opacity:.7; margin-top:-5px; }
  .cam .play:disabled { opacity:.5; cursor:default; }
  .cam .play:focus-visible { outline:2px solid var(--h-accent); outline-offset:-3px; border-radius:18px; }
  .cam .live { position:absolute; left:10px; top:10px; padding:4px 10px; border-radius:10px; font-size:.72em; font-weight:600; background:rgba(0,0,0,.55); pointer-events:none; }
  .cam .stop { position:absolute; right:8px; top:8px; width:44px; height:44px; border-radius:14px; display:flex; align-items:center; justify-content:center; color:#fff; background:rgba(0,0,0,.55); }
  .err { font-size:.72em; color:#dc2626; }
  .vac.on .dot ha-icon { animation: wiggle 1.6s ease-in-out infinite; }
  @keyframes wiggle { 0%,100% { transform: rotate(-8deg); } 50% { transform: rotate(8deg); } }
` + ROOM_PIGMENT + PAGE_STYLE;
var TOGGLE = ["light", "switch", "fan", "humidifier", "input_boolean", "climate", "media_player", "script", "scene"];
if (typeof HTMLElement !== "undefined" && !customElements.get("home-room-card")) {
  class HomeRoomCard extends HomeCard {
    static getStubConfig() {
      return { name: "Salon", icon: "mdi:sofa", lights: [] };
    }
    validate(config) {
      if (!config.name) throw new Error("Podaj `name` pokoju");
    }
    getCardSize() {
      return 4 + Math.ceil(ids(this._config.lights).length / 3) * 2;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
    watched() {
      const c = this._config;
      return [...ids(c.lights), ...ids(c.media), ...ids(c.devices), ...ids(c.climate), c.temperature, c.humidity, c.vacuum, ids([c.camera || null].filter(Boolean))[0]].filter(Boolean);
    }
    connectedCallback() {
      addRoom(this);
      clearInterval(this._histTimer);
      this._histTimer = setInterval(() => this._loadHistory(), 10 * 60 * 1e3);
      if (this._hass && this.shadowRoot.firstChild) this._loadHistory();
    }
    disconnectedCallback() {
      dropRoom(this);
      this._stopCamera();
      clearInterval(this._histTimer);
    }
    render() {
      const c = this._config;
      this.shadowRoot.innerHTML = `<style>${STYLE11}</style>
        <div class="card">
          <div class="head">
            <span class="dot"><ha-icon icon="${escapeHtml(c.icon || "mdi:door")}"></ha-icon></span>
            <span class="title"><b>${escapeHtml(c.name)}</b><small class="sum"></small></span>
            <span class="clim"><b class="temp"></b><small class="hum"></small></span>
          </div>
          <div class="graph"></div>
          <div class="cam"></div>
          <div class="lights"></div>
          <div class="rows"></div>
          <div class="chips"></div>
          <div class="err" hidden></div>
        </div>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      const color = roomColor(c.color);
      if (color) $(".card").style.setProperty("--room", color);
      const [deep, tint] = pigmentOf(c.color);
      $(".card").style.setProperty("--deep", deep);
      $(".card").style.setProperty("--tint", tint);
      if (c.temperature) {
        $(".clim").addEventListener("click", () => moreInfo(this, c.temperature));
        $(".graph").addEventListener("click", () => moreInfo(this, c.temperature));
      }
      if (ids(c.lights).length) {
        this._lights = document.createElement("home-lights-card");
        this._lights.setConfig({ title: false, compact: true, entities: c.lights, light_colors: c.light_colors });
        $(".lights").appendChild(this._lights);
      } else $(".lights").remove();
      this._climate = null;
      if (ids(c.climate).length) {
        this._climate = document.createElement("home-climate-card");
        this._climate.setConfig({ compact: true, entities: c.climate });
        $(".rows").appendChild(this._climate);
      } else $(".rows").remove();
      this._camera();
      this._chipsKey = null;
      this._confirm = false;
      this._history = null;
      this.update();
      this._loadHistory();
    }
    // `camera: camera.x` (or entity + name): a dark tile with a play button; the picture comes only after a tap
    // and stops when it goes off the screen.
    _camera() {
      const el = this.shadowRoot.querySelector(".cam");
      const conf = this._config.camera;
      this._stopCamera();
      if (!conf) {
        el.remove();
        return;
      }
      const name = typeof conf === "object" && conf.name || nameOf(this._hass, conf);
      el.innerHTML = `<img alt="${escapeHtml(name)}"><button class="play"><i><ha-icon icon="mdi:play"></ha-icon></i><b>${escapeHtml(name)}</b><small></small></button>
        <span class="live"></span><button class="stop" title="Wy\u0142\u0105cz podgl\u0105d" aria-label="Wy\u0142\u0105cz podgl\u0105d"><ha-icon icon="mdi:stop"></ha-icon></button>`;
      el.querySelector(".play").addEventListener("click", () => this._playCamera());
      el.querySelector(".stop").addEventListener("click", () => this._stopCamera());
      el.querySelector("img").addEventListener("click", () => moreInfo(this, this._cameraId));
    }
    get _cameraId() {
      const conf = this._config.camera;
      return conf && (typeof conf === "object" ? conf.entity : conf);
    }
    _playCamera() {
      const el = this.shadowRoot.querySelector(".cam");
      if (!el || this._camStop) return;
      const img = el.querySelector("img");
      const label = el.querySelector(".live");
      label.textContent = "\u0141\u0105cz\u0119\u2026";
      el.classList.add("on");
      let live2 = false;
      const shown2 = () => {
        label.textContent = live2 ? "Na \u017Cywo" : "Co 2 sekundy";
      };
      const stop = playCamera(img, () => this._hass.states[this._cameraId], (on2) => {
        live2 = on2;
        if (!on2) shown2();
      });
      img.addEventListener("load", shown2, { once: true });
      const late = setTimeout(shown2, 4e3);
      const away = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) this._stopCamera();
      });
      away.observe(el);
      const hidden2 = () => {
        if (document.hidden) this._stopCamera();
      };
      document.addEventListener("visibilitychange", hidden2);
      this._camStop = () => {
        clearTimeout(late);
        away.disconnect();
        document.removeEventListener("visibilitychange", hidden2);
        img.removeEventListener("load", shown2);
        stop();
        el.classList.remove("on");
      };
    }
    _stopCamera() {
      if (this._camStop) this._camStop();
      this._camStop = null;
    }
    // How tight the tiles are (0 … MAX_FIT): a room that is a screen of its own takes the first step that fits.
    set fit(level2) {
      this._fit = level2;
      const first = this._climate ? 1 : 0;
      for (const [el, n3] of [[this, Math.min(4, level2 - first)], [this._lights, Math.min(4, level2 - first)], [this._climate, level2]]) {
        if (!el || (el.getAttribute("fit") || "0") === String(Math.max(0, n3))) continue;
        if (n3 > 0) el.setAttribute("fit", n3);
        else el.removeAttribute("fit");
      }
    }
    get fit() {
      return this._fit || 0;
    }
    // What decides how much room the contents need.
    get fitKey() {
      const c = this._config || {};
      const err = this.shadowRoot.querySelector(".err");
      return `${ids(c.lights).length}|${ids(c.climate).length}|${this._chipsKey}|${err && !err.hidden}|${!!this._camStop}|${document.fonts ? document.fonts.status : ""}`;
    }
    async _loadHistory() {
      const c = this._config;
      if (!c.temperature || c.graph === false || !this._hass || !this._hass.callWS) return;
      const end = Date.now();
      const start = end - (c.hours_to_show || 24) * 3600 * 1e3;
      try {
        const res = await this._hass.callWS({
          type: "history/history_during_period",
          start_time: new Date(start).toISOString(),
          end_time: new Date(end).toISOString(),
          entity_ids: [c.temperature, c.humidity].filter(Boolean),
          minimal_response: true,
          no_attributes: true,
          significant_changes_only: false
        });
        this._history = { start, end, t: historyPoints(res && res[c.temperature]), h: historyPoints(res && res[c.humidity]) };
      } catch (err) {
        this._history = null;
      }
      this._renderGraph();
    }
    _renderGraph() {
      const g = this.shadowRoot.querySelector(".graph");
      if (!g) return;
      const hist = this._history;
      if (!hist || hist.t.length < 2) {
        g.innerHTML = "";
        return;
      }
      const W = 300;
      const H = 46;
      const t = sparkPath(hist.t, W, H, hist.start, hist.end, 3, 24, 3);
      const h = hist.h.length > 1 ? sparkPath(hist.h, W, H, hist.start, hist.end, 8, 24, 10) : "";
      g.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h-accent)" stop-opacity=".28"/>
        <stop offset="1" stop-color="var(--h-accent)" stop-opacity="0"/></linearGradient></defs>
        ${h ? `<path class="h" d="${h}"/>` : ""}
        <path class="a" d="${t} L${W},${H} L0,${H} Z"/><path class="t" d="${t}"/></svg>`;
    }
    update() {
      const hass = this._hass;
      const c = this._config;
      const root = this.shadowRoot;
      if (!root.querySelector(".card")) return;
      if (this._lights) this._lights.hass = hass;
      const info = roomInfo(hass, { ...c, devices: [...c.devices || [], ...c.climate || []] });
      root.querySelector(".sum").textContent = info.summary;
      root.querySelector(".temp").textContent = info.temp;
      const play2 = root.querySelector(".cam .play");
      if (play2) {
        const cam = hass.states[this._cameraId];
        const ok = cam && cam.state !== "unavailable" && (snapshotUrl(cam) || streamUrl(cam));
        play2.disabled = !ok;
        play2.querySelector("small").textContent = ok ? "Poka\u017C podgl\u0105d" : "Kamera niedost\u0119pna";
      }
      const humEl = root.querySelector(".hum");
      humEl.textContent = info.humNote ? info.humNote.text : "";
      humEl.dataset.level = info.humNote ? info.humNote.level : "";
      if (this._climate) this._climate.hass = hass;
      const vac = c.vacuum && hass.states[c.vacuum];
      const v = vac ? { ...vacuumInfo(vac), busy: ["cleaning", "returning"].includes(vac.state) } : null;
      const chips = (c.devices || []).map((conf) => {
        const id = typeof conf === "string" ? conf : conf.entity;
        const st = hass.states[id];
        if (!st) return null;
        return {
          entity: id,
          name: nameOf(hass, conf),
          icon: typeof conf === "object" && conf.icon || st.attributes.icon || "mdi:power",
          on: isActive(st),
          wait: waiting(id, "state"),
          gone: st.state === "unavailable",
          state: domainOf2(id) === "script" && waiting(id, "state") ? "uruchamiam\u2026" : stateText(hass, st),
          toggle: TOGGLE.includes(domainOf2(id)) && (typeof conf !== "object" || conf.toggle !== false)
        };
      }).filter(Boolean);
      if (v) {
        chips.unshift({
          entity: c.vacuum,
          vacuum: true,
          wait: waiting(c.vacuum, "state"),
          name: c.vacuum_name || nameOf(hass, c.vacuum),
          icon: "mdi:robot-vacuum",
          on: v.busy,
          confirm: !!this._confirm,
          state: this._sending ? "Wysy\u0142am\u2026" : this._confirm ? c.vacuum_room === false && c.vacuum_segment == null ? "Sprz\u0105ta\u0107 ca\u0142e mieszkanie?" : `Sprz\u0105ta\u0107 ${c.name.toLowerCase()}?` : v.busy ? `${v.status} \xB7 stuknij: do stacji` : `${v.status}${v.battery != null ? ` \xB7 ${v.battery}%` : ""}`
        });
      }
      const chipsKey = JSON.stringify(chips);
      if (chipsKey !== this._chipsKey) {
        this._chipsKey = chipsKey;
        const host = root.querySelector(".chips");
        this._chips = chips;
        paint(host, chips.map((ch, i) => `<div class="chip ${ch.vacuum ? "vac" : ""} ${ch.confirm ? "confirm" : ""} ${ch.on ? "on" : ""}" data-i="${i}" role="button" tabindex="0">
          <span class="dot ${ch.on ? "on" : ""} ${ch.wait ? "wait" : ""}"><ha-icon icon="${escapeHtml(ch.icon)}"></ha-icon></span><b>${escapeHtml(ch.name)}</b><small>${escapeHtml(ch.state)}</small></div>`).join(""));
        host.hidden = !chips.length;
        host.querySelectorAll(".chip").forEach((el) => {
          if (el._bound) return;
          el._bound = true;
          const ch = () => this._chips[Number(el.dataset.i)];
          bindPress(el, () => {
            const c1 = ch();
            if (c1.vacuum) return this._vacuumTap();
            if (!c1.toggle || c1.gone) return moreInfo(this, c1.entity);
            return this._switch(c1.entity);
          }, () => moreInfo(this, ch().entity));
        });
      }
    }
    // On or off by what the chip shows. A plain toggle depends on when Home Assistant gets it: two
    // quick ones to a slow device could both mean "off".
    _switch(id) {
      const domain = domainOf2(id);
      if (domain === "script" || domain === "scene") return this.call(domain, "turn_on", {}, { entity_id: id });
      const s = this._hass.states[id].state;
      const on2 = domain === "media_player" ? !MEDIA_OFF.includes(s) : s !== "off";
      return this.call("homeassistant", on2 ? "turn_off" : "turn_on", {}, { entity_id: id });
    }
    // First tap asks, second tap cleans this room; while busy, a tap sends it home.
    async _vacuumTap() {
      const c = this._config;
      if (this._sending) return;
      const busy = ["cleaning", "returning"].includes((this._hass.states[c.vacuum] || {}).state);
      const err = this.shadowRoot.querySelector(".err");
      err.hidden = true;
      if (busy) {
        this._confirm = false;
        this.call("vacuum", "return_to_base", {}, { entity_id: c.vacuum });
        return;
      }
      if (!this._confirm) {
        this._confirm = true;
        clearTimeout(this._confirmTimer);
        this._confirmTimer = setTimeout(() => {
          this._confirm = false;
          this.update();
        }, 4e3);
        this.update();
        return;
      }
      this._confirm = false;
      clearTimeout(this._confirmTimer);
      this._sending = true;
      this.update();
      try {
        let segment = c.vacuum_segment != null ? Number(c.vacuum_segment) : null;
        if (segment == null && c.vacuum_room !== false) {
          if (!this._segments || !this._segments.length) this._segments = await fetchSegments(this._hass, c.vacuum).catch(() => []);
          segment = roomSegment(c, this._segments);
        }
        if (segment != null) {
          const [d, s, data] = segmentCleanCall(c.vacuum, [segment]);
          await this._hass.callService(d, s, data);
        } else if (c.vacuum_room === false) {
          await this._hass.callService("vacuum", "start", {}, { entity_id: c.vacuum });
        } else throw new Error(unknownRoom(c, this._segments));
      } catch (e) {
        err.textContent = `Odkurzacz: ${e && e.message || e}`;
        err.hidden = false;
      }
      this._sending = false;
      this._chipsKey = null;
      this.update();
    }
  }
  customElements.define("home-room-card", HomeRoomCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-room-card", name: "Home \u2013 pok\xF3j", description: "Ca\u0142y pok\xF3j w jednej karcie: temperatura z wykresem, \u015Bwiat\u0142a, grzejnik, urz\u0105dzenia, odkurzacz" });
}

// www/floorplan/home/stay.js
var KEY = "home_place";
var FRESH = 30 * 6e4;
var HELD = 800;
var LIMIT = 5e3;
var started = false;
var place = null;
var timer2 = 0;
var samePlace = (p, path, now = Date.now(), age = Infinity) => !!p && p.path === path && p.y > 0 && now - p.t <= age;
var give = () => {
  clearInterval(timer2);
  timer2 = 0;
};
function goBack() {
  give();
  if (!place) return;
  const { y, path } = place;
  const since2 = Date.now();
  let held = since2;
  timer2 = setInterval(() => {
    const now = Date.now();
    if (location.pathname !== path || now - since2 > LIMIT) {
      give();
      return;
    }
    const page = document.scrollingElement;
    if (Math.abs(page.scrollTop - y) <= 2) {
      if (now - held > HELD) give();
      return;
    }
    held = now;
    if (page.scrollHeight - page.clientHeight >= y - 2) page.scrollTo({ top: y, behavior: "instant" });
  }, 60);
}
function leave() {
  give();
  place = { path: location.pathname, y: Math.round(document.scrollingElement.scrollTop), t: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(place));
  } catch {
  }
}
function keepPlace() {
  if (started) return;
  started = true;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) leave();
    else if (samePlace(place, location.pathname)) goBack();
  });
  for (const e of ["touchstart", "wheel", "keydown", "mousedown"]) window.addEventListener(e, give, { passive: true, capture: true });
  try {
    place = JSON.parse(localStorage.getItem(KEY));
  } catch {
  }
  if (samePlace(place, location.pathname, Date.now(), FRESH) && !document.scrollingElement.scrollTop) goBack();
}

// www/floorplan/home/dock-card.js
function activeIndex(items, pathname) {
  const parts = String(pathname || "").replace(/\/+$/, "").split("/");
  const last = parts[parts.length - 1];
  return items.findIndex((it) => String(it.path || "").replace(/^\.?\/+|\/+$/g, "").split("/").pop() === last);
}
function targetPath(path, pathname) {
  const p = String(path || "");
  if (p.startsWith("/")) return p;
  const base = String(pathname || "/").replace(/\/+$/, "").split("/").slice(0, -1).join("/");
  return `${base}/${p.replace(/^\.?\/+/, "")}`;
}
function deepQuery(root, selector, depth = 8) {
  if (!root || depth < 0) return null;
  if (root.shadowRoot) {
    const inside = deepQuery(root.shadowRoot, selector, depth - 1);
    if (inside) return inside;
  }
  const hit = root.querySelector && root.querySelector(selector);
  if (hit) return hit;
  const all = root.querySelectorAll ? root.querySelectorAll("*") : [];
  for (const el of all) {
    if (el.shadowRoot) {
      const found = deepQuery(el.shadowRoot, selector, depth - 1);
      if (found) return found;
    }
  }
  return null;
}
var HIDE_ID = "home-dock-hide-header";
var HIDE_CSS = `:host { --header-height: 0px !important; }
  .header, .toolbar, app-header, ha-top-app-bar-fixed .mdc-top-app-bar { display: none !important; }
  #view, hui-view-container { padding-top: env(safe-area-inset-top, 0px) !important; }`;
var docksOnScreen = 0;
function huiRoot() {
  return deepQuery(document.querySelector("home-assistant") || document, "hui-root");
}
function setHeaderHidden(hide) {
  const root = huiRoot();
  const sr = root && root.shadowRoot;
  if (!sr) return false;
  const editing = !!(root.lovelace && root.lovelace.editMode);
  const want = hide && !editing;
  const style = sr.getElementById(HIDE_ID);
  if (want && !style) {
    const el = document.createElement("style");
    el.id = HIDE_ID;
    el.textContent = HIDE_CSS;
    sr.appendChild(el);
  } else if (!want && style) style.remove();
  return true;
}
var STYLE12 = `
  :host { display:block; }
  /* room at the end of the view so the bar never covers the last card */
  .spacer { height: calc(84px + env(safe-area-inset-bottom, 0px)); }
  nav { ${TILE} position:fixed; z-index:5; left:50%; transform:translateX(-50%); bottom: calc(14px + env(safe-area-inset-bottom, 0px) + var(--lift, 0px));
        display:flex; gap:4px; padding:6px; border-radius:24px; max-width: calc(100vw - 24px); box-sizing:border-box;
        background: var(--home-dock-background, color-mix(in srgb, var(--card-background-color, #1c2030) 96%, transparent)); }
  button { font:inherit; color: var(--secondary-text-color, #8b93ad); background:none; border:0; cursor:pointer;
           display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; min-width:64px; height:52px; padding:0 10px;
           border-radius:18px; transition: background .15s, color .15s; -webkit-tap-highlight-color: transparent; }
  button:hover { color: var(--primary-text-color, #fff); background: rgba(127,127,127,.1); }
  button.on { color: var(--home-accent-text, var(--primary-color, #7f8fff)); background: color-mix(in srgb, var(--home-accent, var(--primary-color, #7f8fff)) 18%, transparent); }
  ha-icon { --mdc-icon-size:22px; display:inline-flex; }
  span { font-size:11px; font-weight:600; letter-spacing:.01em; white-space:nowrap; }
  /* phone: the buttons share the width, however many there are */
  @media (max-width: 480px) { nav { left:12px; right:12px; max-width:none; transform:none; gap:2px; } nav button { flex:1 1 0; min-width:0; padding:0 2px; } nav span { max-width:100%; overflow:hidden; text-overflow:ellipsis; } }
  /* a phone on its side: icons only, so the low screen is left to the cards */
  @media (orientation: landscape) and (max-height: 480px) {
    .spacer { height:60px; }
    nav { bottom: calc(8px + env(safe-area-inset-bottom, 0px) / 2 + var(--lift, 0px)); padding:4px; border-radius:20px; }
    nav button { height:40px; min-width:54px; border-radius:16px; }
    nav button span { display:none; }
    .menu { bottom: calc(62px + env(safe-area-inset-bottom, 0px) / 2) !important; max-height: calc(100vh - 80px); overflow-y:auto; }
    .menu button { flex:none; }
  }
  .menu { ${TILE} position:fixed; z-index:6; right: max(12px, calc(50vw - 260px)); bottom: calc(86px + env(safe-area-inset-bottom, 0px));
          min-width:200px; padding:6px; border-radius:18px; display:none; flex-direction:column; gap:2px;
          background: var(--home-dock-background, color-mix(in srgb, var(--card-background-color, #1c2030) 94%, transparent)); }
  .menu.open { display:flex; }
  .menu button { flex-direction:row; justify-content:flex-start; gap:12px; height:44px; min-width:0; padding:0 14px; border-radius:12px; }
  .menu button span { font-size:14px; font-weight:500; }
  .menu hr { border:0; border-top:1px solid var(--divider-color, rgba(127,127,127,.2)); margin:4px 6px; }
` + DOCK_PIGMENT;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-dock-card")) {
  class HomeDockCard extends HTMLElement {
    static getStubConfig() {
      return { items: [{ name: "Dom", icon: "mdi:home-variant-outline", path: "home" }] };
    }
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._onLocation = () => this._mark();
      this._onTurn = () => {
        (this._turns || []).forEach(clearTimeout);
        this._turns = [0, 350, 1e3].map((ms) => setTimeout(() => this._settle(), ms));
      };
    }
    setConfig(config) {
      if (!config || !Array.isArray(config.items) || !config.items.length) throw new Error("Podaj pozycje docka w `items`");
      this._config = config;
      this._render();
      if (this.isConnected) this._pages();
    }
    // After a phone is turned, Safari may keep a fixed bar where the old screen ended: it is laid out anew and, if its
    // end is still out of sight, lifted by as much. (A keyboard hides far more than a dock; that is left alone.)
    _settle() {
      const nav = this.shadowRoot.querySelector("nav");
      if (!nav || !this.isConnected) return;
      nav.style.display = "none";
      void nav.offsetHeight;
      nav.style.display = "";
      const page = document.scrollingElement;
      if (page && page.scrollLeft) page.scrollLeft = 0;
      const vv = window.visualViewport;
      if (!vv || Math.abs(vv.scale - 1) > 0.01) return;
      const lift = parseFloat(nav.style.getPropertyValue("--lift")) || 0;
      const over = Math.round(nav.getBoundingClientRect().bottom + lift - (vv.offsetTop + vv.height) + 8);
      if (over > 8 && over < 150) nav.style.setProperty("--lift", `${over}px`);
      else nav.style.removeProperty("--lift");
    }
    // `room_pages: true`: on a phone every room is a screen of its own.
    _pages() {
      if (this._stopPages) this._stopPages();
      this._stopPages = this._config && this._config.room_pages ? startPages(() => {
        const root = huiRoot();
        return !!(root && root.lovelace && root.lovelace.editMode);
      }) : null;
    }
    set hass(hass) {
      followLook(this, hass);
      this._hass = hass;
    }
    getCardSize() {
      return 1;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
    connectedCallback() {
      window.addEventListener("location-changed", this._onLocation);
      window.addEventListener("popstate", this._onLocation);
      keepPlace();
      window.addEventListener("resize", this._onTurn);
      window.addEventListener("orientationchange", this._onTurn);
      if (this._onOutside) document.addEventListener("click", this._onOutside);
      this._mark();
      docksOnScreen += 1;
      this._pages();
      document.documentElement.style.setProperty("--home-dock-space", "84px");
      if (this._config && this._config.hide_header) {
        setHeaderHidden(true);
        clearInterval(this._hideTimer);
        this._hideTimer = setInterval(() => setHeaderHidden(true), 1e3);
      }
    }
    disconnectedCallback() {
      window.removeEventListener("location-changed", this._onLocation);
      window.removeEventListener("popstate", this._onLocation);
      window.removeEventListener("resize", this._onTurn);
      window.removeEventListener("orientationchange", this._onTurn);
      (this._turns || []).forEach(clearTimeout);
      if (this._onOutside) document.removeEventListener("click", this._onOutside);
      clearInterval(this._hideTimer);
      if (this._stopPages) this._stopPages();
      this._stopPages = null;
      docksOnScreen = Math.max(0, docksOnScreen - 1);
      setTimeout(() => {
        if (docksOnScreen) return;
        setHeaderHidden(false);
        document.documentElement.style.removeProperty("--home-dock-space");
      }, 400);
    }
    _render() {
      const c = this._config;
      const items = c.items;
      const more = c.more || [];
      const hasMenu = more.length || c.hide_header;
      const btn = (it, i, attr = "data-i") => `<button ${attr}="${i}" title="${escapeHtml(it.name || "")}">
          <ha-icon icon="${escapeHtml(it.icon || "mdi:circle-outline")}"></ha-icon>${it.name ? `<span>${escapeHtml(it.name)}</span>` : ""}</button>`;
      this.shadowRoot.innerHTML = `<style>${STYLE12}</style><div class="spacer"></div>
        <nav aria-label="Widoki">${items.map((it, i) => btn(it, i)).join("")}
          ${hasMenu ? `<button class="more" aria-haspopup="menu" aria-expanded="false" title="Wi\u0119cej"><ha-icon icon="mdi:dots-horizontal"></ha-icon><span>${escapeHtml(c.more_label || "Wi\u0119cej")}</span></button>` : ""}</nav>
        ${hasMenu ? `<div class="menu" role="menu">${more.map((it, i) => btn(it, i, "data-m")).join("")}
          ${more.length ? "<hr>" : ""}
          <button data-act="edit"><ha-icon icon="mdi:pencil-outline"></ha-icon><span>Edytuj dashboard</span></button>
          <button data-act="sidebar"><ha-icon icon="mdi:menu"></ha-icon><span>Menu Home Assistant</span></button></div>` : ""}`;
      const go = (it) => {
        if (it.navigation_path || it.path) navigate(targetPath(it.navigation_path || it.path, location.pathname));
      };
      const menu = this.shadowRoot.querySelector(".menu");
      const moreBtn = this.shadowRoot.querySelector(".more");
      const close = () => {
        if (menu) {
          menu.classList.remove("open");
          moreBtn.setAttribute("aria-expanded", "false");
        }
      };
      this.shadowRoot.querySelectorAll("nav button[data-i]").forEach((b) => b.addEventListener("click", () => {
        close();
        go(items[Number(b.dataset.i)]);
        this._mark();
      }));
      if (menu) {
        moreBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const open = !menu.classList.contains("open");
          menu.classList.toggle("open", open);
          moreBtn.setAttribute("aria-expanded", String(open));
        });
        menu.querySelectorAll("button[data-m]").forEach((b) => b.addEventListener("click", () => {
          close();
          go(more[Number(b.dataset.m)]);
          this._mark();
        }));
        menu.querySelector('[data-act="edit"]').addEventListener("click", () => {
          close();
          const root = huiRoot();
          if (root && root.lovelace && root.lovelace.setEditMode) {
            root.lovelace.setEditMode(true);
            setHeaderHidden(false);
          }
        });
        menu.querySelector('[data-act="sidebar"]').addEventListener("click", () => {
          close();
          this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
        });
        if (this._onOutside) document.removeEventListener("click", this._onOutside);
        this._onOutside = close;
        if (this.isConnected) document.addEventListener("click", close);
      }
      this._mark();
    }
    _mark() {
      if (!this._config) return;
      const i = activeIndex(this._config.items, location.pathname);
      const inMore = activeIndex(this._config.more || [], location.pathname) >= 0;
      const moreBtn = this.shadowRoot.querySelector(".more");
      if (moreBtn) moreBtn.classList.toggle("on", inMore);
      this.shadowRoot.querySelectorAll("nav button[data-i]").forEach((b) => {
        const on2 = Number(b.dataset.i) === i;
        b.classList.toggle("on", on2);
        if (on2) b.setAttribute("aria-current", "page");
        else b.removeAttribute("aria-current");
      });
    }
  }
  customElements.define("home-dock-card", HomeDockCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-dock-card", name: "Home \u2013 dock", description: "P\u0142ywaj\u0105cy pasek na dole ekranu do prze\u0142\u0105czania widok\xF3w" });
}

// www/floorplan/home/tabs-card.js
function startTab(tabs, kept, def) {
  const ok = (i) => Number.isInteger(i) && i >= 0 && i < tabs.length;
  const k = Number(kept);
  if (kept != null && kept !== "" && ok(k)) return k;
  const d = tabs.findIndex((t) => t.name === def);
  return d >= 0 ? d : 0;
}
async function makeCard(conf) {
  if (window.loadCardHelpers) {
    const helpers = await window.loadCardHelpers();
    return helpers.createCardElement(conf);
  }
  const tag = String(conf.type || "").startsWith("custom:") ? conf.type.slice(7) : `hui-${conf.type}-card`;
  await customElements.whenDefined(tag);
  const el = document.createElement(tag);
  el.setConfig(conf);
  return el;
}
var STYLE13 = `
  :host { display:block; }
  .switch { display:flex; gap:4px; padding:4px; margin: 0 auto 12px; width:max-content; max-width:100%; box-sizing:border-box; border-radius:999px;
            background: var(--ha-card-background, rgba(127,127,127,.12)); border: 1px solid var(--ha-card-border-color, rgba(127,127,127,.15));
            -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); overflow-x:auto; scrollbar-width:none; }
  .switch::-webkit-scrollbar { display:none; }
  button { font:inherit; font-size:14px; font-weight:600; color: var(--secondary-text-color, #8b93ad); background:none; border:0; cursor:pointer;
           display:flex; align-items:center; gap:6px; height:38px; padding:0 16px 0 12px; border-radius:999px; white-space:nowrap; flex:none;
           transition: background .15s, color .15s; }
  button:hover { color: var(--primary-text-color, #fff); }
  button.on { color: var(--home-accent-text, var(--primary-color, #7f8fff)); background: color-mix(in srgb, var(--home-accent, var(--primary-color, #7f8fff)) 18%, transparent); }
  ha-icon { --mdc-icon-size:20px; display:inline-flex; }
  .msg { color: var(--secondary-text-color); padding: 16px; text-align:center; }
` + TABS_PIGMENT;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-tabs-card")) {
  class HomeTabsCard extends HTMLElement {
    static getStubConfig() {
      return { tabs: [{ name: "Salon", icon: "mdi:television", card: { type: "markdown", content: "Pilot salonu" } }] };
    }
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._cards = [];
    }
    setConfig(config) {
      if (!config || !Array.isArray(config.tabs) || !config.tabs.length) throw new Error("Podaj zak\u0142adki w `tabs`");
      if (config.tabs.some((t) => !t || !t.card)) throw new Error("Ka\u017Cda zak\u0142adka potrzebuje `card`");
      this._config = config;
      this._cards = [];
      const key = `home-tabs:${config.id || config.tabs.map((t) => t.name).join("|")}`;
      this._key = key;
      let kept = null;
      try {
        kept = localStorage.getItem(key);
      } catch (e) {
      }
      this._tab = startTab(config.tabs, kept, config.default);
      this._render();
    }
    set hass(hass) {
      followLook(this, hass);
      this._hass = hass;
      for (const c of this._cards) if (c) c.hass = hass;
    }
    getCardSize() {
      return 8;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
    _render() {
      const tabs = this._config.tabs;
      this.shadowRoot.innerHTML = `<style>${STYLE13}</style>
        <div class="switch" role="tablist">${tabs.map((t, i) => `<button role="tab" data-i="${i}">
          ${t.icon ? `<ha-icon icon="${escapeHtml(t.icon)}"></ha-icon>` : ""}${escapeHtml(t.name || `Karta ${i + 1}`)}</button>`).join("")}</div>
        <div class="body"></div>`;
      this.shadowRoot.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => this._show(Number(b.dataset.i))));
      this._show(this._tab);
    }
    async _show(i) {
      this._tab = i;
      try {
        localStorage.setItem(this._key, String(i));
      } catch (e) {
      }
      this.shadowRoot.querySelectorAll("button").forEach((b) => {
        const on2 = Number(b.dataset.i) === i;
        b.classList.toggle("on", on2);
        b.setAttribute("aria-selected", String(on2));
      });
      const body = this.shadowRoot.querySelector(".body");
      if (!this._cards[i]) {
        try {
          this._cards[i] = await makeCard(this._config.tabs[i].card);
        } catch (err) {
          const msg = document.createElement("div");
          msg.className = "msg";
          msg.textContent = `Nie uda\u0142o si\u0119 utworzy\u0107 karty: ${err && err.message || err}`;
          this._cards[i] = msg;
        }
        if (this._hass) this._cards[i].hass = this._hass;
      }
      if (this._tab === i) body.replaceChildren(this._cards[i]);
    }
  }
  customElements.define("home-tabs-card", HomeTabsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-tabs-card", name: "Home \u2013 zak\u0142adki", description: "Prze\u0142\u0105cznik na g\xF3rze (np. wyb\xF3r telewizora) i wybrana karta pod nim" });
}

// www/floorplan/home/alerts-card.js
var STYLE14 = BASE + `
  :host([hidden]) { display:none; }
  .strip { display:flex; flex-wrap:wrap; align-items:center; gap:8px 6px; }
  .chip { display:flex; align-items:center; gap:9px; min-height:44px; box-sizing:border-box; padding:5px 14px 5px 5px;
          border-radius:22px; background: var(--ha-card-background, var(--card-background-color, #fff));
          border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, rgba(0,0,0,.06)));
          -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4);
          cursor:pointer; user-select:none; font-size:.9em; }
  .chip .dot { width:34px; height:34px; color: var(--c, var(--h-accent-text, var(--h-accent)));
               background: color-mix(in srgb, var(--c, var(--h-accent)) 18%, transparent); }
  .chip b { font-weight:600; }
  .chip.warn { --c: #e0892b; }
  .chip.bad { --c: #e05555; }
  /* plants and batteries: an icon and a name, after the chips that matter more */
  .chip.small { order:1; position:relative; min-height:28px; gap:3px; padding:0 8px 0 5px; border-radius:14px; font-size:.68em; }
  .chip.small .dot { width:18px; height:18px; background:none; }
  .chip.small .dot ha-icon { --mdc-icon-size:15px; }
  .chip.small::after { content:''; position:absolute; inset:-8px -2px; }
  .chip:focus-visible { outline:2px solid var(--h-accent); outline-offset:2px; }
` + ALERTS_PIGMENT;
var NUMERIC = (v) => v === "" || v == null ? NaN : Number(v);
function alertActive(alert, stateObj) {
  if (!stateObj) return false;
  const asked = !alert.attribute && [].concat(alert.state ?? []).map(String).includes(stateObj.state);
  if (["unavailable", "unknown"].includes(stateObj.state) && !asked) return false;
  const raw = alert.attribute ? stateObj.attributes[alert.attribute] : stateObj.state;
  const want = alert.state != null ? [].concat(alert.state).map((s) => String(s).toLowerCase()) : null;
  if (want && !want.includes(String(raw).toLowerCase())) return false;
  const notWant = alert.state_not != null ? [].concat(alert.state_not).map((s) => String(s).toLowerCase()) : null;
  if (notWant && notWant.includes(String(raw).toLowerCase())) return false;
  const n3 = NUMERIC(raw);
  if (alert.above != null && !(n3 > Number(alert.above))) return false;
  if (alert.below != null && !(n3 < Number(alert.below))) return false;
  return true;
}
var isSmall = (alert) => alert.small != null ? !!alert.small : String(alert.entity).startsWith("plant.") || /^mdi:battery/.test(alert.icon || "");
function smallText(hass, alert, stateObj) {
  return nameOf(hass, alert) + (alert.below != null || alert.above != null ? ` ${alertText(hass, { text: "{state}" }, stateObj)}${stateObj.attributes.unit_of_measurement || (/^mdi:battery/.test(alert.icon || "") ? "%" : "")}` : "");
}
function alertText(hass, alert, stateObj) {
  const tpl = alert.text || "{name}: {state}";
  return tpl.replace(/\{(name|state|attr\.([\w]+))\}/g, (_, k, attr) => {
    if (k === "name") return nameOf(hass, alert);
    if (k === "state") {
      const v = stateObj.state;
      const n3 = Number(v);
      return Number.isFinite(n3) && String(v).includes(".") ? String(Math.round(n3)) : v;
    }
    const a = stateObj.attributes[attr];
    return a == null ? "" : String(a);
  });
}
if (typeof HTMLElement !== "undefined" && !customElements.get("home-alerts-card")) {
  class HomeAlertsCard extends HomeCard {
    static getStubConfig() {
      return { alerts: [{ entity: "todo.lista_zakupow", above: 0, icon: "mdi:cart-outline", text: "Zakupy: {state}" }] };
    }
    validate(config) {
      if (!Array.isArray(config.alerts) || !config.alerts.every((a) => a && a.entity)) throw new Error("Podaj `alerts`: list\u0119 z polem `entity`");
    }
    getCardSize() {
      return this.hidden ? 0 : 1;
    }
    getGridOptions() {
      return { columns: "full" };
    }
    watched() {
      return this._config.alerts.map((a) => a.entity);
    }
    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE14}</style><div class="strip" role="list"></div>`;
      this._key = null;
      this.update();
    }
    update() {
      const hass = this._hass;
      const shown2 = this._config.alerts.map((a) => ({ a, st: hass.states[a.entity] })).filter(({ a, st }) => alertActive(a, st)).map(({ a, st }) => ({ a, text: alertText(hass, a, st), short: isSmall(a) ? smallText(hass, a, st) : "" }));
      const key = JSON.stringify(shown2.map((s) => [s.a.entity, s.text, s.short]));
      if (key === this._key) return;
      this._key = key;
      this.hidden = !shown2.length && !this._config.show_empty;
      if (this._config.show_empty && !shown2.length) {
        this.shadowRoot.querySelector(".strip").innerHTML = '<span class="muted">Wszystko w porz\u0105dku</span>';
        return;
      }
      const strip = this.shadowRoot.querySelector(".strip");
      strip.innerHTML = shown2.map(({ a, text, short }, i) => `<div class="chip ${a.level === "bad" ? "bad" : a.level === "warn" ? "warn" : ""} ${short ? "small" : ""}" role="listitem" aria-label="${escapeHtml(text)}" title="${escapeHtml(text)}" tabindex="0" data-i="${i}">
        <span class="dot"><ha-icon icon="${escapeHtml(a.icon || "mdi:alert-circle-outline")}"></ha-icon></span><b>${escapeHtml(short || text)}</b></div>`).join("");
      strip.querySelectorAll(".chip").forEach((el) => {
        const { a } = shown2[Number(el.dataset.i)];
        const tap = () => {
          const path = a.navigation_path || a.path;
          if (path) navigate(targetPath(path, location.pathname));
          else moreInfo(this, a.entity);
        };
        bindPress(el, tap, () => moreInfo(this, a.entity));
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            tap();
          }
        });
      });
    }
  }
  customElements.define("home-alerts-card", HomeAlertsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-alerts-card", name: "Home \u2013 co wymaga uwagi", description: "Pasek alert\xF3w: widoczny tylko, gdy co\u015B wymaga uwagi" });
}

// www/floorplan/home/printer-card.js
init_live();
init_paint();
var PARTS = {
  status: ["sensor", ["print_status"]],
  stage: ["sensor", ["current_stage", "stage"]],
  progress: ["sensor", ["print_progress"]],
  remaining: ["sensor", ["remaining_time"]],
  end: ["sensor", ["end_time"]],
  task: ["sensor", ["task_name", "subtask_name", "gcode_filename", "gcode_file"]],
  layer: ["sensor", ["current_layer"]],
  layers: ["sensor", ["total_layer_count", "total_layers"]],
  nozzle: ["sensor", ["nozzle_temperature", "nozzle_temp"]],
  nozzle_target: ["sensor", ["target_nozzle_temperature", "nozzle_target_temperature", "target_nozzle_temp"]],
  bed: ["sensor", ["bed_temperature", "bed_temp"]],
  bed_target: ["sensor", ["target_bed_temperature", "bed_target_temperature", "target_bed_temp"]],
  speed: ["select", ["printing_speed", "print_speed"]],
  light: ["light", ["chamber_light"]],
  camera: ["camera", ["camera", "chamber_camera"]],
  cover: ["image", ["cover_image"]],
  pause: ["button", ["pause_printing", "pause"]],
  resume: ["button", ["resume_printing", "resume"]],
  stop: ["button", ["stop_printing", "stop"]],
  error: ["binary_sensor", ["hms_errors", "print_error"]],
  weight: ["sensor", ["print_weight"]],
  length: ["sensor", ["print_length"]]
};
var STATUS2 = {
  idle: ["Wolna", "idle"],
  running: ["Drukuje", "run"],
  printing: ["Drukuje", "run"],
  prepare: ["Przygotowanie", "run"],
  init: ["Przygotowanie", "run"],
  slicing: ["Ci\u0119cie modelu", "run"],
  pause: ["Wstrzymana", "pause"],
  paused: ["Wstrzymana", "pause"],
  finish: ["Gotowe", "done"],
  finished: ["Gotowe", "done"],
  failed: ["B\u0142\u0105d druku", "bad"],
  offline: ["Offline", "off"],
  unavailable: ["Niedost\u0119pna", "off"],
  unknown: ["Nieznany stan", "off"]
};
var STAGES = {
  printing: "Drukowanie",
  heatbed_preheating: "Grzanie sto\u0142u",
  heating_hotend: "Grzanie dyszy",
  auto_bed_leveling: "Poziomowanie sto\u0142u",
  scanning_bed_surface: "Skanowanie sto\u0142u",
  calibrating_extrusion: "Kalibracja ekstruzji",
  calibrating_extrusion_flow: "Kalibracja przep\u0142ywu",
  changing_filament: "Zmiana filamentu",
  cleaning_nozzle_tip: "Czyszczenie dyszy",
  homing_toolhead: "Bazowanie g\u0142owicy",
  checking_extruder_temperature: "Sprawdzanie temperatury",
  cooling_chamber: "Ch\u0142odzenie",
  paused_user: "Wstrzymane",
  paused_filament_runout: "Sko\u0144czy\u0142 si\u0119 filament",
  paused_front_cover_falling: "Pauza: os\u0142ona",
  paused_nozzle_temperature_malfunction: "Pauza: temperatura dyszy",
  filament_loading: "\u0141adowanie filamentu",
  filament_unloading: "Wysuwanie filamentu",
  calibrating_motor_noise: "Kalibracja silnik\xF3w",
  inspecting_first_layer: "Kontrola pierwszej warstwy",
  sweeping_xy_mech_mode: "Kompensacja drga\u0144",
  waiting_for_heatbed_temperature: "Grzanie sto\u0142u",
  identifying_build_plate_type: "Rozpoznawanie p\u0142yty",
  motor_noise_calibration: "Kalibracja silnik\xF3w",
  idle: ""
};
var SPEEDS = { silent: "Cichy", standard: "Standard", sport: "Sport", ludicrous: "Turbo" };
var num4 = (st) => {
  const v = st ? Number(st.state) : NaN;
  return Number.isFinite(v) ? v : null;
};
var words = (s) => String(s || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
var STATUS_ID = /^sensor\..+_(print_status|status_druku)$/;
function statusEntity(hass, config) {
  if (config.entity) return config.entity;
  const states = hass && hass.states || {};
  const reg = hass && hass.entities || {};
  if (config.prefix) return [`sensor.${config.prefix}_print_status`, `sensor.${config.prefix}_status_druku`].find((id) => states[id]);
  return Object.keys(states).find((id) => reg[id] && reg[id].platform === "bambu_lab" && reg[id].translation_key === "print_status") || Object.keys(states).find((id) => STATUS_ID.test(id));
}
function printerPrefix(hass, config) {
  if (config.prefix) return config.prefix;
  const id = statusEntity(hass, config);
  return id ? id.replace(/^\w+\./, "").replace(/_(print_status|status_druku)$/, "") : null;
}
function findParts(hass, config) {
  const prefix = printerPrefix(hass, config);
  const states = hass && hass.states || {};
  const reg = hass && hass.entities || {};
  const over = config.entities || {};
  const status = statusEntity(hass, config);
  const device = reg[status] && reg[status].device_id || null;
  const out = { prefix, device };
  const ids2 = Object.keys(states);
  const find2 = (domain, keys) => {
    const mine = ids2.filter((id) => id.startsWith(`${domain}.`) && reg[id] && (device ? reg[id].device_id === device : prefix && id.startsWith(`${domain}.${prefix}_`)));
    for (const k of keys) {
      const hit = mine.find((id) => reg[id].translation_key === k);
      if (hit) return hit;
    }
    return prefix ? keys.map((k) => `${domain}.${prefix}_${k}`).find((id) => states[id]) : void 0;
  };
  for (const [part, [domain, keys]] of Object.entries(PARTS)) out[part] = over[part] || find2(domain, keys);
  if (!over.status && status) out.status = status;
  if (!out.camera) out.camera = find2("image", ["p1p_camera", "camera"]);
  return out;
}
function spools(hass, config, parts) {
  const states = hass && hass.states || {};
  const reg = hass && hass.entities || {};
  const devices = hass && hass.devices || {};
  const { prefix, device } = parts;
  const keyOf = (id) => reg[id] && reg[id].translation_key;
  const isExternal = (id) => keyOf(id) === "external_spool" || /external_?spool/.test(id);
  const mine = (id) => {
    const d = reg[id] && reg[id].device_id;
    if (device && d) return d === device || Boolean(devices[d] && devices[d].via_device_id === device);
    return Boolean(prefix) && id.startsWith(`sensor.${prefix}_`);
  };
  let ids2 = config.trays || Object.keys(states).filter((id) => id.startsWith("sensor.") && (keyOf(id) === "tray" || /_tray_\d+$/.test(id) || isExternal(id)) && mine(id)).sort((a, b) => isExternal(a) - isExternal(b) || a.localeCompare(b, "en", { numeric: true }));
  if (config.ams === false) ids2 = ids2.filter(isExternal);
  const list = ids2.map((id) => states[id]).filter(Boolean).map((st) => {
    const a = st.attributes;
    const m = typeof a.color === "string" && /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(a.color);
    const color = m && m[2] !== "00" ? `#${m[1]}` : null;
    const type = a.type && a.type !== "Empty" ? a.type : "";
    const empty = a.empty === true || !type && !color || st.state === "empty";
    return {
      id: st.entity_id,
      color,
      type: type || (empty ? "" : String(st.state)),
      name: a.name || a.filament_name || "",
      remain: typeof a.remain === "number" && a.remain >= 0 ? a.remain : null,
      active: a.active === true || a.in_use === true,
      empty,
      external: isExternal(st.entity_id)
    };
  });
  if (list.length === 1 && list[0].external) list[0].active = !list[0].empty;
  return list;
}
function remainingMinutes(st) {
  const v = num4(st);
  if (v === null) return null;
  const u = String(st.attributes && st.attributes.unit_of_measurement || "min").toLowerCase();
  return u.startsWith("h") ? v * 60 : u === "s" ? v / 60 : v;
}
function duration(min) {
  if (min === null || min === void 0) return "";
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
}
function printerInfo(hass, parts, now = Date.now()) {
  const s = (p) => parts[p] && hass.states[parts[p]];
  const statusSt = s("status");
  const raw = statusSt ? String(statusSt.state).toLowerCase() : "unavailable";
  const [label, kind] = STATUS2[raw] || [words(raw), "idle"];
  const stageSt = s("stage");
  const stage = stageSt ? STAGES[stageSt.state] ?? words(stageSt.state) : "";
  const min = remainingMinutes(s("remaining"));
  let end = null;
  const endSt = s("end");
  if (endSt && Number.isFinite(Date.parse(endSt.state))) end = new Date(endSt.state);
  else if (min !== null && min > 0) end = new Date(now + min * 6e4);
  const busy = kind === "run" || kind === "pause";
  const speedSt = s("speed");
  const errorSt = s("error");
  return {
    raw,
    label,
    kind,
    busy,
    stage: stage && stage !== label ? stage : "",
    progress: num4(s("progress")),
    remaining: min,
    end,
    task: s("task") ? String(s("task").state).replace(/\.(gcode|3mf)$/i, "") : "",
    layer: num4(s("layer")),
    layers: num4(s("layers")),
    nozzle: num4(s("nozzle")),
    nozzleTarget: num4(s("nozzle_target")),
    bed: num4(s("bed")),
    bedTarget: num4(s("bed_target")),
    speed: speedSt ? speedSt.state : null,
    speeds: speedSt ? speedSt.attributes.options || [] : [],
    light: s("light") ? s("light").state === "on" : null,
    cover: s("cover") ? s("cover").attributes.entity_picture || null : null,
    weight: num4(s("weight")),
    length: num4(s("length")),
    error: errorSt ? errorSt.state === "on" : false,
    errorText: errorSt && errorSt.state === "on" ? errorSt.attributes.Error || errorSt.attributes["1-Error"] || errorSt.attributes.error || "" : ""
  };
}
var PART = "M136 357 C124 330 122 312 138 292 C146 281 145 268 138 254 L178 254 C171 268 170 281 178 292 C194 312 192 330 180 357 Z";
var PRINTER_SVG = `<svg class="mini" viewBox="0 0 388 451" aria-hidden="true">
  <defs>
    <linearGradient id="g-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbfc"/><stop offset="1" stop-color="#d3d6db"/></linearGradient>
    <linearGradient id="g-col" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9da1a8"/><stop offset=".16" stop-color="#c9ccd1"/><stop offset=".8" stop-color="#dfe1e5"/><stop offset="1" stop-color="#a9adb4"/></linearGradient>
    <linearGradient id="g-arm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eceef0"/><stop offset=".5" stop-color="#c3c7cc"/><stop offset="1" stop-color="#a4a8af"/></linearGradient>
    <pattern id="g-lay" width="8" height="5" patternUnits="userSpaceOnUse"><rect width="8" height="1.2" fill="#000" opacity=".16"/></pattern>
    <clipPath id="g-cut"><rect class="cut" x="100" y="357" width="120" height="0"/></clipPath>
  </defs>
  <ellipse cx="222" cy="443" rx="128" ry="6" fill="#000" opacity=".22"/>
  <g class="spool"><circle class="sp-c" cx="318" cy="222" r="58"/><circle cx="318" cy="222" r="57" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>
    <circle cx="318" cy="222" r="44" fill="none" stroke="#000" stroke-opacity=".14" stroke-width="2"/><circle cx="318" cy="222" r="26" fill="#3a3d44"/>
    <path d="M318 199v46M295 222h46" stroke="#6a6e76" stroke-width="5"/></g>
  <rect x="262" y="54" width="51" height="340" rx="5" fill="url(#g-col)"/><rect x="262" y="52" width="51" height="13" rx="5" fill="#5d6067"/>
  <path d="M277 68V388M299 68V388" stroke="#8d9198" stroke-width="1.5" opacity=".55"/>
  <g fill="#8a8e95"><circle cx="288" cy="190" r="3"/><circle cx="288" cy="232" r="3"/><circle cx="288" cy="274" r="3"/><circle cx="288" cy="316" r="3"/></g>
  <path d="M232 372h7v26h-7z" fill="#4a4d54"/>
  <path d="M118 437V405q0-10 10-10h10l3-14q1-7 8-7h38q7 0 8 7l3 14h54v42q0 2-2 2H120q-2 0-2-2z" fill="url(#g-body)"/>
  <rect x="248" y="386" width="80" height="53" rx="6" fill="url(#g-body)"/><rect x="253" y="391" width="70" height="40" rx="3.5" fill="#0c0d10"/>
  <text class="scr" x="288" y="419" text-anchor="middle"></text>
  <rect x="122" y="364" width="98" height="11" rx="3" fill="#33363c"/>
  <rect class="plate" x="60" y="357" width="197" height="7.5" rx="2.5"/>
  <path class="ghost" d="${PART}"/>
  <g clip-path="url(#g-cut)"><path class="po" d="${PART}"/><path d="${PART}" fill="url(#g-lay)"/></g>
  <g class="gantry">
    <path d="M6 143h13v28h38v21H11q-5 0-5-5z" fill="#6d7178"/>
    <rect x="3" y="117" width="26" height="33" rx="6" fill="#84888f"/>
    <rect x="22" y="120" width="292" height="26" fill="url(#g-arm)"/><path d="M22 133h292" stroke="#8f939a" stroke-width="1.5" opacity=".6"/>
    <rect x="306" y="98" width="64" height="61" rx="8" fill="url(#g-body)"/><rect x="370" y="104" width="13" height="20" rx="4" fill="#5d6067"/>
    <path d="M292 82h27q8 0 8 8v9h-14v-7h-21z" fill="#d9dbdf"/>
    <g class="head">
      <rect x="150" y="17" width="16" height="56" rx="3" fill="#c5c8cd"/><rect x="149" y="13" width="18" height="9" rx="3" fill="#5d6067"/>
      <path d="M130 146h57v18l-9 5h-39l-9-5z" fill="#3c3f45"/>
      <path d="M133 76q0-9 9-9h37q6 0 8 6l5 13v55q0 9-9 9h-41q-9 0-9-9z" fill="url(#g-body)"/>
      <circle cx="165" cy="103" r="15.5" fill="#34363b"/><circle cx="165" cy="103" r="6.5" fill="#d8a93c"/>
      <path d="M150 166h16l-5 8v4h-6v-4z" fill="#c98f2e"/>
    </g>
  </g>
</svg>`;
function miniGeometry(pct, kind) {
  const bedTop = 357;
  const maxH = 103;
  const nozzle = 178;
  const busy = kind === "run" || kind === "pause";
  const shown2 = busy || kind === "done" || kind === "bad";
  const h = shown2 ? Math.max(busy ? 1 : 0, Math.min(100, Math.max(0, pct)) / 100 * maxH) : 0;
  const top = bedTop - h;
  const gantry = busy ? top - nozzle : 12;
  return { h: +h.toFixed(2), y: +top.toFixed(2), gantry: +gantry.toFixed(2), moving: kind === "run" };
}
var STYLE15 = BASE + `
  [hidden] { display:none !important; }
  .card { padding:16px 16px 14px; position:relative; overflow:hidden; }
  /* a soft glow in the colour of the filament being used */
  .card::before { content:''; position:absolute; inset:-40% -20% auto auto; width:70%; aspect-ratio:1; border-radius:50%; pointer-events:none;
                  background: radial-gradient(circle, color-mix(in srgb, var(--fil, var(--h-accent)) 30%, transparent), transparent 70%); opacity:.55; }
  .card > * { position:relative; }
  .top { display:flex; align-items:center; gap:10px; }
  .top .dot { width:38px; height:38px; }
  .top .dot ha-icon { --mdc-icon-size:21px; }
  .name { flex:1; min-width:0; }
  .name b { display:block; font-size:1.02em; font-weight:600; letter-spacing:-.01em; }
  .pill { display:inline-flex; align-items:center; gap:6px; margin-top:2px; font-size:.76em; color: var(--h-muted); }
  .pill i { width:7px; height:7px; border-radius:50%; background: var(--st, var(--h-muted)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--st, transparent) 22%, transparent); }
  :host([data-kind="run"]) .pill i { animation: blink 1.6s ease-in-out infinite; }
  @keyframes blink { 50% { opacity:.35; } }
  .ib { width:38px; height:38px; border-radius:12px; display:flex; align-items:center; justify-content:center; color: var(--h-muted); flex:none;
        background: rgba(127,127,127,.1); transition: background .15s, color .15s; }
  .ib:hover { background: rgba(127,127,127,.18); color: var(--h-text); }
  .ib.on { color:#f4b43a; background: color-mix(in srgb, #f4b43a 18%, transparent); }
  .ib[hidden] { display:none; }

  .hero { display:flex; align-items:center; gap:16px; margin-top:14px; }
  .view { flex:0 0 44%; max-width:210px; padding:10px 8px 6px; border-radius:20px; cursor:pointer;
          background: radial-gradient(circle at 45% 55%, color-mix(in srgb, var(--fil, var(--h-accent)) 16%, transparent), transparent 72%), rgba(127,127,127,.09); }
  .mini { display:block; width:100%; height:auto; overflow:visible; }
  .mini .plate { fill:#26282d; stroke:#6b6f77; stroke-width:1; }
  .mini.hot .plate { stroke:#f08a3c; stroke-width:2; }
  .mini .po { fill: var(--fil, var(--h-accent)); }
  .mini .ghost { fill: none; stroke: color-mix(in srgb, var(--h-text) 38%, transparent); stroke-width:2; stroke-dasharray:5 5; display:none; }
  :host([data-kind="run"]) .mini .ghost, :host([data-kind="pause"]) .mini .ghost { display:inline; }
  .mini .cut { transition: height .6s ease, y .6s ease; }
  .mini .sp-c { fill: var(--reel, #8d9199); }
  .mini .spool.none { display:none; }
  .mini .scr { font: 600 23px/1 var(--ha-font-family-body, system-ui, sans-serif); fill:#fff; }
  .mini .gantry { transition: transform .6s ease; }
  :host([data-kind="run"]) .mini .head { animation: sweep 2.6s ease-in-out infinite alternate; }
  :host([data-kind="run"]) .mini .spool { transform-origin: 318px 222px; animation: spin 14s linear infinite; }
  :host([data-kind="off"]) .mini { opacity:.45; }
  @keyframes sweep { from { transform: translateX(-24px); } to { transform: translateX(24px); } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .mini .head, .mini .spool, .pill i, .ticks i { animation:none !important; } }
  .thumb { width:22px; height:22px; border-radius:7px; object-fit:cover; vertical-align:-6px; margin-right:6px; background: rgba(127,127,127,.15); }
  .facts { flex:1; min-width:0; }
  .pct { font-size:2.5em; font-weight:300; letter-spacing:-.04em; line-height:1; font-variant-numeric: tabular-nums; }
  .pct small { font-size:.42em; font-weight:500; margin-left:2px; color: var(--h-muted); letter-spacing:0; }
  .task { margin-top:6px; font-weight:600; font-size:.92em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .meta { margin-top:3px; font-size:.78em; color: var(--h-muted); line-height:1.45; }
  .meta b { color: var(--h-text); font-weight:600; }
  .stage { display:inline-block; margin-top:6px; font-size:.72em; font-weight:600; padding:3px 9px; border-radius:999px;
           color: var(--h-accent-text, var(--h-accent)); background: color-mix(in srgb, var(--h-accent) 15%, transparent); }
  .stage:empty { display:none; }
  .idle-title { font-size:1.35em; font-weight:500; letter-spacing:-.02em; }

  .layers { margin-top:12px; }
  .layers .lt { display:flex; justify-content:space-between; font-size:.72em; color: var(--h-muted); margin-bottom:5px; font-variant-numeric: tabular-nums; }
  .ticks { display:flex; gap:2px; height:8px; }
  .ticks i { flex:1; border-radius:2px; background: rgba(127,127,127,.16); }
  .ticks i.on { background: var(--fil, var(--h-accent)); }
  .ticks i.now { background: var(--fil, var(--h-accent)); animation: blink 1.2s ease-in-out infinite; }

  .temps { display:grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap:8px; margin-top:12px; }
  .t { border-radius:16px; padding:10px 12px; background: rgba(127,127,127,.08); display:flex; align-items:center; gap:10px; cursor:pointer; }
  .t ha-icon { --mdc-icon-size:20px; color: var(--h-muted); }
  .t.hot ha-icon { color:#f08a3c; }
  .t .tv { flex:1; min-width:0; }
  .t small { display:block; font-size:.7em; color: var(--h-muted); }
  .t b { font-size:1.15em; font-weight:500; font-variant-numeric: tabular-nums; }
  .t b span { font-size:.68em; color: var(--h-muted); font-weight:400; }
  .t .tb { height:3px; margin-top:5px; border-radius:2px; background: rgba(127,127,127,.18); overflow:hidden; }
  .t .tb i { display:block; height:100%; border-radius:2px; background: linear-gradient(90deg, #f2b544, #f08a3c); }
  .t:not(.hot) .tb i { background: rgba(127,127,127,.45); }

  .spools { display:flex; gap:8px; margin-top:12px; }
  .sp { flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; gap:4px; padding:9px 4px 8px; border-radius:14px; cursor:pointer;
        background: rgba(127,127,127,.06); border:1px solid transparent; transition: background .15s; }
  .sp:hover { background: rgba(127,127,127,.12); }
  .sp.active { border-color: color-mix(in srgb, var(--c) 70%, transparent); background: color-mix(in srgb, var(--c) 12%, transparent); }
  .reel { width:30px; height:30px; border-radius:50%; position:relative; background: var(--c);
          box-shadow: inset 0 0 0 2px rgba(255,255,255,.25), inset 0 -6px 10px rgba(0,0,0,.22), 0 3px 8px rgba(0,0,0,.25); }
  .reel::after { content:''; position:absolute; inset:10px; border-radius:50%; background: var(--ha-card-background, var(--card-background-color, #1c1f26)); box-shadow: inset 0 1px 2px rgba(0,0,0,.4); }
  .sp.empty .reel { background:none; box-shadow:none; border:2px dashed rgba(127,127,127,.4); }
  .sp.empty .reel::after { display:none; }
  .sp b { font-size:.72em; font-weight:600; max-width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sp small { font-size:.64em; color: var(--h-muted); font-variant-numeric: tabular-nums; }
  .sp.active small { color: var(--h-text); }

  /* one external spool: a row of its own */
  .sp.one { flex-direction:row; gap:12px; padding:10px 14px 10px 12px; border-color:transparent; background: rgba(127,127,127,.08); }
  .sp.one .reel { width:36px; height:36px; flex:none; }
  .sp.one .reel::after { inset:12px; }
  .sp.one .fn { flex:1; min-width:0; }
  .sp.one b { display:block; font-size:.9em; }
  .sp.one small { display:block; font-size:.72em; margin-top:1px; color: var(--h-muted); }
  .sp.one .use { text-align:right; flex:none; }
  .sp.one .use b { font-weight:500; font-variant-numeric: tabular-nums; }

  .ctl { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; align-items:center; }
  .btn { height:40px; padding:0 16px; border-radius:13px; display:inline-flex; align-items:center; justify-content:center; gap:7px; font-weight:600; font-size:.86em;
         background: rgba(127,127,127,.12); }
  .btn:hover { background: rgba(127,127,127,.2); }
  .btn ha-icon { --mdc-icon-size:19px; }
  .btn.primary { background: var(--h-accent); color:var(--home-on-accent, #fff); }
  .btn.primary:hover { filter: brightness(1.08); background: var(--h-accent); }
  .btn:disabled { opacity:.65; cursor:default; }
  .btn.stop.confirm { background:#d94848; color:#fff; }
  .btn[hidden] { display:none; }
  .speed { flex:1 1 210px; display:flex; padding:3px; border-radius:13px; background: rgba(127,127,127,.1); }
  .speed button { flex:1; height:34px; padding:0 6px; border-radius:10px; font-size:.72em; font-weight:600; color: var(--h-muted); }
  .speed button.on { background: var(--ha-card-background, var(--card-background-color, #fff)); color: var(--h-text); box-shadow: 0 1px 4px rgba(0,0,0,.15); }
  .speed[hidden] { display:none; }

  .err { margin-top:12px; padding:10px 12px; border-radius:14px; font-size:.8em; display:flex; gap:8px; align-items:flex-start;
         background: color-mix(in srgb, #e05555 14%, transparent); border:1px solid color-mix(in srgb, #e05555 40%, transparent); }
  .err ha-icon { color:#e05555; --mdc-icon-size:19px; flex:none; }
  .err[hidden] { display:none; }

  .cam { margin-top:12px; border-radius:16px; overflow:hidden; background:#000; aspect-ratio:16/9; position:relative; }
  .cam img { display:block; width:100%; height:100%; object-fit:cover; }
  .cam[hidden] { display:none; }
  .cam .live { position:absolute; left:10px; top:10px; font-size:.66em; font-weight:700; letter-spacing:.06em; color:#fff;
               padding:3px 8px; border-radius:8px; background: rgba(0,0,0,.45); }

  @container (max-width: 330px) {
    .hero { gap:12px; }
    .pct { font-size:2.1em; }
    .speed button { padding:0 6px; }
  }
  :host { container-type: inline-size; }
` + PRINTER_PIGMENT;
var KIND_COLOR = { run: "#4caf7d", pause: "#f2b544", done: "var(--h-accent)", bad: "#e05555", off: "rgba(127,127,127,.7)", idle: "rgba(127,127,127,.7)" };
function visibleColor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return l < 0.16 || l > 0.88 ? `color-mix(in srgb, ${hex} 62%, var(--h-text))` : hex;
}
if (typeof HTMLElement !== "undefined" && !customElements.get("home-printer-card")) {
  class HomePrinterCard extends HomeCard {
    static getStubConfig(hass) {
      return { entity: statusEntity(hass, {}) || "sensor.a1mini_print_status", name: "A1 mini" };
    }
    getCardSize() {
      return 6;
    }
    // The printer's entities, looked up once (and again every minute, for new spools or a renamed printer).
    _resolve(force) {
      if (!force && this._parts && Date.now() - this._resolvedAt < 6e4) return this._parts;
      this._parts = findParts(this._hass, this._config);
      this._trayIds = spools(this._hass, this._config, this._parts).map((t) => t.id);
      this._resolvedAt = Date.now();
      return this._parts;
    }
    watched() {
      const parts = this._resolve();
      return [...Object.entries(parts).filter(([k, v]) => k !== "prefix" && k !== "device" && v).map(([, v]) => v), ...this._trayIds];
    }
    render() {
      this._resolve(true);
      this.shadowRoot.innerHTML = `<style>${STYLE15}</style>
        <div class="card">
          <div class="top">
            <span class="dot"><ha-icon icon="mdi:printer-3d-nozzle"></ha-icon></span>
            <div class="name"><b>${escapeHtml(this._config.name || "Drukarka 3D")}</b><span class="pill"><i></i><span class="st"></span></span></div>
            <button class="ib light" title="\u015Awiat\u0142o w drukarce" aria-label="\u015Awiat\u0142o w drukarce"><ha-icon icon="mdi:lightbulb-outline"></ha-icon></button>
            <button class="ib camb" title="Podgl\u0105d z kamery" aria-label="Podgl\u0105d z kamery" aria-pressed="false"><ha-icon icon="mdi:cctv"></ha-icon></button>
          </div>
          <div class="cam" hidden><img alt="Kamera drukarki"><span class="live">NA \u017BYWO</span></div>
          <div class="hero">
            <div class="view">${PRINTER_SVG}</div>
            <div class="facts"></div>
          </div>
          <div class="layers" hidden><div class="lt"><span class="ln"></span><span class="lp"></span></div><div class="ticks"></div></div>
          <div class="err" hidden><ha-icon icon="mdi:alert-circle"></ha-icon><span></span></div>
          <div class="temps">
            <div class="t noz" role="button" tabindex="0"><ha-icon icon="mdi:printer-3d-nozzle-heat-outline"></ha-icon><div class="tv"><small>Dysza</small><b></b><div class="tb"><i></i></div></div></div>
            <div class="t bed" role="button" tabindex="0"><ha-icon icon="mdi:radiator"></ha-icon><div class="tv"><small>St\xF3\u0142</small><b></b><div class="tb"><i></i></div></div></div>
          </div>
          <div class="spools"></div>
          <div class="ctl">
            <button class="btn primary pr"><ha-icon icon="mdi:pause"></ha-icon><span>Pauza</span></button>
            <button class="btn stop"><ha-icon icon="mdi:stop"></ha-icon><span>Stop</span></button>
            <div class="speed" role="group" aria-label="Pr\u0119dko\u015B\u0107 druku"></div>
          </div>
        </div>`;
      const $ = (q) => this.shadowRoot.querySelector(q);
      const press = (id, what) => {
        if (!id) return;
        const undo = track(this._hass, this, this._parts.status, what);
        Promise.resolve(this.call("button", "press", {}, { entity_id: id })).catch(undo);
      };
      $(".light").addEventListener("click", () => this._parts.light && this.call("light", this._info && this._info.light ? "turn_off" : "turn_on", {}, { entity_id: this._parts.light }));
      $(".camb").addEventListener("click", () => this._toggleCamera());
      $(".pr").addEventListener("click", () => this._info && this._info.kind === "pause" ? press(this._parts.resume, "resume") : press(this._parts.pause, "pause"));
      $(".stop").addEventListener("click", (e) => {
        const b = e.currentTarget;
        if (!b.classList.contains("confirm")) {
          b.classList.add("confirm");
          b.querySelector("span").textContent = "Na pewno?";
          clearTimeout(this._stopTimer);
          this._stopTimer = setTimeout(() => {
            b.classList.remove("confirm");
            b.querySelector("span").textContent = "Stop";
          }, 4e3);
          return;
        }
        clearTimeout(this._stopTimer);
        b.classList.remove("confirm");
        press(this._parts.stop, "stop");
      });
      $(".noz").addEventListener("click", () => moreInfo(this, this._parts.nozzle));
      $(".bed").addEventListener("click", () => moreInfo(this, this._parts.bed));
      $(".view").addEventListener("click", () => moreInfo(this, this._parts.status));
      this._key = null;
      this.update();
    }
    // No AMS: the spool on the printer, with what this print takes from it.
    _oneSpool(t, info) {
      const grams = (info.busy || info.kind === "done") && info.weight > 0 ? `${info.weight.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} g` : "";
      const metres = grams && info.length > 0 ? ` \xB7 ${info.length.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} m` : "";
      const title = t.empty ? "Nie ustawiono filamentu" : t.name || t.type;
      const sub = t.empty ? "Wybierz go w Bambu Studio lub Handy" : ["Szpula na drukarce", t.name && !t.name.includes(t.type) ? t.type : ""].filter(Boolean).join(" \xB7 ");
      return `<div class="sp one ${t.empty ? "empty" : ""}" data-i="0" style="--c:${escapeHtml(t.color || "#888")}" role="button" tabindex="0">
          <span class="reel"></span><span class="fn"><b>${escapeHtml(title)}</b><small>${escapeHtml(sub)}</small></span>
          ${grams ? `<span class="use"><b>${grams}${metres}</b><small>na ten wydruk</small></span>` : ""}</div>`;
    }
    _toggleCamera() {
      const cam = this.shadowRoot.querySelector(".cam");
      const btn = this.shadowRoot.querySelector(".camb");
      const img = cam.querySelector("img");
      const open = cam.hidden;
      cam.hidden = !open;
      btn.setAttribute("aria-pressed", String(open));
      btn.classList.toggle("on", false);
      clearInterval(this._camTimer);
      this._camTimer = null;
      if (!open) {
        img.removeAttribute("src");
        return;
      }
      const st = this._hass.states[this._parts.camera];
      const snap2 = () => {
        const u = snapshotUrl(this._hass.states[this._parts.camera]);
        if (u) img.src = u;
      };
      const live2 = this._parts.camera.startsWith("camera.") ? streamUrl(st) : null;
      let tried = false;
      img.onload = () => {
        if (!tried && live2 && !this._camTimer) {
          tried = true;
          img.src = live2;
        }
      };
      img.onerror = () => {
        snap2();
        if (!this._camTimer) this._camTimer = setInterval(snap2, 2e3);
      };
      snap2();
      if (!live2) this._camTimer = setInterval(snap2, 2e3);
    }
    // Back on this view with the camera open: show its picture again.
    connectedCallback() {
      const cam = this.shadowRoot.querySelector(".cam");
      if (!cam || cam.hidden) return;
      cam.hidden = true;
      this._toggleCamera();
    }
    disconnectedCallback() {
      clearInterval(this._camTimer);
      this._camTimer = null;
      const img = this.shadowRoot.querySelector(".cam img");
      if (img) img.removeAttribute("src");
    }
    update() {
      const hass = this._hass;
      const root = this.shadowRoot;
      if (!root.querySelector(".card")) return;
      const p = this._resolve();
      const info = printerInfo(hass, p);
      const trays = spools(hass, this._config, p);
      const sent = sending(p.status);
      const key = JSON.stringify([info, trays, sent, Math.floor(Date.now() / 6e4)]);
      if (key === this._key) return;
      this._key = key;
      this._info = info;
      const $ = (q) => root.querySelector(q);
      this.dataset.kind = info.kind;
      const card = $(".card");
      const active = trays.find((t) => t.active && t.color);
      card.style.setProperty("--fil", active ? visibleColor(active.color) : "");
      card.style.setProperty("--reel", active ? active.color : "");
      card.style.setProperty("--st", KIND_COLOR[info.kind]);
      $(".pill").style.setProperty("--st", KIND_COLOR[info.kind]);
      $(".st").textContent = info.label;
      const light = $(".light");
      light.hidden = info.light === null;
      light.classList.toggle("on", !!info.light);
      light.querySelector("ha-icon").setAttribute("icon", info.light ? "mdi:lightbulb-on" : "mdi:lightbulb-outline");
      $(".camb").hidden = !p.camera;
      const pct = info.busy || info.kind === "done" ? Math.max(0, Math.min(100, info.progress ?? (info.kind === "done" ? 100 : 0))) : 0;
      const g = miniGeometry(pct, info.kind);
      const edge = $(".mini .cut");
      edge.setAttribute("height", g.h);
      edge.setAttribute("y", g.y);
      $(".mini .gantry").setAttribute("transform", `translate(0 ${g.gantry})`);
      $(".mini").classList.toggle("hot", info.bedTarget > 0);
      const reel = trays.find((t) => t.external && !t.empty);
      $(".mini .spool").classList.toggle("none", !reel || trays.length > 1 && !reel.active);
      $(".mini .scr").textContent = info.kind === "pause" ? "II" : info.busy ? `${Math.round(pct)}%` : info.kind === "done" ? "\u2713" : info.kind === "bad" ? "!" : "";
      const pic = info.cover && (info.busy || info.kind === "done") ? `<img class="thumb" src="${escapeHtml(info.cover)}" alt="">` : "";
      const facts = $(".facts");
      if (info.busy) {
        const left = info.remaining !== null && info.remaining > 0 ? `Zosta\u0142o <b>${duration(info.remaining)}</b>` : "";
        const end = info.end ? ` \xB7 koniec <b>${clock(info.end)}</b>` : "";
        facts.innerHTML = `<div class="pct">${Math.round(pct)}<small>%</small></div>
          <div class="task" title="${escapeHtml(info.task)}">${pic}${escapeHtml(info.task || "Wydruk")}</div>
          <div class="meta">${left}${end}</div>
          <span class="stage">${escapeHtml(info.kind === "pause" ? "Wstrzymane" : info.stage)}</span>`;
      } else if (info.kind === "done") {
        facts.innerHTML = `<div class="idle-title">Wydruk gotowy</div>
          <div class="task">${pic}${escapeHtml(info.task)}</div><div class="meta">Zdejmij model ze sto\u0142u</div>`;
      } else if (info.kind === "bad") {
        facts.innerHTML = `<div class="idle-title">Druk przerwany</div><div class="task">${escapeHtml(info.task)}</div>`;
      } else {
        const last = info.task ? `<div class="meta">Ostatnio: <b>${escapeHtml(info.task)}</b></div>` : "";
        facts.innerHTML = `<div class="idle-title">${info.kind === "off" ? escapeHtml(info.label) : "Gotowa do druku"}</div>${last}`;
      }
      const lay = $(".layers");
      const hasLayers = info.busy && info.layers > 0 && info.layer !== null;
      lay.hidden = !hasLayers;
      if (hasLayers) {
        const n3 = Math.min(40, info.layers);
        const done = Math.floor(info.layer / info.layers * n3);
        $(".ticks").innerHTML = Array.from({ length: n3 }, (_, i) => `<i class="${i < done ? "on" : i === done && info.kind === "run" ? "now" : ""}"></i>`).join("");
        $(".ln").textContent = `Warstwa ${info.layer} z ${info.layers}`;
        $(".lp").textContent = info.speed ? `Pr\u0119dko\u015B\u0107: ${SPEEDS[info.speed] || words(info.speed)}` : "";
      }
      const err = $(".err");
      err.hidden = !info.error;
      err.querySelector("span").textContent = info.errorText || "Drukarka zg\u0142asza b\u0142\u0105d: sprawd\u017A j\u0105 w aplikacji Bambu Handy.";
      const temp = (sel, cur, target) => {
        const el = $(sel);
        const hot = target !== null && target > 0;
        el.classList.toggle("hot", hot);
        el.querySelector("b").innerHTML = cur === null ? "\u2013" : `${Math.round(cur)}\xB0${hot ? `<span> / ${Math.round(target)}\xB0</span>` : ""}`;
        const fill = hot && cur !== null ? Math.min(100, cur / target * 100) : cur !== null ? Math.min(100, cur / 120 * 100) : 0;
        el.querySelector(".tb i").style.width = `${fill}%`;
        el.hidden = cur === null && target === null;
      };
      temp(".noz", info.nozzle, info.nozzleTarget);
      temp(".bed", info.bed, info.bedTarget);
      const sp = $(".spools");
      sp.hidden = !trays.length;
      const one = trays.length === 1 && trays[0].external;
      paint(sp, one ? this._oneSpool(trays[0], info) : trays.map((t, i) => `<div class="sp ${t.active ? "active" : ""} ${t.empty ? "empty" : ""}" data-i="${i}" style="--c:${escapeHtml(t.color || "#888")}"
          role="button" tabindex="0" title="${escapeHtml([t.name, t.type].filter(Boolean).join(" \xB7 ") || "Pusto")}">
          <span class="reel"></span><b>${escapeHtml(t.empty ? "Pusto" : t.type || "\u2014")}</b><small>${t.external ? "zewn." : t.remain !== null ? `${t.remain}%` : `#${i + 1}`}</small></div>`).join(""));
      sp.querySelectorAll(".sp").forEach((el) => on(el, "click", () => moreInfo(this, trays[Number(el.dataset.i)].id)));
      const ctl = $(".ctl");
      ctl.hidden = !info.busy && !info.speeds.length;
      const pr = $(".pr");
      pr.hidden = !info.busy || !(info.kind === "pause" ? p.resume : p.pause);
      pr.querySelector("ha-icon").setAttribute("icon", info.kind === "pause" ? "mdi:play" : "mdi:pause");
      pr.querySelector("span").textContent = sent === "pause" ? "Wstrzymuj\u0119\u2026" : sent === "resume" ? "Wznawiam\u2026" : info.kind === "pause" ? "Wzn\xF3w" : "Pauza";
      pr.disabled = !!sent;
      const stop = $(".stop");
      stop.disabled = sent === "stop";
      if (!stop.classList.contains("confirm")) stop.querySelector("span").textContent = sent === "stop" ? "Zatrzymuj\u0119\u2026" : "Stop";
      $(".stop").hidden = !info.busy || !p.stop;
      const speed = $(".speed");
      speed.hidden = !info.busy || !info.speeds.length;
      paint(speed, info.speeds.map((o) => `<button class="${o === info.speed ? "on" : ""}" data-o="${escapeHtml(o)}">${escapeHtml(SPEEDS[o] || words(o))}</button>`).join(""));
      speed.querySelectorAll("button").forEach((b) => on(b, "click", () => this.call("select", "select_option", { option: b.dataset.o }, { entity_id: p.speed })));
    }
  }
  customElements.define("home-printer-card", HomePrinterCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-printer-card", name: "Home \u2013 drukarka 3D", description: "Bambu Lab (A1 mini i inne): post\u0119p z podgl\u0105dem modelu, temperatury, filamenty, pauza, pr\u0119dko\u015B\u0107, \u015Bwiat\u0142o i kamera" });
}

// www/floorplan/home/proxmox-card.js
init_paint();
var PLATFORMS = ["proxmoxve", "proxmoxve_custom"];
var KEYS = {
  cpu: ["cpu", "cpu_used"],
  mem: ["memory_percentage", "memory_used_perc"],
  memUsed: ["memory", "memory_used"],
  memTotal: ["max_memory", "memory_total"],
  disk: ["disk_used_perc", "storage_used_percentage"],
  diskUsed: ["disk", "disk_used", "storage_used"],
  diskTotal: ["max_disk", "disk_total", "storage_total"],
  status: ["status", "status_raw"],
  uptime: ["uptime"],
  temp: ["temperature"],
  updates: ["updates_total"]
};
var num5 = (st) => {
  const v = st && st.state !== "" ? Number(st.state) : NaN;
  return Number.isFinite(v) ? v : null;
};
var UNIT = { B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 2 ** 10, MiB: 2 ** 20, GiB: 2 ** 30, TiB: 2 ** 40 };
var bytes = (st) => {
  const v = num5(st);
  return v === null ? null : v * (UNIT[st.attributes.unit_of_measurement] || 1);
};
function kindOf(device, keys) {
  const m = String(device && device.model || "").toLowerCase();
  if (/storage/.test(m) || keys.some((k) => k.startsWith("storage_"))) return "storage";
  if (/container|lxc/.test(m) || keys.some((k) => k.startsWith("container_"))) return "container";
  if (/\bvm\b|virtual|qemu/.test(m) || keys.some((k) => k.startsWith("vm_"))) return "vm";
  if (/node/.test(m) || keys.some((k) => k.startsWith("node_") || k === "qemu_on")) return "node";
  return null;
}
function sizeText(b) {
  if (b === null || b === void 0) return "";
  const [d, u] = b >= 2 ** 40 ? [2 ** 40, "TB"] : b >= 2 ** 30 ? [2 ** 30, "GB"] : [2 ** 20, "MB"];
  const v = b / d;
  return `${v.toLocaleString("pl-PL", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${u}`;
}
function sinceText(iso, now = Date.now()) {
  const min = Math.floor((now - Date.parse(iso)) / 6e4);
  if (!Number.isFinite(min) || min < 0) return "";
  if (min >= 2880) return `${Math.floor(min / 1440)} dni`;
  if (min >= 60) return `${Math.floor(min / 60)} h`;
  return `${min} min`;
}
function findServers(hass, config = {}) {
  const reg = hass && hass.entities || {};
  const devices = hass && hass.devices || {};
  const hidden2 = config.hide || [];
  const by = /* @__PURE__ */ new Map();
  for (const [id, e] of Object.entries(reg)) {
    if (!PLATFORMS.includes(e.platform) || !e.device_id || !hass.states[id]) continue;
    if (!by.has(e.device_id)) by.set(e.device_id, []);
    by.get(e.device_id).push([id, String(e.translation_key || "")]);
  }
  const out = [];
  for (const [dev, list] of by) {
    const kind = kindOf(devices[dev], list.map(([, k]) => k));
    if (!kind) continue;
    const d = devices[dev] || {};
    const name = (d.name_by_user || d.name || dev).replace(/^Storage \((.*)\)$/, "$1").replace(/^(?:QEMU|LXC) (.+) \(\d+\)$/, "$1").replace(/^(Node|QEMU|LXC|Storage) /, "");
    if (hidden2.includes(name)) continue;
    const parts = {};
    const sensors = list.filter(([id]) => id.startsWith("sensor."));
    for (const [part, keys] of Object.entries(KEYS)) {
      const hit = keys.map((k) => sensors.find(([, tk]) => tk.replace(/^(node|vm|container)_/, "") === k)).find(Boolean);
      if (hit) parts[part] = hit[0];
    }
    if (!parts.uptime) parts.uptime = (sensors.find(([id]) => ["uptime", "timestamp"].includes(hass.states[id].attributes.device_class) && !reg[id].translation_key) || [])[0];
    if (!parts.status) parts.status = (list.find(([id, k]) => id.startsWith("binary_sensor.") && k === "status") || [])[0];
    out.push({ id: dev, kind, name, parts });
  }
  const order = { node: 0, vm: 1, container: 2, storage: 3 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name, "pl", { numeric: true }));
}
function serverInfo(hass, item) {
  const s = (p) => item.parts[p] && hass.states[item.parts[p]];
  const pct = (direct, used, total) => {
    const v = num5(s(direct));
    if (v !== null) return v;
    const u = bytes(s(used));
    const t = bytes(s(total));
    return u !== null && t ? u / t * 100 : null;
  };
  const st = s("status");
  return {
    on: st ? ["on", "online", "running"].includes(st.state) : null,
    cpu: num5(s("cpu")),
    mem: pct("mem", "memUsed", "memTotal"),
    memUsed: bytes(s("memUsed")),
    memTotal: bytes(s("memTotal")),
    disk: pct("disk", "diskUsed", "diskTotal"),
    diskUsed: bytes(s("diskUsed")),
    diskTotal: bytes(s("diskTotal")),
    uptime: s("uptime") ? sinceText(s("uptime").state) : "",
    temp: num5(s("temp")),
    updates: num5(s("updates"))
  };
}
var level = (v) => v === null ? "" : v >= 90 ? "bad" : v >= 75 ? "warn" : "";
var pctText = (v) => v === null ? "\u2013" : `${Math.round(v)}%`;
var STYLE16 = BASE + `
  :host { container-type:inline-size; }
  .card { padding:16px 16px 14px; }
  .node + .node { margin-top:18px; padding-top:16px; border-top:1px solid var(--divider-color, rgba(127,127,127,.2)); }
  .top { display:flex; align-items:center; gap:10px; }
  .top .dot { width:38px; height:38px; }
  .name { flex:1; min-width:0; }
  .name b { display:block; font-size:1.02em; font-weight:600; letter-spacing:-.01em; }
  .name span { font-size:.76em; color: var(--h-muted); }
  .run { text-align:right; font-size:.76em; color: var(--h-muted); }
  .run b { display:block; font-size:1.35em; font-weight:500; color: var(--h-text); font-variant-numeric:tabular-nums; }
  .led { display:inline-block; width:8px; height:8px; border-radius:50%; background: rgba(127,127,127,.55); flex:none; }
  .led.on { background:#4caf7d; } .led.off { background:#e05555; }
  .name .led { width:7px; height:7px; margin-right:6px; vertical-align:1px; }

  .meters { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:8px; margin-top:14px; }
  .m { position:relative; overflow:hidden; border-radius:16px; padding:10px 12px 40px; background: rgba(127,127,127,.08); cursor:pointer; text-align:left; }
  .m small { display:block; font-size:.7em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .m b { display:block; font-size:1.45em; font-weight:400; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
  .m.warn b { color:var(--h-warn-text); } .m.bad b { color:var(--h-bad-text); }
  .m svg { position:absolute; left:0; right:0; bottom:0; width:100%; height:34px; display:block; }
  .m .l { fill:none; stroke: var(--h-accent); stroke-width:2; vector-effect:non-scaling-stroke; }
  .m .f { fill: var(--h-accent); opacity:.14; }
  .m .bar { position:absolute; left:12px; right:12px; bottom:14px; }
  .bar { height:5px; border-radius:3px; background: rgba(127,127,127,.2); overflow:hidden; }
  .bar i { display:block; height:100%; border-radius:3px; background: var(--h-accent); }
  .bar.warn i { background:#d98a2b; } .bar.bad i { background:#e05555; }

  h3 { margin:16px 2px 6px; font-size:.76em; font-weight:600; color: var(--h-muted); }
  .rows { display:grid; grid-template-columns:repeat(auto-fit, minmax(250px, 1fr)); column-gap:32px; }
  .r { display:grid; grid-template-columns:auto minmax(0,1fr) 4.2em 4.2em; align-items:center; gap:10px; padding:8px 2px; font-size:.86em; cursor:pointer; width:100%; text-align:left; }
  .r.st { grid-template-columns:minmax(0,1fr) auto; row-gap:6px; }
  .r.st .bar { grid-column:1 / -1; }
  .r .n { font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .r .v { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .r .v small { color: var(--h-muted); font-size:.82em; margin-right:4px; }
  .r .v.warn { color:var(--h-warn-text); } .r .v.bad { color:var(--h-bad-text); }
  .r.down .n { color: var(--h-muted); font-weight:500; }
  .r .none { grid-column:3 / -1; text-align:right; color: var(--h-muted); font-size:.9em; }
  .empty { display:flex; gap:12px; align-items:center; font-size:.88em; line-height:1.45; color: var(--h-muted); }
  .empty b { display:block; color: var(--h-text); }
  @container (max-width: 340px) { .m b { font-size:1.2em; } }
` + PROXMOX_PIGMENT;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-proxmox-card")) {
  class HomeProxmoxCard extends HomeCard {
    static getStubConfig() {
      return {};
    }
    getCardSize() {
      return 7;
    }
    // Looked up once, and again when the registry or the set of entities changes.
    _find() {
      const h = this._hass;
      const n3 = Object.keys(h.states).length;
      if (this._items && this._reg === h.entities && this._devs === h.devices && this._n === n3) return this._items;
      this._reg = h.entities;
      this._devs = h.devices;
      this._n = n3;
      this._items = findServers(h, this._config);
      return this._items;
    }
    changed(old, hass) {
      const before = this._items;
      const items = this._find();
      return before !== items || items.some((it) => Object.values(it.parts).some((id) => id && old.states[id] !== hass.states[id]));
    }
    connectedCallback() {
      clearInterval(this._timer);
      this._timer = setInterval(() => this._loadHistory(), 5 * 6e4);
      if (this._hass && this._config) this._loadHistory();
    }
    disconnectedCallback() {
      clearInterval(this._timer);
    }
    render() {
      this._items = null;
      this._find();
      this.shadowRoot.innerHTML = `<style>${STYLE16}</style><div class="card"></div>`;
      this.shadowRoot.querySelector(".card").addEventListener("click", (e) => {
        const el = e.composedPath().find((x) => x.dataset && x.dataset.e);
        if (el) moreInfo(this, el.dataset.e);
      });
      this.update();
      this._loadHistory();
    }
    async _loadHistory() {
      if (!this._hass || !this._hass.callWS) return;
      const ids2 = this._find().filter((i) => i.kind === "node").flatMap((i) => [i.parts.cpu, i.parts.mem || i.parts.memUsed]).filter(Boolean);
      if (!ids2.length) return;
      const end = Date.now();
      const start = end - (this._config.hours_to_show || 24) * 3600 * 1e3;
      try {
        const res = await this._hass.callWS({
          type: "history/history_during_period",
          start_time: new Date(start).toISOString(),
          end_time: new Date(end).toISOString(),
          entity_ids: ids2,
          minimal_response: true,
          no_attributes: true,
          significant_changes_only: false
        });
        this._history = { start, end, by: Object.fromEntries(ids2.map((id) => [id, historyPoints(res && res[id])])) };
        this.update();
      } catch (err) {
        this._history = null;
      }
    }
    _spark(id) {
      const h = this._history;
      const pts = h && h.by[id];
      if (!pts || pts.length < 2) return "";
      const d = sparkPath(pts, 200, 34, h.start, h.end, 4, 32);
      return `<svg viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true"><path class="f" d="${d} L200,34 L0,34 Z"/><path class="l" d="${d}"/></svg>`;
    }
    _node(node, guests) {
      const i = serverInfo(this._hass, node);
      const running = guests.filter((g) => serverInfo(this._hass, g).on).length;
      const sub = [
        i.on === false ? "nie odpowiada" : i.uptime ? `dzia\u0142a od ${i.uptime}` : i.on ? "dzia\u0142a" : "",
        i.temp !== null ? `${Math.round(i.temp)}\xB0C` : "",
        i.updates ? `${i.updates} ${plural(i.updates, "aktualizacja", "aktualizacje", "aktualizacji")}` : ""
      ].filter(Boolean).join(" \xB7 ");
      const of = (u, t) => t ? ` ${sizeText(t)}` : "";
      const bar = (v) => `<div class="bar ${level(v)}"><i style="width:${Math.min(100, v || 0)}%"></i></div>`;
      const p = node.parts;
      const meter = (label, v, id, graph) => v === null ? "" : `<button class="m ${level(v)}" data-e="${escapeHtml(id || "")}"><small>${label}</small><b>${pctText(v)}</b>${graph || bar(v)}</button>`;
      return `<section class="node"><div class="top"><span class="dot"><ha-icon icon="mdi:server"></ha-icon></span>
          <div class="name"><b>${escapeHtml(node.name)}</b><span><i class="led ${i.on === null ? "" : i.on ? "on" : "off"}"></i>${escapeHtml(sub)}</span></div>
          ${guests.length ? `<div class="run"><b>${running} / ${guests.length}</b>dzia\u0142a</div>` : ""}</div>
        <div class="meters">${meter("Procesor", i.cpu, p.cpu, this._spark(p.cpu))}
          ${meter(`Pami\u0119\u0107${of(i.memUsed, i.memTotal)}`, i.mem, p.mem || p.memUsed, this._spark(p.mem || p.memUsed))}
          ${meter(`Dysk${of(i.diskUsed, i.diskTotal)}`, i.disk, p.disk || p.diskUsed)}</div></section>`;
    }
    _guest(g) {
      const i = serverInfo(this._hass, g);
      const id = g.parts.status || g.parts.cpu || Object.values(g.parts).find(Boolean) || "";
      const v = (label, x) => `<span class="v ${level(x)}"><small>${label}</small>${pctText(x)}</span>`;
      return `<button class="r ${i.on === false ? "down" : ""}" data-e="${escapeHtml(id)}"><i class="led ${i.on ? "on" : ""}"></i><span class="n">${escapeHtml(g.name)}</span>
        ${i.on === false ? `<span class="none">${g.kind === "vm" ? "wy\u0142\u0105czona" : "wy\u0142\u0105czony"}</span>` : v("CPU", i.cpu) + v("RAM", i.mem)}</button>`;
    }
    _storage(s) {
      const i = serverInfo(this._hass, s);
      const text = i.diskTotal ? `${sizeText(i.diskUsed)} z ${sizeText(i.diskTotal)}` : pctText(i.disk);
      return `<button class="r st" data-e="${escapeHtml(s.parts.disk || s.parts.diskUsed || "")}"><span class="n">${escapeHtml(s.name)}</span><span class="v ${level(i.disk)}">${text}</span>
        <div class="bar ${level(i.disk)}"><i style="width:${Math.min(100, i.disk || 0)}%"></i></div></button>`;
    }
    update() {
      const card = this.shadowRoot.querySelector(".card");
      if (!card) return;
      const items = this._find();
      const of = (k) => items.filter((i) => i.kind === k);
      const nodes = of("node");
      const vms = of("vm");
      const cts = of("container");
      const stores = this._config.storage === false ? [] : of("storage").filter((s) => serverInfo(this._hass, s).disk !== null);
      let html;
      if (!items.length) {
        html = `<div class="empty"><span class="dot"><ha-icon icon="mdi:server-off"></ha-icon></span><div><b>Nie widz\u0119 Proxmoksa w Home Assistant</b>
          Dodaj integracj\u0119 Proxmox VE w Ustawieniach \u2192 Urz\u0105dzenia oraz us\u0142ugi, a karta wype\u0142ni si\u0119 sama.</div></div>`;
      } else {
        const devices = this._hass.devices || {};
        const own = (n3) => [...vms, ...cts].filter((g) => nodes.length === 1 || devices[g.id] && devices[g.id].via_device_id === n3.id);
        const list = (title, arr, fn) => arr.length ? `<h3>${title}</h3><div class="rows">${arr.map(fn).join("")}</div>` : "";
        html = nodes.map((n3) => this._node(n3, own(n3))).join("") + list("Maszyny wirtualne", vms, (g) => this._guest(g)) + list("Kontenery", cts, (g) => this._guest(g)) + list("Magazyny", stores, (s) => this._storage(s));
      }
      if (html !== this._html || !card.firstChild) {
        this._html = html;
        paint(card, html);
      }
    }
  }
  customElements.define("home-proxmox-card", HomeProxmoxCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-proxmox-card", name: "Home \u2013 Proxmox", description: "Serwer Proxmox VE: procesor, pami\u0119\u0107 i dysk z wykresem doby, maszyny, kontenery i magazyny" });
}

// www/floorplan/home/commute.js
var HOUR = 36e5;
var WET = { pouring: 3, "lightning-rainy": 3, hail: 3, rainy: 0.5, snowy: 0.5, "snowy-rainy": 0.5 };
var SNOW = ["snowy", "snowy-rainy"];
var STORM = ["lightning", "lightning-rainy", "hail"];
var DRY_BELOW = 0.1;
var DAY = ["w niedziel\u0119", "w poniedzia\u0142ek", "we wtorek", "w \u015Brod\u0119", "w czwartek", "w pi\u0105tek", "w sobot\u0119"];
var DEFAULTS = { leave: "8:00", return: "15:30", minutes: 30, max_rain: 1, max_snow: 0.5, days: [1, 2, 3, 4, 5], gusts: 45 };
var cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
var mm = (n3) => (Math.round(n3 * 10) / 10).toLocaleString("pl-PL");
var hourOf = (t) => Math.floor(t / HOUR) * HOUR;
function minutesOf(v) {
  if (typeof v === "number") return v >= 0 && v < 1440 ? v : null;
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v));
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}
function nextRides(config, now = /* @__PURE__ */ new Date()) {
  const c = { ...DEFAULTS, ...config };
  for (let i = 0; i < 8; i += 1) {
    const at = (min) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, min);
    const day = at(0);
    if (!c.days.map(Number).includes(day.getDay())) continue;
    const rides = [["out", minutesOf(c.leave)], ["back", minutesOf(c.return)]].map(([kind, min]) => ({ kind, start: at(min), end: at(min + Number(c.minutes)) }));
    if (now >= rides[1].end) continue;
    return { inDays: i, day, rides, ahead: rides.filter((r) => now < r.end) };
  }
  return null;
}
function mergeHours(kept, forecast, now = Date.now()) {
  const out = {};
  for (const [t, h] of Object.entries(kept || {})) if (Number(t) > now - 24 * HOUR && h) out[t] = h;
  for (const f of forecast || []) {
    const t = Date.parse(f.datetime);
    if (!Number.isFinite(t)) continue;
    const c = f.condition || "";
    out[hourOf(t)] = {
      c,
      t: f.temperature,
      p: typeof f.precipitation === "number" ? f.precipitation : WET[c] || 0,
      w: f.wind_speed,
      g: f.wind_gust_speed
    };
  }
  return out;
}
function rideWeather(ride, hours, config, current, now = Date.now()) {
  const c = { ...DEFAULTS, ...config };
  const rows2 = [];
  let approx = false;
  for (let t = hourOf(+ride.start); t < +ride.end; t += HOUR) {
    let h = hours[t];
    if (!h && t === hourOf(now) && hours[t + HOUR]) {
      const next = hours[t + HOUR];
      const cond = current && current.state || next.c;
      h = { ...next, c: cond, p: Math.max(next.p, WET[cond] || 0) };
      approx = true;
    }
    if (!h) return null;
    rows2.push(h);
  }
  const worst = rows2.reduce((a, b) => b.p > a.p ? b : a);
  const max = (k) => {
    const v = rows2.map((r) => r[k]).filter((x) => typeof x === "number");
    return v.length ? Math.max(...v) : null;
  };
  const temps = rows2.map((r) => r.t).filter((x) => typeof x === "number");
  const temp = temps.length ? Math.min(...temps) : null;
  const rain = worst.p;
  const snow = rain >= DRY_BELOW && SNOW.includes(worst.c);
  const storm = rows2.some((r) => STORM.includes(r.c));
  const level2 = storm || rain > Number(snow ? c.max_snow : c.max_rain) ? "bad" : rain >= DRY_BELOW ? "wet" : "dry";
  return { ...ride, condition: worst.c, rain, snow, storm, temp, wind: max("w"), gust: max("g"), level: level2, approx };
}
var say = (r) => {
  const fall = r.level === "dry" ? "sucho" : r.rain >= DRY_BELOW ? `${mm(r.rain)} mm ${r.snow ? "\u015Bniegu" : "deszczu"}` : "";
  return r.storm ? ["burza", fall].filter((x) => x && x !== "sucho").join(", ") : fall;
};
function verdict(config, hours, current, now = /* @__PURE__ */ new Date(), windToKmh = 1) {
  const c = { ...DEFAULTS, ...config };
  const plan = nextRides(c, now);
  if (!plan) return null;
  const when = plan.inDays === 0 ? "dzi\u015B" : plan.inDays === 1 ? "jutro" : DAY[plan.day.getDay()];
  const rides = plan.ahead.map((r) => rideWeather(r, hours, c, current, +now) || { ...r, level: "unknown" });
  const base = { plan, rides, when };
  if (rides.some((r) => r.level === "unknown")) {
    return { ...base, level: "unknown", title: `Rower ${when}`, detail: "Prognoza jeszcze tam nie si\u0119ga" };
  }
  const out = rides.find((r) => r.kind === "out");
  const back = rides.find((r) => r.kind === "back");
  const bad = rides.some((r) => r.level === "bad");
  let detail;
  if (!out) detail = `O ${back.start.getHours()}:${String(back.start.getMinutes()).padStart(2, "0")}${back.level === "dry" ? " bez deszczu" : `: ${say(back)}`}`;
  else if (out.level === "dry" && back.level === "dry") {
    let allDry = true;
    for (let t = hourOf(+out.start); t < +back.end; t += HOUR) {
      const h = hours[t];
      if (h ? h.p >= DRY_BELOW : !(out.approx && t === hourOf(+now))) allDry = false;
    }
    detail = allDry ? `${cap(when)} nie b\u0119dzie pada\u0107` : "Popada mi\u0119dzy przejazdami, ale w drodze sucho";
  } else if (out.level !== "dry" && back.level === "dry") detail = `Rano ${say(out)}, p\xF3\u017Aniej sucho`;
  else detail = `Rano ${say(out)}, na powrocie ${say(back)}`;
  const notes = [];
  const cold = Math.min(...rides.map((r) => r.temp == null ? 99 : r.temp));
  const gust = Math.max(...rides.map((r) => r.gust == null ? r.wind || 0 : r.gust)) * windToKmh;
  if (cold <= 0) notes.push(`mo\u017Ce by\u0107 \u015Blisko (${Math.round(cold)}\xB0)`);
  if (gust >= Number(c.gusts)) notes.push(`wiatr do ${Math.round(gust)} km/h`);
  let level2 = "go";
  let title = out ? `Jed\u017A ${plan.inDays ? `${when} ` : ""}rowerem` : "Wracasz na sucho";
  if (bad) {
    level2 = "no";
    title = out ? `${cap(when)} lepiej nie rowerem` : "Zmokniesz w drodze do domu";
    if (!out && back.storm) title = "Burza w drodze do domu";
  } else if (back.level === "wet") {
    level2 = "care";
    title = out ? `Jed\u017A ${plan.inDays ? `${when} ` : ""}rowerem, we\u017A kurtk\u0119` : "Na powr\xF3t za\u0142\xF3\u017C kurtk\u0119";
  } else if (notes.length) level2 = "care";
  return { ...base, level: level2, title, detail: [detail, ...notes].join(" \xB7 ") };
}

// www/floorplan/home/mercator.js
var ZOOM = 7;
var TILE2 = 256;
function project(lat, lon, z = ZOOM) {
  const size = 2 ** z * TILE2;
  const rad = Math.max(-85, Math.min(85, lat)) * Math.PI / 180;
  return [(lon + 180) / 360 * size, (1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 * size];
}
function unproject(x, y, z = ZOOM) {
  const size = 2 ** z * TILE2;
  return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI, x / size * 360 - 180];
}

// www/floorplan/home/rain-forecast.js
var API = "https://api.open-meteo.com/v1/forecast";
var HOUR2 = 36e5;
var KEEP = HOUR2;
var STALE = 6 * HOUR2;
var POINTS = 130;
var STORE = "home-commute:rain";
var pending = /* @__PURE__ */ new Map();
function gridAround(lat, lon, w, h, points = POINTS) {
  const step = Math.max(12, Math.ceil(Math.sqrt(w * h / points)));
  const cols = Math.ceil(w / step) + 1;
  const rows2 = Math.ceil(h / step) + 1;
  const [cx, cy] = project(lat, lon);
  const x0 = -((cols - 1) * step - w) / 2;
  const y0 = -((rows2 - 1) * step - h) / 2;
  const at = [];
  for (let r = 0; r < rows2; r += 1) for (let c = 0; c < cols; c += 1) at.push(unproject(cx - w / 2 + x0 + c * step, cy - h / 2 + y0 + r * step));
  return { step, cols, rows: rows2, x0, y0, at };
}
function hoursFrom(json, count) {
  const list = Array.isArray(json) ? json : [json];
  if (list.length !== count || !list[0] || !list[0].hourly || !Array.isArray(list[0].hourly.time)) return [];
  return list[0].hourly.time.map((t, i) => ({ time: t * 1e3 - HOUR2, values: list.map((p) => Number(p.hourly.precipitation[i]) || 0) }));
}
async function fetchRain(key, grid) {
  let kept = null;
  try {
    kept = JSON.parse(localStorage.getItem(STORE));
  } catch (err) {
  }
  if (!kept || kept.key !== key || !Array.isArray(kept.hours)) kept = null;
  if (kept && Date.now() - kept.at < KEEP) return kept.hours;
  try {
    const q = (i) => grid.at.map((p) => p[i].toFixed(2)).join(",");
    const res = await fetch(`${API}?latitude=${q(0)}&longitude=${q(1)}&hourly=precipitation&forecast_hours=49&timeformat=unixtime`);
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const hours = hoursFrom(await res.json(), grid.at.length);
    if (!hours.length) throw new Error("Open-Meteo: empty answer");
    try {
      localStorage.setItem(STORE, JSON.stringify({ key, at: Date.now(), hours }));
    } catch (err) {
    }
    return hours;
  } catch (err) {
    if (kept && Date.now() - kept.at < STALE) return kept.hours;
    throw err;
  }
}
async function loadRain(lat, lon, w, h) {
  const grid = gridAround(lat, lon, w, h);
  const key = [lat, lon, w, h, grid.at.length].join();
  if (!pending.has(key)) pending.set(key, fetchRain(key, grid).finally(() => pending.delete(key)));
  return { grid, hours: await pending.get(key) };
}
function valueAt2(grid, values, x, y) {
  const gx = Math.max(0, Math.min(grid.cols - 1.001, (x - grid.x0) / grid.step));
  const gy = Math.max(0, Math.min(grid.rows - 1.001, (y - grid.y0) / grid.step));
  const c = Math.floor(gx);
  const r = Math.floor(gy);
  const fx = gx - c;
  const fy = gy - r;
  const v = (i, j) => values[j * grid.cols + i];
  return (v(c, r) * (1 - fx) + v(c + 1, r) * fx) * (1 - fy) + (v(c, r + 1) * (1 - fx) + v(c + 1, r + 1) * fx) * fy;
}
var SCALE = [[0.05, 136, 221, 238, 0], [0.2, 120, 208, 232, 150], [1, 0, 153, 204, 205], [3, 0, 90, 150, 230], [7, 255, 224, 0, 235], [15, 255, 68, 0, 240]];
function rainColor(mm2) {
  if (!(mm2 > SCALE[0][0])) return [0, 0, 0, 0];
  for (let i = 1; i < SCALE.length; i += 1) {
    if (mm2 <= SCALE[i][0]) {
      const [a, b] = [SCALE[i - 1], SCALE[i]];
      const k = (mm2 - a[0]) / (b[0] - a[0]);
      return [1, 2, 3, 4].map((n3) => Math.round(a[n3] + (b[n3] - a[n3]) * k));
    }
  }
  return SCALE[SCALE.length - 1].slice(1);
}
function paintRain(canvas, grid, values, w, h) {
  const px = 3;
  canvas.width = Math.ceil(w / px);
  canvas.height = Math.ceil(h / px);
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) img.data.set(rainColor(valueAt2(grid, values, (x + 0.5) * px, (y + 0.5) * px)), (y * canvas.width + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
}

// www/floorplan/home/radar-map.js
var LAND = [
  "2800 4600 -2000 0 0 771 3 0 0 -4 2 -3 8 -5 -1 -2 5 -2 -1 -2 -10 -3 2 -3 2 -2 4 0 7 -4 5 0 5 6 1 4 -3 2 -6 0 4 8 6 1 6 -4 16 -4 -6 -5 -1 -9 3 -4 -1 11 7 8 -5 6 -3 9 8 16 6 3 4 0 11 -5 8 -1 25 3 17 0 30 -27 25 -5 -5 3 -12 1 -11 5 -2 8 -9 4 -5 8 -17 6 -24 1 -6 4 -9 10 6 1 11 -2 2 7 -5 3 1 2 -12 -3 -5 6 4 5 -1 3 8 1 4 5 -8 -3 1 1 -15 -1 -6 -2 -8 4 1 4 9 1 -5 2 -2 -1 0 2 2 2 24 1 12 5 0 4 -12 9 -6 0 2 2 -3 5 -13 7 1 2 -6 8 3 11 -2 10 3 8 -12 1 0 -4 -6 -3 -4 3 1 8 2 2 11 -2 -4 -3 13 -1 -4 14 1 5 -4 11 -18 2 -13 10 2 1 -2 1 -7 -2 3 -3 -3 -1 8 -3 -1 -2 -22 8 8 14 1 8 -5 22 2 -1 4 -11 0 -6 16 6 4 4 -7 8 -1 6 -3 3 -13 3 -2 -12 -2 2 -1 9 3 10 -1 35 6 12 3 4 2 -2 -3 -5 5 -3 6 -1 -2 -1 2 -4 0 3 8 0 13 -4 5 4 3 -8 5 -2 8 0 3 8 -6 3 -2 4 6 1 6 6 12 1 -8 1 4 4 8 4 10 1 5 -1 6 -9 -8 -4 1 -1 -5 -4 1 -5 3 1 2 3 5 0 -4 1 4 4 -1 -2 13 -1 0 -2 -3 -3 8 -5 4 4 -8 -1 4 11 -3 3 -3 0 -7 -2 -3 1 6 3 1 3 -4 1 -3 5 4 5 -5 3 4 5 9 6 15 2 15 -2 -2 -2 4 -1 8 7 7 2 16 0 -13 5 -8 -5 -3 2 -10 -3 -8 0 -25 -5 -14 6 0 -2 -5 -2 -6 1 -10 -4 -5 1 -4 -3 -13 -2 -6 -6 -1 -4 -4 -3 -8 -3 -1 -7 5 0 0 -3 -12 0 9 -2 9 2 0 -4 2 -2 -7 -4 -7 6 -14 6 -3 5 -6 2 2 -6 -1 -2 -1 7 3 7 32 27 3 1 16 -2 10 2 10 4 25 -2 18 3 16 7 22 22 18 13 23 1 15 5 19 9 11 0 -11 -4 -8 -7 -3 -6 12 -13 -3 -5 2 -15 -9 -6 -10 -17 -11 -2 -24 10 -7 -3 7 2 19 -9 12 -1 -3 -2 -1 -5 2 -13 5 -6 -14 -2 -5 2 -20 -6 -15 -2 20 2 6 3 5 0 3 2 10 -2 9 1 3 -5 -2 -3 -12 -6 -1 -7 -3 -2 5 1 1 7 9 5 2 0 1 -4 11 -4 35 1 14 -9 -3 -3 -2 -8 -15 -10 -2 -8 -7 2 -2 2 4 1 0 2 -6 2 -8 -6 3 -7 -6 -1 -3 4 3 1 -1 2 -10 -1 -5 4 7 2 5 -2 1 2 -2 3 3 3 -6 2 -4 0 0 -2 -17 -11 -1 -2 5 -8 -4 -5 5 0 -3 -3 -1 -8 -6 -4 2 -2 -2 -2 -3 1 -5 4 -23 -3 18 -4 -3 -4 4 -2 -4 -1 -1 -4 -22 -3 -10 4 -13 0 1 -2 8 0 9 -6 12 0 -15 -7 0 -2 -15 -2 -1 -1 -5 -2 10 1 6 -2 -1 -4 -6 -1 2 -4 -1 -2 5 -3 -1 -2 7 -7 -2 -5 -10 0 -10 -4 2 -3 -5 0 6 -1 4 -3 -13 -5 3 -2 12 3 15 -5 3 -10 -6 -1 4 -2 1 -2 -2 -2 -3 3 -8 1 2 1 -3 2 3 2 -5 1 -4 -5 -9 -4 -2 -3 14 6 0 -4 16 -2 6 -3 2 -2 7 1 0 2 3 0 5 -3 5 -6 -5 0 -4 -3 11 0 -1 -11 -6 -5 -13 -3 4 -2 26 3 6 -3 -2 -1 1 -5 -5 -3 0 -5 4 2 5 8 9 2 28 -7 13 -6 21 7 8 1 -5 -1 6 -1 7 2 4 0 -5 -4 -2 1 2 -8 0 -7 -2 -3 -18 -8 -8 0 -6 -6 5 -4 7 0 3 -4 15 5 13 1 6 -4 2 -4 7 2 12 -5 2 6 3 1 -1 2 4 2 -1 2 5 0 6 4 -1 2 4 4 3 1 12 0 28 4 0 -8 3 -1 -3 5 5 3 -3 0 8 6 15 6 17 18 2 1 2 -3 4 -1 29 0 4 -2 -5 -1 -17 1 -8 -1 -4 -1 1 -2 -3 0 -3 -2 -9 2 -1 -4 -3 0 -1 -3 -3 -1 2 -2 -1 -2 7 -2 2 1 -3 0 -1 2 7 6 7 2 -2 1 8 0 9 4 1 0 -4 -4 3 3 3 -2 5 1 3 -3 3 0 8 5 8 3 2 -1 -1 -2 2 -2 6 -2 -2 -2 3 -7 18 -5 6 -5 -3 -1 8 0 -2 -2 4 0 6 -6 3 1 -3 2 24 5 -2 -2 11 -5 -6 -6 9 -5 1 -3 6 -2 -1 -2 -9 -6 7 -4 23 -8 8 0 6 2 2 -2 -6 -3 3 -1 6 1 -1 4 11 -6 13 -3 6 -6 4 5 -6 1 -2 4 2 7 6 0 0 8 -4 -4 -2 1 2 2 -2 1 -13 2 -1 4 -7 -3 5 -1 1 -2 -9 -2 0 -1 -13 6 -15 0 -11 -4 -10 1 -2 1 11 4 1 3 -4 4 1 3 6 -1 -1 -5 3 2 4 0 -2 -1 4 -1 0 6 -11 7 -2 -1 0 -2 -3 -3 -4 -1 3 4 -2 1 -8 -3 4 8 -7 5 3 2 4 0 3 -5 17 -6 17 -11 8 -3 14 0 37 12 108 21 27 3 -6 -2 11 0 -1 2 5 0 0 2 -8 -1 13 7 -4 -4 9 3 0 2 -4 -1 16 13 0 -2 3 1 1 2 -3 -1 5 4 7 3 37 5 10 6 30 8 55 7 26 2 19 -1 41 -14 7 -5 1 -2 -1 -2 -11 10 -25 9 -3 0 -2 -4 6 -6 1 -5 4 1 0 -2 5 -8 0 -10 15 -7 28 -3 38 3 15 3 10 5 20 14 7 6 6 11 -4 11 4 7 4 2 3 -2 38 0 22 10 19 13 18 18 8 14 2 10 -2 12 4 -2 1 -4 -1 -17 -3 -5 2 -2 -12 -13 0 -2 -8 -4 -9 -9 -13 -9 -16 -8 3 -3 20 1 10 -4 11 -1 8 1 3 -1 15 4 1 2 -6 23 2 2 6 0 1 2 -1 5 3 2 -3 7 -8 -2 7 7 0 2 -10 24 -8 7 -3 12 1 20 -2 8 -6 8 1 8 -1 6 3 6 1 9 3 -6 -1 -5 3 -2 2 1 -2 10 -7 5 7 14 -1 14 17 8 16 10 3 6 -1 8 3 16 30 26 27 3 48 14 12 2 -1 -11 7 -6 37 -19 10 -3 13 -27 8 -4 17 -3 7 -5 5 -1 24 2 12 4 5 4 17 5 19 14 1 8 -5 21 1 6 -1 6 -6 7 -1 7 0 3 10 16 -774 0 4 -1 2 -3 2 1 5 -5 -5 1 4 -3 -1 -2 -8 4 -1 -3 -6 1 0 3 3 -1 -14 8 0 -3 9 -3 -3 -5 -8 3 1 -2 -3 0 25 -15 -8 2 -9 7 -12 6 1 -2 28 -18 -2 0 2 -1 -7 0 -6 2 4 -4 -4 -1 5 -3 -7 -4 -1 4 -3 0 2 -2 -2 -2 2 -2 -2 0 11 -1 6 -9 -3 1 1 -2 -4 -2 4 -2 -4 -2 0 -2 -8 0 -2 -2 4 -1 -2 -2 1 -1 -9 -4 2 -4 -3 -1 0 -5 5 -5 3 -1 4 -8 -5 3 -3 -3 -6 1 3 -2 -3 -3 3 -5 -3 -4 0 -4 -3 -7 2 -2 3 2 1 -2 -11 -2 2 -7 -2 -4 -6 1 -5 -2 -3 -3 -1 -6 -3 -1 -9 -12 -5 -16 -11 -9 -6 -7 -2 -1 -6 2 4 5 -2 1 -8 -1 -8 3 -6 -3 -1 1 1 4 -10 -3 -1 -3 -8 3 -3 -4 -8 1 3 0 -3 4 -10 -4 -4 2 -6 -1 -1 3 -4 -1 1 -3 -10 2 -10 -1 -2 -2 -5 3 -8 -1 -2 -4 9 -9 -5 -3 -2 2 -9 -1 2 1 -3 4 -10 -2 -15 -9 -14 -13 -1 -9 6 -5 2 -6 9 -8 -2 -3 -15 -11 -11 -1 -19 4 -25 -1 -5 -3 -29 -5 -33 6 -15 -2 3 5 7 -1 4 1 -1 2 3 0 -7 10 1 3 11 6 2 2 0 3 -5 4 -9 2 -1 1 3 3 -1 4 -11 6 -7 11 -15 12 -10 16 -5 2 20 -4 6 -4 10 2 2 4 -5 1 -5 7 -11 6 4 3 5 2 12 -3 6 1 4 6 0 4 -6 10 -14 0 -11 10 -2 7 -13 7 -11 3 -2 9 -7 3 -5 5 2 2 -4 7 -5 1 4 2 -9 3 6 0 -7 1 6 4 -1 2 -3 3 -6 1 6 4 -5 0 3 3 -4 4 -4 -3 -3 -8 -1 1 -4 0 1 3 -4 0 1 7 3 3 -4 3 2 2 0 8 -5 -1 -3 5 1 2 8 2 -8 -1 -10 2 0 -1 -4 0 0 2 10 6 -6 1 -6 5 -3 0 5 2 0 3 5 1 -1 2 2 1 -3 1 5 6 1621 0",
  "812 5372 3 2 5 -1 -8 -2",
  "1137 5398 6 4 7 0 -4 -6 -1 4 -3 -3 -3 0",
  "896 5452 -5 -4 -7 -1 -3 1 2 1 -2 1 11 3",
  "1126 5448 5 -7 -12 2 -8 -2 -1 4 -9 1 2 5 4 2 5 1 12 -4",
  "1314 5460 -2 -1 -6 -12 4 13 5 1 -1 -3",
  "1370 5439 6 -4 -3 -3 -1 -4 -3 0 2 1 0 1 -6 0 6 3 -9 -1 7 3 -21 -1 -8 -6 -4 -1 -1 -2 7 2 1 -3 -2 -1 -10 2 3 3 -7 -2 -6 2 -1 2 -5 -1 0 2 3 0 -6 3 3 4 12 1 -3 0 0 3 -3 1 -5 0 2 2 9 3 -4 1 0 3 -4 -1 -5 3 10 2 5 -2 1 -2 0 3 7 4 -3 -4 2 -1 -1 -2 3 1 1 1 -3 1 2 2 5 -8 8 0 1 3 -2 3 2 2 -8 -1 -7 5 -12 -4 4 7 -7 -1 3 3 17 3 2 -2 -6 -3 3 -5 6 -1 13 1 7 -2 1 -3 -11 -7 4 -6 7 -1",
  "833 5469 7 -6 -5 -1 -6 5 5 3",
  "850 5476 5 -1 5 -2 -5 -4 -16 3 8 3",
  "836 5495 -1 -4 4 -2 26 0 -14 0 -6 -2 -11 1 -4 -2 -1 -12 1 17 8 12 4 4 4 -2 -7 -1 3 0 0 -2 -4 -2 -3 -3",
  "863 5454 7 2 -3 -6 -6 0 -1 3 3 1",
  "2220 5800 -15 -8 -3 -1 -6 6 5 3",
  "1712 5732 -4 -1 -4 -4 3 -3 -2 -5 -8 -9 -1 -4 -6 -2 3 -2 -6 -5 1 -5 -2 -2 -3 -7 -6 -3 -9 -21 -4 -3 -7 -21 -8 -11 -4 -2 -4 1 -1 7 1 10 -2 6 3 13 20 28 11 3 16 22 2 8 4 2 2 8 9 6 2 -2 3 1 1 -3",
  "1904 5787 5 -4 -11 -2 0 -4 -2 2 -3 -4 1 -2 -13 0 0 -2 -5 -9 5 -1 -5 -10 1 -4 3 0 -1 -2 4 -1 8 0 2 -5 -7 0 -9 -3 -10 -6 1 -2 3 -1 0 -3 -15 -3 2 -1 -17 -6 -2 -1 7 0 -10 -3 -2 -7 6 -3 -6 0 2 -1 -5 -4 -14 -4 -3 1 6 7 0 3 6 2 3 5 -9 -2 3 6 -4 2 -3 8 -6 3 2 4 5 3 1 5 -3 3 -4 8 2 6 20 12 13 13 9 4 6 0 3 5 6 3 6 -1 1 -5 3 -3 4 4 0 4 1 1 6 0 -1 -2 2 -1 9 2 1 -4",
  "1927 5798 6 -2 -17 -3 -2 -2 2 -3 -3 -3 -6 2 -3 5 6 6 12 1 2 -2",
  "1173 5800 -6 0 -2 -4 -6 -2 -6 1 -2 5",
  "1571 5612 2 -1 -3 0 0 -4 -6 4 3 1 2 0",
  "1185 5473 -4 -2 4 -1 -4 -5 -20 2 -16 -4 -26 10 -18 4 0 3 8 1 2 2 -9 6 1 3 5 3 15 1 11 -4 3 -4 22 -7 -2 4 9 2 -1 4 14 -8 -2 0 2 -2 5 -3 2 -4",
  "1045 5490 7 -5 -11 -2 -20 11 -2 4 12 -5 4 -3 4 0 0 2 4 -5 3 1",
  "1242 5503 12 -3 2 -3 -2 -2 -19 1 -14 -7 -9 2 3 3 -2 1 5 2 0 2 5 -1 6 1 1 3 -5 2 1 3 8 -4",
  "1001 5498 5 -10 -9 -2 -10 3 3 1 9 -3 -4 3 -13 0 -4 2 -2 6 9 -3 -1 2 -5 3 1 2 -9 -1 -4 2 3 2 -7 0 9 3 7 0 6 -4 14 -4",
  "1086 5504 4 8 4 4 2 -1 -5 -12 -18 -29 -4 0 -3 6 -6 4 5 1 3 4 4 0 0 2 -4 0 2 2 10 7",
  "1515 5513 -1 -1 0 -3 -3 -5 0 -2 -4 -3 -29 6 -10 5 3 14 5 7 9 -6 28 -10",
  "848 5535 -5 1 -7 9 5 2 0 -3 5 -1 -1 -4 2 -4",
  "1067 5507 -8 -1 -5 -3 -23 3 -8 3 -3 0 0 -2 -6 2 -6 0 -1 0 9 5 -5 4 -11 2 0 -3 2 -4 -4 0 0 8 -6 1 -4 4 1 1 -1 8 -8 1 -2 2 6 2 -14 6 11 -2 -13 6 7 4 8 1 1 -3 5 -1 35 10 5 -2 2 3 21 -9 -5 0 2 -3 -7 -4 1 -2 4 0 2 3 12 2 -4 3 4 1 -2 5 2 -2 0 5 2 0 7 -6 4 -6 -8 -3 -9 0 -2 -2 4 0 1 2 8 -1 12 -9 3 -7 -5 1 -1 -1 4 -5 0 -4 -3 -8 -8 -6",
  "1262 5569 5 -9 -11 -5 -3 2 -1 5 9 7",
  "1056 5587 2 4 -7 4 3 5 4 -6 5 -2 -1 -4 2 -1 3 1 -4 -3 -2 -7 -3 -2 -6 3 -1 3 3 4",
  "1204 5489 6 1 7 -6 -9 -4 -12 -11 1 -12 -4 1 -6 8 4 6 -4 1 1 3 -7 5 -1 3 -5 3 -1 5 -3 2 5 3 4 -2 8 3 -4 5 -22 6 21 -4 -11 8 9 2 -8 0 -2 2 2 3 -1 1 -7 -3 -23 4 -12 -1 2 -1 -6 0 -2 4 3 0 2 2 -5 -1 -1 3 -7 4 -1 1 4 2 -4 0 -4 -2 -2 3 13 4 -5 10 -9 1 1 2 6 3 -2 4 -9 4 -11 2 16 0 -13 6 -9 2 16 -1 13 2 -4 -1 7 -4 3 1 -4 2 1 1 6 -1 10 3 2 5 -2 3 5 -1 8 1 3 7 -3 3 -17 3 -4 3 13 -4 20 -2 17 3 1 -1 -4 -4 1 -2 -4 1 1 1 -6 -1 7 -8 -1 -2 -6 0 -5 -3 13 2 2 -5 -10 -2 10 -1 4 -3 -2 -3 8 7 -2 3 3 4 7 2 1 3 -4 7 3 1 6 -3 0 -4 5 -8 0 -4 -2 -2 -6 0 -6 -6 5 0 4 4 4 -3 -3 0 5 -2 3 8 -6 21 -6 2 -11 -2 -1 1 1 2 39 16 24 -3 13 -6 -11 -11 9 -13 -1 -6 1 -3 -11 -10 -9 1 -9 -4 -11 -9 2 -6 5 -2 8 -1 9 -4 3 -7 -8 -3 -21 -3 -6 -4 -2 -5 -2 1 0 3 -6 -1 -1 -1 4 -2 12 -1 1 -2 -6 -4 4 -5 -1 -3 -12 -2 -9 4 -4 -1 -1 -7 3 -1 4 3 6 -5",
  "1151 5670 1 1 13 2 -7 -5 -5 0",
  "883 5674 -6 -2 0 -2 -11 -2 -7 6 -7 0 3 3 -1 2 13 4 -5 0 4 4 -1 2 16 2 6 5 2 -1 4 3 -2 -3 1 -3 -2 -4 -1 -1 -2 2 -3 -1 1 -6 3 -1 -3 -1 2 -1 -3 -3",
  "1114 5733 5 0 0 -4 -12 0 2 -4 -6 -5 -3 0 -14 7 9 3 15 2"
];
var BORDERS = [
  "809 4898 11 -2 -11 -15 -5 -2 -3 -3",
  "2797 4833 -4 1 -6 6 -8 4 -16 1 -5 4 -8 -2 -9 -6 -7 3 -4 -2 -9 -6 -17 4 -2 -1 1 -3 -9 -1 -11 4 -1 -2 -4 0 1 -6 -1 -2 -10 4 -6 -7 -32 -5 -3 -12 -10 -10 -42 -6 -49 -3 -4 -2 -14 -14 -18 -3 -9 9 -13 4 -5 7 -9 3 -13 1 -6 -3 -14 -2 -20 6 -15 -3 -8 6 -22 2 -10 -4 -10 2 -13 9 -9 2 -4 -3 -4 -6 -5 -3 -9 3 0 -5 -4 -1 -5 3 2 1 0 6 -5 4 -5 3 -14 -2 -5 8 -8 6 -12 0 -5 5 -1 6 -4 1 1 4 -7 2 -7 -1 2 10 -1 6 10 8 7 3 2 8 4 3 -1 5 5 5 4 8 7 2 2 8 2 2 8 -5 11 1 8 -5 4 1 -3 3 1 4 -14 9 -3 -1 6 11 -1 10 -5 5 -4 11 12 14 7 3 27 26 34 23 20 12 6 7 28 2 3 9 10 5 -2 6 2 3 -3 6 0 2 -5 2 -2 1 1 3 -5 1 -1 3 3 3 14 0 1 2 -16 8 -2 4 -5 3 -1 5 -4 6 1 2 -1 1 -9 5 -8 9 -5 1 -1 4 5 3 0 2 2 1 -5 6 1 2 -5 3 2 2 -4 8 3 2 13 1 13 -2 6 -4 4 1 26 13 3 2 2 7 8 7 35 0 28 3 18 4 17 -3 42 1 28 -3 12 -4 24 -1 3 -4 23 -1 18 -5 30 1 4 -3 0 -7 9 -1 -3 -5 2 -1 14 0 7 3 21 -3 1 -5 -4 -5 5 -3 8 6 1 6 3 3 5 0 9 -5",
  "2361 5152 -5 3 1 0 -3 4 -1 7 3 1 -1 2 1 0 -1 2 1 4 7 6 -4 3 3 4 1 7 5 4 -4 8 -4 5 -9 1 -3 3 1 2 -10 0 0 2 -18 3 -5 6 23 22 18 8 17 2 13 6 4 3 1 4 -2 17 1 10 -5 6 4 8 -10 9 -21 37 -3 13 -2 2 -6 18 16 -4 28 5 13 -2 12 3 6 -3 3 -4 12 0 15 7 14 3 4 -3 10 2 1 4 -4 7 4 2 0 2 8 2 17 -2 9 5 5 8 16 -1 9 5 9 -7 -5 -1 3 -2 -4 -2 3 -4 13 -1 11 3 3 8 -9 8 -13 -2 -4 2 0 3 8 7 2 9 11 6 -3 9 1 11 6 4 0 6 7 4 1 2 5 2 23 2 8 8 1 6 3 3 17 -1 4 2 13 -3 6 10 14 5 -3 3 -24 1 -9 3 6 9 4 3 -1 6 7 5 0 10 2 2 12 -1 8 3 16 12 17 0 11 -4 9 4 9 -3 15 -1 6 13 9 4 4 6 10 4 5 5 5 1",
  "2348 5394 1 1 -3 3 4 4 -3 9 -2 4 -9 7 -24 8 -7 0 -2 1 1 3 -5 1 -3 3 -12 2 -7 -4 -6 6 -4 7 4 15 -1 4 3 4 10 6 1 5 -2 6 -7 2 0 2 -13 4 -5 10 -32 0 -17 -4 -5 1 -2 5 -8 -1 -18 5 -10 5 -15 2 -12 9 -11 -4",
  "2105 5607 14 1 4 8 10 7 9 1 17 7 9 0 42 11 11 -3 30 1 16 -5 25 6 4 -1 6 -8 4 -2 5 1 6 5 12 1 23 -4 19 3 2 -3 13 0 28 -7 18 4 9 -3 7 0 20 11 17 2 2 4 4 -2 6 -12 10 -10 59 -6 4 -5 48 -24 10 -11 20 -6 12 -1",
  "2099 5527 -6 1",
  "2800 5660 -2 9 -11 5 5 7 -1 1 -12 5 -16 -3 8 12 4 8 -1 3 -6 3 14 6 2 13 -33 14 2 10 -18 0 -2 4 1 2 4 1 0 6 1 2 12 3 -1 6 5 3 -3 1 18 1 10 4 -2 3 -11 2 -1 2 2 4 -3 3",
  "2277 5436 -7 -2 -294 9 -15 3",
  "1427 5370 -1 -4 4 -6 0 -9 6 -7 4 -16 4 -3 -6 -6 1 -6 -5 -8 -20 -9 2 -6 -4 -5 26 -11 5 -5 21 -11 -3 -6 2 -2 -4 -5 -5 -3 1 -4 4 -9 12 -5 -2 -12 7 -4 -6 -8 -1 -9 -9 -7 -1 -4 5 -3 1 -5 8 -6 1 -5 -3 -4 0 -4 24 -8 1 -12 6 -6 -6 -21 -15 -20 17 0 2 10 -4 3 4 3 11 -4 3 3 3 -3 6 0 4 -3 -1 -5 3 -4 5 -3 2 -5 8 2 20 -4 3 -3 12 1 6 -7 12 1 3 -4 -2 -4 11 5 9 -3 5 4 10 -2 10 -7 -4 -1 0 -4 -4 -3 -6 0 -8 -4 1 -1 -3 -2 1 -1 3 -1 3 -4 8 1 3 -5 7 -2 10 -9 3 -7 9 -5 4 1 12 9 13 2 1 2 6 -1 -3 6 -6 4 -7 9 3 2 24 -5 6 0 2 -4 13 -3 -2 0 3 -6 4 2 4 -3 4 3 16 -1 8 5 3 -2 -2 -4 3 -3 -8 -5 -8 -1 -1 -1 5 -4 10 -1 -1 -2 4 -6 8 -5 19 3 -3 5 9 -3 1 -3 16 -4 3 -4 8 2 11 -3 7 1 2 -5 2 -1 -2 -2 0 -2 5 -10 11 -4 6 0 4 -12 0 -4 -10 -3 -9 2 -11 -2 -1 -3 -10 -7 -3 1 -1 -5 -19 -6 -7 -8 -2 -11 -3 -4 -6 -3 -8 0 -3 -3 -2 -6 -8 -1 -7 -6 -20 -5 -8 3 -7 -2 -17 5 -10 -4 -8 -8 -9 -15 -3 3 -1 7 -3 2 -7 -1 -13 2 -3 5 -11 2 -9 0 -7 -7 -28 1 -27 13 -14 -1 -23 9 -18 4 -3 -4 -10 -1 0 5 -14 2 -2 0 -2 -4 1 -9 -3 -7 1 -3 -3 -2 -12 2 -2 -6 -8 -5 0 -8 -2 -1 -4 2 -4 0 -1 2 -5 -1 -8 3 -5 -5 -9 -3 -28 4 -3 4 2 2 -4 4 -17 7 -9 10 -8 1 -3 3 -1 4 -9 2 -4 -3 -5 2 -5 3 -1 5 -7 5 -12 3 -18 18 -11 4 -3 -2 -8 1 -7 7 -6 3 -3 8 -4 1 -3 8 -5 2 0 5 -8 3 -4 4 7 4 1 5 2 0 4 6 0 2 -6 2 1 3 -2 2 -20 6 -1 3 -5 3 -1 7 -10 7 3 4 -3 4 9 -2 1 -3 6 -2 -1 -1 7 -8 4 10 17 13 18 0 5 4 8 1 13 -4 5 3 1 6 15 1 7 8 6 -1 8 6 8 -3 7 6 0 3 4 2 27 1 5 2 1 4 14 2 16 5 4 3 12 0 3 2 0 2 -9 3 1 2 -6 1 5 6 11 -3 6 1 2 2 9 -6 -2 -7 8 1 -2 -7 15 -4 5 5",
  "1382 4877 -4 -5 4 -2 -2 -10 -2 -3 -5 -1 -1 -4 -10 5 -10 1 -6 -1 -2 -1 2 -4 -2 -9 -4 -5 -12 -7 -25 -5 -10 -5 -7 -1 -12 -9 1 -4 8 -5 3 -6 7 -4 6 -7 -10 -13 8 -2 5 1 5 -5 0 -4 -3 -4 -1 -4 1 -5 -4 -2 -7 0 -15 8 1 5 2 1 -6 4 1 2 -11 1 -15 -5 -6 3 -1 3 -19 -1 -2 2 2 3 -6 -2 3 -4 0 -3 -4 -4 -23 1 -9 -1 -3 -3 -20 2 -7 -8 -14 0 -4 -4 2 -1 0 -2 -8 0 -7 -5 -3 1 1 2 -3 1 -11 -4 -10 0 -2 2 0 2 -11 6 4 3 -2 1 -11 -2 -15 5 -7 -3 -6 0 -3 2 1 3 -3 0 -2 -1 2 -3 -1 -5 3 -3 -2 -6 -12 -10 -15 -3 3 3 2 7 -13 -1 -3 5 3 2 -6 6 -4 -1 -3 6 -12 -1 -2 1 0 4 -4 1 -7 -6 -9 -1 -43 15 -16 1 -8 -3 -6 1 -8 6 -3 0 0 -3 -5 0 -2 3 1 4 -3 0 -3 3 -3 -3 -4 4 -4 0 1 -2 -1 -1 -8 -1 -7 -7 0 -2 7 -3 15 2 -1 -3 -2 0 -1 -4 -8 3 -4 -4 -10 0 -12 4 -19 -6",
  "866 5490 17 1 37 -6 4 -5 14 2 6 -1",
  "1421 5394 -3 -3 2 -3",
  "2735 5753 -3 -1 -24 3 -10 6 -11 2 -7 -6 -10 0 -9 -3 -2 -2 -9 0 -7 4 -13 4 -13 10 -14 7 -1 7 -23 2 -6 6 -13 -1 -6 5 -8 2",
  "2526 5799 -6 0",
  "2487 5800 -5 -2 -9 1 -5 -4 -15 0 -15 -9 -7 1",
  "2662 4826 7 2 5 -2 6 0 10 -5 1 -3 3 2 6 -3 -3 -3 8 -2 -1 -4 7 -5 -2 -2 3 0 5 -3 -2 -2 3 -2 -2 -2 5 -3 0 -4 4 -2 -3 -2 7 -6 0 -3 -2 -1 3 -4 13 -9 4 -9 10 -3 0 -8 7 -7 9 -3 6 -8 1 -6 5 -1 -1 -2 10 -5 0 -1 4 -2",
  "2032 4604 -8 7 4 3 16 1 3 2 13 -4 6 1 4 2 1 3 4 0 -1 5 6 3 20 -2 3 -2 7 5 4 0 4 10 10 4 -3 6 4 7 1 5 10 3 4 4 6 3 0 2 -3 4 5 6 6 3 1 6 6 3 2 5 -4 3 13 9 2 3 4 3 4 13 14 9 -1 10 2 3 9 5 6 2 5 8 6 5 13 1 2 5 4 1 10 -3 8 1 6 5 5 0 1 6 8 2 4 5",
  "2024 4611 -5 3 -5 0 -4 1 -6 -1 -11 2 -14 -3 -12 4 -12 -1 -6 -3 1 -2 -5 -3 -17 -8",
  "1911 4601 -5 0",
  "1731 4601 -4 0 -2 7 -4 4 -11 1 -12 8 -9 8 -1 5 -4 4 -7 2 -1 -2 -12 10 -6 -1 -6 3 -2 4 -13 9 0 1 4 3 -1 2 -4 1 -6 7 3 6 -6 3 -18 0 13 8 5 6 22 0 -6 2 6 3 -4 3 6 6 -8 1 1 3 -3 1 1 5 5 4 -4 6 0 6 3 1 2 -2 11 4 5 2 0 4 5 3 -6 10 -22 4 3 3 8 2 1 3 4 1 12 -2 4 -4 7 -1 5 3 1 -2 4 -1 18 3 -3 2 -1 7 2 1 -6 5 8 3 1 3 -2 1 2 3 -1 1 10 5 16 -2 23 -17 4 0 7 -4 15 -4 41 0 31 4 14 -1 13 5 -7 4 -1 10 5 2 5 5 16 3 22 -1 7 3 14 0 5 2 3 9 11 3 7 -3 7 0 2 -5 4 1 11 -3 17 7 3 5 10 2 4 -2 5 3 10 15 6 5 0 5 30 4 33 -8 11 3 4 -2 6 5 12 1 6 -2 2 -4 7 -1 3 -6 6 -6 8 -4 17 4 17 1 3 3",
  "1715 4801 -8 3 1 1 -2 1 2 4 -10 6 -3 11 -5 5 1 1 -2 2 -5 1 2 10 9 9 -1 5",
  "1883 4951 13 -2 0 -10 11 2 7 -2 3 1 4 5 2 6 11 2 11 7 6 -4 5 -11 8 -1 -1 -4 14 -1 2 -8 -1 -2 3 -2 -6 -5 1 -3 7 0 11 3 11 -5 8 13 15 4 4 5 10 -1 2 2 10 -3 6 3 9 0 9 -7 14 -4 10 6 5 1 0 2 -4 2 4 2 5 0 8 -2 6 5 17 -4 17 2 9 -3 7 -5 6 3 11 -5 6 -5 2 -7 3 -1 16 -3 2 -3 12 -1 5 -4 15 -2",
  "1609 4686 -12 -4 0 -8 5 -7 -17 6 -9 -3 -12 2 -2 -4 -7 -1 -4 -4 -5 -1 -7 3 -33 0 -6 -1 -3 -4 -4 2 -8 -2 -7 -10 -7 -1 -3 -3 -9 -3 -5 -5 -4 4 -5 -1 -6 3 -24 0 -10 4 -7 0 -12 4 -19 0 -19 4 -25 -1 -8 4 -32 2 -8 3 -20 1 -15 4 -6 8 -7 1 0 9 -14 4 1 2 -3 6 9 6 1 3 -3 0 -28 -5 -17 -6 -5 2 -15 0 -6 2 -6 -4 -10 2 -14 -3 -8 -5 -4 -10 -7 -4 -26 2 2 4 -9 3 -16 -1 -4 1 1 8 -9 6 -6 -4 -2 -4 -5 0 -4 -5 -9 -2 -23 8 -2 9 -19 4 -9 0 4 5 -7 6 1 3 -4 6 13 15 0 4 -6 3 -4 5",
  "801 4603 2 6 8 4 2 3 0 4 -5 6 20 11 2 2 -1 2 3 2 8 2 3 0 2 -4 -3 -13 2 -4 7 -3 9 -9 8 -2 5 1 8 -2 2 -2 -4 -5",
  "900 4603 6 3 1 6 16 11 5 10 -2 9 -2 2 4 6 7 0 3 -3 5 3 1 -12 9 -8 15 -1 3 2 1 4 5 -1 15 3 4 -1 2 -6 5 -4 1 -4 11 2 0 4 -6 5 5 7 -11 5 1 2 -1 6 7 8 9 2 4 -1 0 -5 6 -2 16 -1 2 4 -1 4 -6 2 -3 3 3 7 3 2 -1 4 3 2 0 4",
  "1370 4652 -2 -7 -8 -1 -7 -5 -10 -4 -6 -6 4 -8 3 0 -2 2 5 -1 9 -4 8 0 1 -2 -3 -3 -11 -6 -5 -6",
  "952 4726 -4 -8 3 -7 -3 -5 10 0",
  "1568 4601 1 3 -10 7 5 10 11 0 7 5 7 0 15 5 2 7 4 -1 4 2 7 -2 7 1 -3 3 -2 8 11 6 18 -5"
];
var CITIES = [
  ["Warszawa", 52.23, 21.01],
  ["Krak\xF3w", 50.06, 19.94],
  ["\u0141\xF3d\u017A", 51.76, 19.46],
  ["Wroc\u0142aw", 51.11, 17.04],
  ["Pozna\u0144", 52.41, 16.93],
  ["Gda\u0144sk", 54.35, 18.65],
  ["Szczecin", 53.43, 14.55],
  ["Bydgoszcz", 53.12, 18.01],
  ["Lublin", 51.25, 22.57],
  ["Bia\u0142ystok", 53.13, 23.16],
  ["Katowice", 50.26, 19.02],
  ["Cz\u0119stochowa", 50.81, 19.12],
  ["Radom", 51.4, 21.15],
  ["Kielce", 50.87, 20.63],
  ["Olsztyn", 53.78, 20.48],
  ["Rzesz\xF3w", 50.04, 22],
  ["Opole", 50.67, 17.93],
  ["Zielona G\xF3ra", 51.94, 15.51],
  ["Gorz\xF3w Wlkp.", 52.73, 15.24],
  ["Koszalin", 54.19, 16.18],
  ["S\u0142upsk", 54.46, 17.03],
  ["Pi\u0142a", 53.15, 16.74],
  ["Ko\u0142obrzeg", 54.18, 15.58],
  ["\u015Awinouj\u015Bcie", 53.91, 14.25],
  ["Suwa\u0142ki", 54.1, 22.93],
  ["P\u0142ock", 52.55, 19.71],
  ["Kalisz", 51.76, 18.09],
  ["Legnica", 51.21, 16.16],
  ["Nowy S\u0105cz", 49.62, 20.7],
  ["Zamo\u015B\u0107", 50.72, 23.25],
  ["Siedlce", 52.17, 22.29],
  ["Berlin", 52.52, 13.4],
  ["Praga", 50.08, 14.44],
  ["Drezno", 51.05, 13.74],
  ["Lw\xF3w", 49.84, 24.03],
  ["Wilno", 54.69, 25.28],
  ["Brno", 49.2, 16.61],
  ["Ostrawa", 49.83, 18.28],
  ["Koszyce", 48.72, 21.26],
  ["Brze\u015B\u0107", 52.1, 23.7],
  ["Grodno", 53.67, 23.83],
  ["Neubrandenburg", 53.56, 13.26],
  ["Rostock", 54.09, 12.14],
  ["Kaliningrad", 54.71, 20.51],
  ["Bratys\u0142awa", 48.15, 17.11],
  ["Wiede\u0144", 48.21, 16.37]
];

// www/floorplan/home/radar.js
var API2 = "https://api.rainviewer.com/public/weather-maps.json";
var FRAMES = 6;
var REFRESH = 10 * 6e4;
function tilesAround(lat, lon, w, h, z = ZOOM) {
  const n3 = 2 ** z;
  const [cx, cy] = project(lat, lon, z);
  const px = cx - w / 2;
  const py = cy - h / 2;
  const out = [];
  for (let y = Math.floor(py / TILE2); y * TILE2 < py + h; y += 1) {
    if (y < 0 || y >= n3) continue;
    for (let x = Math.floor(px / TILE2); x * TILE2 < px + w; x += 1) {
      out.push({ x: (x % n3 + n3) % n3, y, left: Math.round(x * TILE2 - px), top: Math.round(y * TILE2 - py) });
    }
  }
  return out;
}
function mapSvg(lat, lon, w, h, labels) {
  const [cx, cy] = project(lat, lon);
  const at = (la, lo) => {
    const [x, y] = project(la, lo);
    return [x - cx + w / 2, y - cy + h / 2];
  };
  const svg = (body) => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
  if (labels) {
    const placed = [];
    return svg(CITIES.map(([name, la, lo]) => {
      const [x, y] = at(la, lo);
      const width = name.length * 6.5 + 10;
      if (x < 8 || y < 12 || x > w - 8 || y > h - 8) return "";
      const left = x + width > w;
      const box = [left ? x - width : x - 4, y - 9, left ? x + 4 : x + width, y + 9];
      if (placed.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) return "";
      placed.push(box);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2"/><text x="${(left ? x - 6 : x + 6).toFixed(1)}" y="${(y + 4).toFixed(1)}"${left ? ' text-anchor="end"' : ""}>${name}</text>`;
    }).join(""));
  }
  const path = (list, close) => list.map((line) => {
    const v = line.split(" ").map(Number);
    let [lo, la] = [0, 0];
    let d = "";
    for (let i = 0; i < v.length; i += 2) {
      lo += v[i];
      la += v[i + 1];
      const [x, y] = at(la / 100, lo / 100);
      d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d + (close ? "Z" : "");
  }).join("");
  return svg(`<path class="land" d="${path(LAND, true)}"/><path class="border" d="${path(BORDERS)}"/>`);
}
function framesOf(json, count = FRAMES) {
  const past = json && json.radar && json.radar.past || [];
  if (!json || !/^https:\/\//.test(json.host || "")) return [];
  return past.filter((f) => f && f.path && f.time).slice(-count).map((f) => ({ time: f.time * 1e3, base: json.host + f.path }));
}
var HOUR3 = 36e5;
var hm = (t) => new Date(t).toLocaleTimeString("pl-PL", { hour: "numeric", minute: "2-digit" });
var sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
function stepsOf(frames, hours, rides, now = Date.now()) {
  const last = hours.length ? hours[hours.length - 1].time : 0;
  const target = rides.length && rides[0] <= last ? rides[0] : now;
  const until = Math.max(new Date(target).setHours(22, 0, 0, 0), now + 6 * HOUR3);
  return [
    ...frames.map((f, i) => ({ kind: "radar", i, time: f.time })),
    ...hours.map((h, i) => ({ kind: "forecast", i, time: h.time })).filter((h) => h.time + HOUR3 > now && h.time <= until)
  ];
}
function stepAt(steps, time) {
  const i = steps.findIndex((s) => s.kind === "forecast" && s.time <= time && time < s.time + HOUR3);
  return i;
}
var nowStep = (steps) => {
  const n3 = steps.filter((s) => s.kind === "radar").length;
  return n3 ? n3 - 1 : 0;
};
var RADAR_STYLE = `
  .radar { position:relative; height:240px; border-radius:18px; overflow:hidden; background: color-mix(in srgb, var(--card-background-color, #fff) 78%, var(--h-accent)); }
  .radar .layer { position:absolute; inset:0; }
  .radar .frame { opacity:0; }
  .radar .frame.on { opacity:.75; }
  .radar img { position:absolute; width:256px; height:256px; max-width:none; }
  .radar canvas { position:absolute; inset:0; width:100%; height:100%; opacity:.8; filter:blur(4px); }
  .radar canvas[hidden] { display:none; }
  .radar svg { position:absolute; inset:0; width:100%; height:100%; }
  .radar .land { fill: color-mix(in srgb, var(--card-background-color, #fff) 92%, var(--h-muted)); stroke: var(--h-muted); stroke-width:.8; stroke-opacity:.6; }
  .radar .border { fill:none; stroke: var(--h-muted); stroke-width:1; stroke-dasharray:4 3; }
  .radar circle { fill: var(--h-text); }
  .radar text { font-size:11px; font-weight:500; fill: var(--h-text); paint-order:stroke; stroke: var(--card-background-color, #fff); stroke-width:3px; stroke-linejoin:round; }
  .radar .me { position:absolute; left:50%; top:50%; width:12px; height:12px; margin:-8px 0 0 -8px; border-radius:50%;
               background: var(--h-accent); border:2px solid #fff; box-shadow:0 1px 5px rgba(0,0,0,.4); }
  .radar .time { position:absolute; left:10px; top:10px; padding:4px 10px; border-radius:999px; font-size:.75em; font-weight:600;
                 color:#1d2233; background:rgba(255,255,255,.88); }
  .radar .time:empty { display:none; }
  .radar .by { position:absolute; right:0; bottom:0; padding:2px 7px; border-radius:8px 0 0 0; font-size:10px; color:#3a4054; background:rgba(255,255,255,.8); }
  .radar .by a { color:inherit; }
  .radar .msg { position:absolute; left:10px; right:10px; bottom:26px; text-align:center; font-size:.8em; }
  .map-bar { display:flex; align-items:center; flex-wrap:wrap; gap:8px 10px; margin-top:10px; }
  .map-bar[hidden] { display:none; }
  .map-bar .play { width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex:none;
                   color:var(--h-accent-text); background: color-mix(in srgb, var(--h-accent) 18%, transparent); }
  .map-bar input { flex:1; min-width:120px; height:32px; margin:0; accent-color: var(--h-accent); cursor:pointer; }
  .map-bar .jump { display:flex; gap:6px; }
  .map-bar .jump button { min-height:36px; padding:0 13px; border-radius:18px; font-size:.82em; font-weight:600; background: var(--home-tile, rgba(127,127,127,.1)); }
  .map-bar .jump button.on { color:var(--h-accent-text); background: color-mix(in srgb, var(--h-accent) 20%, transparent); }
  .map-bar button:focus-visible { outline:2px solid var(--h-accent); outline-offset:2px; }
  .radar .msg span { padding:5px 11px; border-radius:999px; color:#1d2233; background:rgba(255,255,255,.88); }
`;
function startRadar(el, { latitude, longitude, rides }) {
  let stopped = false;
  let anim = null;
  let frames = [];
  let rain = null;
  let steps = [];
  let step = 0;
  let follow = true;
  let shownFrames = "";
  el.innerHTML = `<div class="radar"></div><div class="map-bar" hidden><button class="play" type="button"><ha-icon></ha-icon></button>
    <input type="range" min="0" step="1" aria-label="Godzina na mapie"><span class="jump"></span></div>`;
  const map = el.querySelector(".radar");
  const bar = el.querySelector(".map-bar");
  const input = bar.querySelector("input");
  const size = [map.clientWidth || 360, map.clientHeight || 240];
  const tiles = tilesAround(latitude, longitude, ...size);
  const imgs = (url) => tiles.map((t) => `<img alt="" src="${escapeHtml(url(t))}" style="left:${t.left}px;top:${t.top}px">`).join("");
  map.innerHTML = `${mapSvg(latitude, longitude, ...size)}<div class="layer frames"></div><canvas hidden></canvas>${mapSvg(latitude, longitude, ...size, true)}
    <div class="me"></div><div class="time"></div><div class="msg"></div>
    <div class="by"><a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a> \xB7
      <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></div>`;
  const canvas = map.querySelector("canvas");
  const show = (i) => {
    step = Math.max(0, Math.min(steps.length - 1, i));
    const s = steps[step];
    if (!s) return;
    const radar = s.kind === "radar";
    map.querySelectorAll(".frame").forEach((l, k) => l.classList.toggle("on", radar && k === s.i));
    canvas.hidden = radar;
    let label = `Radar ${hm(s.time)}`;
    if (!radar) {
      const { values } = rain.hours[s.i];
      paintRain(canvas, rain.grid, values, ...size);
      const here = Math.round(valueAt2(rain.grid, values, size[0] / 2, size[1] / 2) * 10) / 10;
      const day = sameDay(s.time, Date.now()) ? "" : `${new Date(s.time).toLocaleDateString("pl-PL", { weekday: "short" })} `;
      label = `Prognoza ${day}${hm(s.time)} \xB7 u ciebie ${here ? `${here.toLocaleString("pl-PL")} mm` : "sucho"}`;
    }
    map.querySelector(".time").textContent = label;
    input.value = String(step);
    input.setAttribute("aria-valuetext", label);
    bar.querySelectorAll(".jump button").forEach((b) => b.classList.toggle("on", Number(b.dataset.i) === step));
  };
  const pause2 = () => {
    clearInterval(anim);
    anim = null;
    playIcon();
  };
  function playIcon() {
    bar.querySelector(".play ha-icon").setAttribute("icon", anim ? "mdi:pause" : "mdi:play");
    bar.querySelector(".play").setAttribute("aria-label", anim ? "Zatrzymaj" : "Odtw\xF3rz dzie\u0144");
  }
  const play2 = () => {
    follow = false;
    if (step >= steps.length - 1) show(0);
    anim = setInterval(() => {
      if (step >= steps.length - 1) pause2();
      else show(step + 1);
    }, 700);
    playIcon();
  };
  bar.querySelector(".play").addEventListener("click", () => anim ? pause2() : play2());
  input.addEventListener("input", () => {
    pause2();
    follow = false;
    show(Number(input.value));
  });
  const refreshSteps = () => {
    const at = steps[step];
    const ahead = rides();
    steps = stepsOf(frames, rain ? rain.hours : [], ahead);
    bar.hidden = steps.length < 2;
    if (!steps.length) return;
    input.max = String(steps.length - 1);
    const jumps = [["Teraz", nowStep(steps)], ...ahead.map((t) => [hm(t), stepAt(steps, t)])].filter(([, i]) => i >= 0);
    const jump = bar.querySelector(".jump");
    jump.innerHTML = jumps.map(([name, i]) => `<button type="button" data-i="${i}">${escapeHtml(name)}</button>`).join("");
    jump.querySelectorAll("button").forEach((b, k) => b.addEventListener("click", () => {
      pause2();
      follow = k === 0;
      show(Number(b.dataset.i));
    }));
    const same2 = at && !follow ? steps.findIndex((s) => s.kind === at.kind && s.time === at.time) : -1;
    show(same2 >= 0 ? same2 : nowStep(steps));
  };
  const loadRadar = async () => {
    const res = await fetch(API2);
    if (!res.ok) throw new Error(`RainViewer ${res.status}`);
    const next = framesOf(await res.json());
    if (stopped || !next.length || next[next.length - 1].base === shownFrames) return;
    frames = next;
    shownFrames = frames[frames.length - 1].base;
    map.querySelector(".frames").innerHTML = frames.map((f) => `<div class="layer frame">${imgs((t) => `${f.base}/256/${ZOOM}/${t.x}/${t.y}/2/1_1.png`)}</div>`).join("");
    map.querySelectorAll(".frame img").forEach((i) => i.addEventListener("error", () => i.remove()));
  };
  const loadForecast = async () => {
    const next = await loadRain(latitude, longitude, ...size);
    if (!stopped) rain = next;
  };
  const load = async () => {
    await Promise.all([loadRadar, loadForecast].map((f) => f().then(() => {
      if (!stopped) refreshSteps();
    }).catch((err) => console.warn("home-commute-card:", err.message))));
    if (stopped) return;
    const text = !frames.length && !rain ? "Mapa opad\xF3w chwilowo niedost\u0119pna" : !rain ? "Prognoza na mapie chwilowo niedost\u0119pna" : "";
    map.querySelector(".msg").innerHTML = text && `<span>${text}</span>`;
  };
  playIcon();
  load();
  const refresh2 = setInterval(load, REFRESH);
  return () => {
    stopped = true;
    clearInterval(anim);
    clearInterval(refresh2);
  };
}

// www/floorplan/home/commute-card.js
var ICON = { go: "mdi:bike", care: "mdi:bike", no: "mdi:bus", unknown: "mdi:bike" };
var STYLE17 = BASE + RADAR_STYLE + `
  :host { container-type: inline-size; }
  :host([hidden]) { display:none; }
  .box { ${TILE} overflow:hidden; --c: var(--h-muted); }
  .box.go { --c: #2f9e6e; } .box.care { --c: #e0892b; } .box.no { --c: #e05555; }
  .top { display:flex; align-items:center; gap:12px; width:100%; box-sizing:border-box; padding:10px 14px 10px 10px; text-align:left; }
  div.top { cursor:default; }
  .top:focus-visible { outline:2px solid var(--h-accent); outline-offset:-2px; border-radius:22px; }
  .top .dot { width:44px; height:44px; color:var(--c); background: color-mix(in srgb, var(--c) 18%, transparent); }
  .top .dot ha-icon { --mdc-icon-size:25px; }
  .say { flex:1; min-width:0; }
  .say b { display:block; font-weight:600; letter-spacing:-.01em; line-height:1.25; }
  .say span { display:block; font-size:.85em; color:var(--h-muted); line-height:1.3; margin-top:1px; }
  .mini { display:flex; gap:16px; font-size:.82em; }
  .mini span { display:flex; align-items:center; gap:5px; white-space:nowrap; }
  .mini ha-icon { --mdc-icon-size:18px; color:var(--h-muted); }
  .chev { color:var(--h-muted); transition: transform .2s; }
  .open .chev { transform: rotate(180deg); }
  .more { display:none; gap:12px; padding:2px 14px 14px; grid-template-columns:minmax(0,1fr); }
  .open .more { display:grid; }
  .open .mini { display:none; }
  .rides { display:grid; grid-template-columns:repeat(auto-fit, minmax(135px,1fr)); gap:10px; align-content:start; }
  .ride { padding:12px 14px; border-radius:18px; background: var(--home-tile, rgba(127,127,127,.08)); }
  .ride .h { display:flex; justify-content:space-between; gap:6px; font-size:.8em; color:var(--h-muted); }
  .ride .w { display:flex; align-items:center; gap:9px; margin:8px 0 6px; }
  .ride .w ha-icon { --mdc-icon-size:30px; color:var(--h-muted); }
  .ride .w b { font-size:1.35em; font-weight:500; letter-spacing:-.02em; }
  .ride .r { font-size:.88em; font-weight:600; }
  .ride .x { font-size:.76em; color:var(--h-muted); margin-top:2px; }
  .ride.dry { --c:#2f9e6e; } .ride.wet { --c:#e0892b; } .ride.bad { --c:#e05555; }
  .ride .r::before { content:''; display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:7px; background:var(--c); }
  @container (max-width: 620px) { .mini { display:none; } }
  @container (min-width: 760px) { .more.map { grid-template-columns:minmax(0,1fr) minmax(0,2fr); } .map .rides { grid-template-columns:minmax(0,1fr); align-content:stretch; } }
` + COMMUTE_PIGMENT + LEAD_COMMUTE;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-commute-card")) {
  class HomeCommuteCard extends HomeCard {
    static getStubConfig(hass) {
      const w = Object.keys(hass && hass.states || {}).find((id) => id.startsWith("weather."));
      return { entity: w || "weather.home", leave: "8:00", return: "15:30" };
    }
    validate(config) {
      if (!config.entity || !config.entity.startsWith("weather.")) throw new Error("Podaj encj\u0119 weather.* w `entity`");
      const c = { ...DEFAULTS, ...config };
      const [a, b] = [minutesOf(c.leave), minutesOf(c.return)];
      if (a == null || b == null || a >= b) throw new Error('Podaj godziny `leave` i `return`, np. "8:00" i "15:30"');
      if (!Array.isArray(c.days) || !c.days.length) throw new Error("`days` to lista dni: 1 = poniedzia\u0142ek \u2026 0 = niedziela");
    }
    getCardSize() {
      return this.hidden ? 0 : this._open ? 6 : 1;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
    watched() {
      return [this._config.entity];
    }
    get fitPause() {
      return !!(this._config && this._config.compact && this._open && !this.hidden);
    }
    connectedCallback() {
      addLead(this);
      this._tick = setInterval(() => this._hass && this._config && this.update(), 6e4);
      if (this._hass && this.shadowRoot.firstChild) {
        this._subscribe();
        this.update();
      }
    }
    disconnectedCallback() {
      dropLead(this);
      clearInterval(this._tick);
      this._unsubscribe();
      this._stopRadar();
    }
    _unsubscribe() {
      if (this._sub) Promise.resolve(this._sub).then((un) => typeof un === "function" && un()).catch(() => {
      });
      this._sub = null;
    }
    get _store() {
      return `home-commute:${this._config.entity}`;
    }
    _subscribe() {
      if (this._sub || !this._hass.connection || !this.isConnected) return;
      this._sub = this._hass.connection.subscribeMessage((msg) => {
        this._hours = mergeHours(this._hours, msg.forecast);
        try {
          localStorage.setItem(this._store, JSON.stringify(this._hours));
        } catch (err) {
        }
        this.update();
      }, { type: "weather/subscribe_forecast", forecast_type: "hourly", entity_id: this._config.entity }).catch(() => null);
    }
    render() {
      this._unsubscribe();
      this._stopRadar();
      let kept = {};
      try {
        kept = JSON.parse(localStorage.getItem(this._store)) || {};
      } catch (err) {
      }
      this._hours = mergeHours(kept, []);
      const compact = !!this._config.compact;
      this._open = !compact;
      const tag = compact ? "button" : "div";
      this.shadowRoot.innerHTML = `<style>${STYLE17}</style><div class="box">
        <${tag} class="top"><span class="dot"><ha-icon></ha-icon></span><span class="say"><b></b><span></span></span>
          <span class="mini"></span>${compact ? '<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon>' : ""}</${tag}>
        <div class="more"><div class="rides"></div></div></div>`;
      if (compact) this.shadowRoot.querySelector(".top").addEventListener("click", () => {
        this._open = !this._open;
        this.update();
      });
      this._subscribe();
      this.update();
    }
    update() {
      const root = this.shadowRoot;
      const box = root.querySelector(".box");
      if (!box) return;
      const st = this._hass.states[this._config.entity];
      const toKmh = { "m/s": 3.6, mph: 1.609, kn: 1.852, "ft/s": 1.097 }[st && st.attributes.wind_speed_unit] || 1;
      const v = verdict(this._config, this._hours, st, /* @__PURE__ */ new Date(), toKmh);
      this._rides = v ? v.rides.map((r) => +r.start) : [];
      this.hidden = !v || !!this._config.compact && v.level === "unknown";
      if (this.hidden) {
        this._stopRadar();
        return;
      }
      box.className = `box ${v.level}${this._open ? " open" : ""}`;
      root.querySelector(".dot ha-icon").setAttribute("icon", ICON[v.level]);
      root.querySelector(".say b").textContent = v.title;
      root.querySelector(".say span").textContent = v.detail;
      const known = v.rides.filter((r) => r.level !== "unknown");
      const deg = (r) => r.temp == null ? "" : `${Math.round(r.temp)}\xB0`;
      root.querySelector(".mini").innerHTML = known.map((r) => `<span><span class="muted">${clock(r.start)}</span>
        <ha-icon icon="${condition(r.condition)[1]}"></ha-icon>${deg(r)}</span>`).join("");
      root.querySelector(".rides").innerHTML = known.map((r) => `<div class="ride ${r.level}">
        <div class="h"><span>${r.kind === "out" ? "Do pracy" : "Do domu"}</span><span>${clock(r.start)}</span></div>
        <div class="w"><ha-icon icon="${condition(r.condition)[1]}"></ha-icon><b>${deg(r)}</b></div>
        <div class="r">${r.rain >= 0.1 ? `${mm(r.rain)} mm ${r.snow ? "\u015Bniegu" : "deszczu"}` : r.storm ? "Burza" : "Sucho"}</div>
        <div class="x">${escapeHtml([condition(r.condition)[0], r.wind != null && `wiatr ${Math.round(r.wind * toKmh)} km/h`].filter(Boolean).join(" \xB7 "))}</div></div>`).join("");
      const top = root.querySelector("button.top");
      if (top) top.setAttribute("aria-expanded", String(!!this._open));
      this._syncRadar();
    }
    _syncRadar() {
      const more = this.shadowRoot.querySelector(".more");
      const conf = this._hass.config || {};
      const latitude = Number(this._config.latitude ?? conf.latitude);
      const longitude = Number(this._config.longitude ?? conf.longitude);
      const want = this._open && this.isConnected && this._config.radar !== false && Number.isFinite(latitude) && Number.isFinite(longitude);
      if (!want) return this._stopRadar();
      if (this._radar) return void 0;
      more.classList.add("map");
      const el = document.createElement("div");
      el.className = "map-box";
      more.appendChild(el);
      const frame = requestAnimationFrame(() => {
        const stop = startRadar(el, { latitude, longitude, rides: () => this._rides || [] });
        this._radar = () => {
          stop();
          el.remove();
        };
      });
      this._radar = () => {
        cancelAnimationFrame(frame);
        el.remove();
      };
      return void 0;
    }
    _stopRadar() {
      if (this._radar) this._radar();
      this._radar = null;
      const more = this.shadowRoot.querySelector(".more");
      if (more) more.classList.remove("map");
    }
  }
  customElements.define("home-commute-card", HomeCommuteCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-commute-card", name: "Home \u2013 rowerem do pracy", description: "Czy jecha\u0107 rowerem: pogoda w godzinach dojazdu, radar i prognoza opad\xF3w na mapie" });
}

// www/floorplan/home/shortcuts-card.js
init_paint();
var STYLE18 = `${BASE}
  :host([hidden]) { display:none; }
  nav { display:flex; gap:8px; }
  button { ${TILE} position:relative; flex:1 1 0; min-width:0; height:52px; border-radius:18px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; padding:0 4px; transition: transform .12s; }
  button:active { transform:scale(.96); }
  button ha-icon { --mdc-icon-size:21px; color: var(--c); }
  button span { max-width:100%; font-size:.68em; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  button i { position:absolute; top:7px; left:calc(50% + 13px); width:6px; height:6px; border-radius:50%; background: var(--h-accent); }
` + SHORTCUTS_PIGMENT + LEAD_SHORTCUTS;
if (typeof HTMLElement !== "undefined" && !customElements.get("home-shortcuts-card")) {
  class HomeShortcutsCard extends HomeCard {
    static getStubConfig() {
      return {};
    }
    getCardSize() {
      return 1;
    }
    getGridOptions() {
      return { columns: "full" };
    }
    connectedCallback() {
      addLead(this);
      this._timer = setInterval(() => this._config && this._hass && this.update(), 1e3);
      this._resize = () => this._config && this._hass && this.update();
      window.addEventListener("resize", this._resize);
    }
    disconnectedCallback() {
      dropLead(this);
      clearInterval(this._timer);
      window.removeEventListener("resize", this._resize);
    }
    render() {
      this.shadowRoot.addEventListener("click", this._onClick || (this._onClick = (e) => {
        const b = e.target.closest("button");
        if (b) goToRoom(this._rooms[Number(b.dataset.i)]);
      }));
      this.update();
    }
    update() {
      this._rooms = roomList();
      const hide = !this._rooms.length || window.innerWidth >= 768 && window.innerHeight > 480 && !this._config.always;
      if (this.hidden !== hide) {
        this.hidden = hide;
        this.dispatchEvent(new CustomEvent("card-visibility-changed", { detail: { value: !hide }, bubbles: true, composed: true }));
      }
      if (hide) return;
      const html = `<style>${STYLE18}</style><nav aria-label="Pokoje">${this._rooms.map((el, i) => {
        const c = el._config;
        const [deep, tint] = pigmentOf(c.color);
        const lit = ids(c.lights).some((id) => isActive(this._hass.states[id]));
        return `<button data-i="${i}" style="--deep:${escapeHtml(deep)};--tint:${escapeHtml(tint)};--c:${escapeHtml(roomColor(c.color) || "inherit")}" aria-label="${escapeHtml(c.name || "Pok\xF3j")}${lit ? ", \u015Bwieci si\u0119" : ""}">
          <ha-icon icon="${escapeHtml(c.icon || "mdi:door")}"></ha-icon><span>${escapeHtml(c.name || "Pok\xF3j")}</span>${lit ? "<i></i>" : ""}</button>`;
      }).join("")}</nav>`;
      if (html === this._html && this.shadowRoot.querySelector("nav")) return;
      this._html = html;
      paint(this.shadowRoot, html);
    }
  }
  customElements.define("home-shortcuts-card", HomeShortcutsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-shortcuts-card", name: "Home \u2013 skr\xF3ty do pokoi", description: "Ma\u0142e przyciski, kt\xF3re na telefonie przewijaj\u0105 do karty pokoju", preview: false });
}

// www/floorplan/home/shopping-card.js
init_paint();
init_version();

// www/floorplan/home/products.js
var SHELVES = [
  { id: "warzywa", name: "Warzywa", short: "Warzywa", color: "green", icon: "\u{1F966}", items: `
    Pomidory|\u{1F345}|pomidor;Pomidorki koktajlowe|\u{1F345}+\u{1F352}|pomidorki,pomidory kokt,koktajlow;Og\xF3rki|\u{1F952}|ogork;Papryka|\u{1FAD1}|papryk;Cebula|\u{1F9C5}|cebul;Cebula czerwona|\u{1F9C5}+\u{1F534}|cebula czerw,czerwona cebul;Czosnek|\u{1F9C4}|czosn;Ziemniaki|\u{1F954}|ziemniak,kartofl;
    Marchew|\u{1F955}|march;Sa\u0142ata|\u{1F96C}|salat;Rukola|\u{1F957}|rukol,roszponk,mix salat;Szpinak|\u{1F96C}+\u{1F343}|szpinak;Kapusta|\u{1F96C}+\u26AA|kapust;Kapusta peki\u0144ska|\u{1F96C}+\u{1F962}|kapusta pek,pekinsk;Broku\u0142|\u{1F966}|brokul;Kalafior|\u{1F966}+\u26AA|kalafior;Cukinia|\u{1F952}+\u{1F7E2}|cukin;Bak\u0142a\u017Can|\u{1F346}|baklazan;
    Pieczarki|\u{1F344}|pieczar,boczniak;Grzyby le\u015Bne|\u{1F344}+\u{1F332}|grzyb,kurki$,borowik;Kukurydza|\u{1F33D}|kukurydz;Awokado|\u{1F951}|awokad,avocad;Papryczka chili|\u{1F336}\uFE0F|papryczk,chili$,chilli$;Bataty|\u{1F360}|batat;Buraki|\u{1F360}+\u{1F534}|burak,buracz,botwin;Dynia|\u{1F383}|dyni;Groszek|\u{1FADB}|grosz;Fasolka szparagowa|\u{1FADB}+\u{1F7E2}|fasolka szpar,fasolk;
    Por|\u{1F9C5}+\u{1F7E2}|por$,pory$,pora$;Seler|\u{1F96C}+\u{1F7E2}|seler;Pietruszka korze\u0144|\u{1F955}+\u26AA|pietruszk;Rzodkiewka|\u{1F331}+\u{1F534}|rzodkiew;Szparagi|\u{1F331}|szparag;Kalarepa|\u{1F96C}+\u{1F535}|kalarep;Brukselka|\u{1F96C}+\u{1F7E4}|bruksel;Jarmu\u017C|\u{1F33F}+\u{1F96C}|jarmuz;W\u0142oszczyzna|\u{1F955}+\u{1F96C}|wloszczyzn;Kie\u0142ki|\u{1F331}+\u{1F957}|kielk;
    Natka pietruszki|\u{1F33F}|natk,pietruszka nat;Koperek|\u{1F33F}+\u{1F7E2}|koper;Bazylia|\u{1FAB4}|bazyli;Szczypiorek|\u{1F33E}+\u{1F7E2}|szczypior;Kolendra|\u{1F33F}+\u{1F336}\uFE0F|kolendr;Mi\u0119ta|\u{1F343}|miet;Rozmaryn|\u{1F33F}+\u{1F535}|rozmaryn,tymian;Imbir|\u{1FADA}|imbir` },
  { id: "owoce", name: "Owoce", short: "Owoce", color: "pink", icon: "\u{1F353}", items: `
    Jab\u0142ka|\u{1F34E}|jabl;Banany|\u{1F34C}|banan;Cytryny|\u{1F34B}|cytryn;Limonki|\u{1F34B}+\u{1F7E2}|limonk;Pomara\u0144cze|\u{1F34A}|pomarancz;Mandarynki|\u{1F34A}+\u{1F7E0}|mandaryn,klementyn;Grejpfrut|\u{1F34A}+\u{1F534}|grejpfrut,pomel;Gruszki|\u{1F350}|gruszk;
    Winogrona|\u{1F347}|winogron;Truskawki|\u{1F353}|truskawk;Maliny|\u{1F353}+\u{1F534}|malin;Bor\xF3wki|\u{1FAD0}|borow,jagod;Je\u017Cyny|\u{1FAD0}+\u26AB|jezyn;Kiwi|\u{1F95D}|kiwi;Arbuz|\u{1F349}|arbuz;Melon|\u{1F348}|melon;Brzoskwinie|\u{1F351}|brzoskwin;Nektaryny|\u{1F351}+\u{1F534}|nektaryn;
    Morele|\u{1F351}+\u{1F7E0}|morel;\u015Aliwki|\u{1F347}+\u{1F7E3}|sliwk;Wi\u015Bnie|\u{1F352}|wisni;Czere\u015Bnie|\u{1F352}+\u2764\uFE0F|czeresni;Ananas|\u{1F34D}|ananas;Mango|\u{1F96D}|mang;Granat|\u{1F34E}+\u2764\uFE0F|granat;Kokos|\u{1F965}|kokos$,kokosa$;Figi|\u{1F350}+\u{1F7E3}|figi$,figa$;Daktyle|\u{1F334}|daktyl;
    Rodzynki|\u{1F347}+\u{1F7E4}|rodzyn;\u017Burawina|\u{1F352}+\u{1F534}|zurawin;Suszone owoce|\u{1F351}+\u2600\uFE0F|suszon;Rabarbar|\u{1F331}+\u{1F353}|rabarbar;Porzeczki|\u{1F352}+\u26AB|porzeczk,agrest;Owoce na koktajl|\u{1F353}+\u{1F964}|owoce na kok` },
  { id: "pieczywo", name: "Pieczywo", short: "Pieczywo", color: "amber", icon: "\u{1F956}", items: `
    Chleb|\u{1F35E}|chleb;Chleb razowy|\u{1F35E}+\u{1F33E}|chleb raz,chleb zytni,chleb peln,razow;Chleb tostowy|\u{1F35E}+\u{1F525}|chleb tost,tostow;Chleb bez glutenu|\u{1F35E}+\u{1F6AB}|chleb bez,bezglut;Bu\u0142ki|\u{1F956}|bulk,bulecz;Kajzerki|\u{1F96F}+\u26AA|kajzer;Bu\u0142ki do hamburger\xF3w|\u{1F354}|bulki do ham,bulka do ham;Bu\u0142ki do hot dog\xF3w|\u{1F32D}+\u{1F956}|bulki do hot,bulki hot;
    Bagietka|\u{1F956}+\u{1F1EB}\u{1F1F7}|bagiet;Bagietka czosnkowa|\u{1F956}+\u{1F9C4}|bagietka czos;Grahamki|\u{1F956}+\u{1F33E}|graham;Rogale|\u{1F950}|rogal;Croissanty|\u{1F950}+\u{1F9C8}|croissant,krosant;Tortilla|\u{1FAD3}|tortill,wrap;Pita|\u{1F959}|pita$,pity$;Bajgle|\u{1F96F}|bajgl;Ciabatta|\u{1F956}+\u{1FAD2}|ciabat;Cha\u0142ka|\u{1F35E}+\u{1F36F}|chalk;
    Dro\u017Cd\u017C\xF3wki|\u{1F950}+\u{1F353}|drozdzow;P\u0105czki|\u{1F369}|pacz,donut;Precle|\u{1F968}|precl;Pieczywo chrupkie|\u{1F358}+\u{1F33E}|chrupk,wasa$;Bu\u0142ka tarta|\u{1F35E}+\u{1F963}|bulka tart,tarta bul,panier;Grzanki|\u{1F35E}+\u{1F957}|grzank;Podp\u0142omyki|\u{1FAD3}+\u{1F525}|podplom;Muffiny|\u{1F9C1}|muffin,babeczk` },
  { id: "nabial", name: "Nabia\u0142 i jajka", short: "Nabia\u0142", color: "blue", icon: "\u{1F9C0}", items: `
    Mleko|\u{1F95B}|mlek;Mleko bez laktozy|\u{1F95B}+\u{1F6AB}|mleko bez,bez lakt;Mleko owsiane|\u{1F95B}+\u{1F33E}|mleko ows,napoj ows,owsiane mlek;Mleko migda\u0142owe|\u{1F95B}+\u{1F330}|mleko migd,napoj migd;Mleko sojowe|\u{1F95B}+\u{1FAD8}|mleko soj,napoj soj;Jajka|\u{1F95A}|jaj;Mas\u0142o|\u{1F9C8}|masl;Margaryna|\u{1F9C8}+\u{1F33B}|margaryn;Mas\u0142o klarowane|\u{1F9C8}+\u{1F373}|maslo klar,ghee;
    Ser \u017C\xF3\u0142ty|\u{1F9C0}|ser$,sera$,sery$,ser zol,gouda,cheddar;Ser w plastrach|\u{1F9C0}+\u{1F35E}|ser w pl,ser topiony pl;Ser tarty|\u{1F9C0}+\u{1F355}|ser tart,tarty ser;Twar\xF3g|\u{1F9C0}+\u26AA|twarog,ser bial,bialy ser;Mozzarella|\u{1F9C0}+\u{1F345}|mozzarel;Feta|\u{1F9C0}+\u{1FAD2}|feta$,fete$,ser feta,salatkow;Parmezan|\u{1F9C0}+\u{1F35D}|parmez,grana;Camembert|\u{1F9C0}+\u{1F347}|camemb,brie$;Ser kozi|\u{1F9C0}+\u{1F410}|ser koz,kozi ser;Ser ple\u015Bniowy|\u{1F9C0}+\u{1F535}|ser ples,gorgonz,roquef;Halloumi|\u{1F9C0}+\u{1F525}|hallou;Oscypek|\u{1F9C0}+\u{1F411}|oscyp;Ser topiony|\u{1F9C0}+\u{1F4A7}|ser top,topion;Mascarpone|\u{1F963}+\u{1F370}|mascarp,ricott;
    Serek|\u{1F963}+\u{1F9C0}|serek,serk;Serek wiejski|\u{1F963}+\u{1F404}|serek wiej,wiejsk;Serek \u015Bmietankowy|\u{1F963}+\u{1F96F}|serek smiet,serek kan,philadel,almette;Jogurt naturalny|\u{1F963}|jogurt;Jogurt grecki|\u{1F963}+\u{1FAD2}|jogurt gr,grecki jog,skyr;Jogurt owocowy|\u{1F963}+\u{1F353}|jogurt owoc,jogurt trus;Jogurt pitny|\u{1F964}+\u{1F353}|jogurt pit;\u015Amietana|\u{1F95B}+\u{1F944}|smietan;\u015Amietanka 30%|\u{1F95B}+\u{1F370}|smietank,kremowk;
    Kefir|\u{1F95B}+\u{1F499}|kefir;Ma\u015Blanka|\u{1F95B}+\u{1F9C8}|maslank;\u015Amietanka do kawy|\u{1F95B}+\u2615|smietanka do,mleko do kaw;Hummus|\u{1F963}+\u{1FAD8}|humus,hummus;Tofu|\u{1F9CA}+\u{1FAD8}|tofu;Deser mleczny|\u{1F36E}+\u{1F95B}|deser,monte$,danio$;Dro\u017Cd\u017Ce \u015Bwie\u017Ce|\u{1F9C8}+\u{1F35E}|drozdze sw` },
  { id: "mieso", name: "Mi\u0119so i ryby", short: "Mi\u0119so i ryby", color: "red", icon: "\u{1F969}", items: `
    Kurczak|\u{1F357}|kurcz,udka,skrzydelk;Filet z kurczaka|\u{1F357}+\u{1F52A}|filet z kur,pier\u015B z kur,piersi z kur;Kurczak ca\u0142y|\u{1F414}|kurczak cal;Indyk|\u{1F983}|indyk,filet z ind;Mi\u0119so mielone|\u{1F969}+\u{1F35D}|mielon,mies;Wo\u0142owina|\u{1F969}|wolow;Stek|\u{1F969}+\u{1F525}|stek,antrykot;Schab|\u{1F356}|schab;Kark\xF3wka|\u{1F356}+\u{1F525}|karkow;\u017Beberka|\u{1F356}+\u{1F36F}|zeberk;\u0141opatka|\u{1F416}|lopatk,wieprz;Kaczka|\u{1F986}|kacz;W\u0105tr\xF3bka|\u{1F969}+\u{1F9C5}|watrob;
    Szynka|\u{1F953}+\u{1F35E}|szynk,wedlin,pol\u0119dwic,poledwic;Boczek|\u{1F953}|bocz;Salami|\u{1F355}+\u{1F969}|salami;Szynka parme\u0144ska|\u{1F953}+\u{1F348}|szynka parm,prosciut;Par\xF3wki|\u{1F32D}|parow;Kie\u0142basa|\u{1F32D}+\u{1F525}|kielbas;Kabanosy|\u{1F32D}+\u{1F392}|kabanos;Kaszanka|\u{1F32D}+\u26AB|kaszank;Pasztet|\u{1F96B}+\u{1F35E}|pasztet;Hamburgery|\u{1F354}+\u{1F969}|hamburg,burger;
    \u0141oso\u015B|\u{1F363}|losos;Ryby|\u{1F41F}|ryb,pstrag,mintaj;Dorsz|\u{1F41F}+\u26AA|dorsz;Tu\u0144czyk|\u{1F96B}+\u{1F41F}|tuncz;\u015Aledzie|\u{1F41F}+\u{1F9C5}|sledz;Makrela w\u0119dzona|\u{1F41F}+\u{1F525}|makrel,wedzon;Szprotki|\u{1F96B}+\u{1F420}|szprot,sardyn;Krewetki|\u{1F990}|krewet;Owoce morza|\u{1F991}|owoce mor,kalmar,malz;Paluszki krabowe|\u{1F980}|paluszki kr,surimi;\u0141oso\u015B w\u0119dzony|\u{1F363}+\u{1F525}|losos wedz;Kawior|\u{1F944}+\u{1F41F}|kawior` },
  { id: "mrozonki", name: "Mro\u017Conki", short: "Mro\u017Conki", color: "cyan", icon: "\u{1F9CA}", items: `
    Lody|\u{1F368}|lod;Lody na patyku|\u{1F366}|lody na,lody pat;Sorbet|\u{1F367}|sorbet;Pizza mro\u017Cona|\u{1F355}|pizz;Frytki|\u{1F35F}|frytk;Warzywa mro\u017Cone|\u{1F966}+\u{1F9CA}|mrozon,warzywa mroz,warzywa na pat;Szpinak mro\u017Cony|\u{1F96C}+\u{1F9CA}|szpinak mroz;Owoce mro\u017Cone|\u{1F353}+\u{1F9CA}|owoce mroz,mrozone ow,truskawki mroz,mrozone trus;Groszek mro\u017Cony|\u{1FADB}+\u{1F9CA}|groszek mroz;
    Pierogi|\u{1F95F}|pierog,pierozk;Uszka|\u{1F95F}+\u{1F372}|uszka$;Pyzy|\u{1F95F}+\u{1F969}|pyzy,kluski,kopytk;Paluszki rybne|\u{1F41F}+\u{1F9CA}|paluszki ryb;Nuggetsy|\u{1F357}+\u{1F9CA}|nuggets,nagets;Krokiety|\u{1F95F}+\u{1F344}|krokiet;Zapiekanki|\u{1F956}+\u{1F344}|zapiekan;Knedle|\u{1F95F}+\u{1F353}|knedl;Kostki lodu|\u{1F9CA}|kostki lod,lod$;Ciasto francuskie|\u{1F950}+\u{1F9CA}|ciasto fran;Zupa mro\u017Cona|\u{1F372}+\u{1F9CA}|zupa mroz` },
  { id: "spizarnia", name: "Spi\u017Carnia", short: "Spi\u017Carnia", color: "orange", icon: "\u{1F35D}", items: `
    Makaron|\u{1F35D}|makaron;Spaghetti|\u{1F35D}+\u{1F345}|spaghet;Penne|\u{1F35D}+\u{1F7E1}|penne,swider,kokardk;Lasagne|\u{1F35D}+\u{1F9C0}|lasag,lazan;Makaron ry\u017Cowy|\u{1F35C}|makaron ryz,makaron chin,noodle;Zupka instant|\u{1F35C}+\u26A1|zupka,vifon;Ry\u017C|\u{1F35A}|ryz;Ry\u017C basmati|\u{1F35A}+\u{1F35B}|basmat,ryz jasm;Ry\u017C do sushi|\u{1F359}|ryz do sus;Kasza gryczana|\u{1F33E}+\u{1F7E4}|kasz;Kasza jaglana|\u{1F33E}+\u{1F7E1}|kasza jag,jaglan;Kasza j\u0119czmienna|\u{1F33E}|kasza jecz;Kuskus|\u{1F963}+\u{1F33E}|kuskus,bulgur;Komosa ry\u017Cowa|\u{1F33E}+\u{1F534}|komos,quinoa;
    M\u0105ka|\u{1F33E}+\u26AA|maka$,maki$,make$,maka psz;M\u0105ka ziemniaczana|\u{1F954}+\u26AA|maka ziem,skrobi;Cukier|\u{1F9C2}+\u{1F36C}|cukier$,cukru;Cukier puder|\u{1F9C2}+\u2744\uFE0F|cukier pud;Cukier br\u0105zowy|\u{1F9C2}+\u{1F7E4}|cukier br,cukier trzc;Ksylitol|\u{1F9C2}+\u{1F33F}|ksylit,erytry,stewi,slodzik;P\u0142atki owsiane|\u{1F963}+\u{1F33E}|platki ows,owsian;P\u0142atki \u015Bniadaniowe|\u{1F963}+\u{1F33D}|platk,cheerio,nesqui;Musli|\u{1F963}+\u{1F330}|musli,granol;Otr\u0119by|\u{1F33E}+\u{1F944}|otreb;
    Pomidory w puszce|\u{1F96B}+\u{1F345}|pomidory w pusz,krojone pom,pomidory kroj;Passata|\u{1FAD9}+\u{1F345}|passat,przecier;Koncentrat pomidorowy|\u{1F96B}+\u{1F534}|koncentrat;Ciecierzyca|\u{1FAD8}+\u{1F7E1}|ciecierz;Soczewica|\u{1FAD8}+\u{1F7E0}|soczewic;Fasola|\u{1FAD8}|fasol;Fasola w puszce|\u{1F96B}+\u{1FAD8}|fasola w,fasola kons,fasola czerw;Kukurydza w puszce|\u{1F96B}+\u{1F33D}|kukurydza w,kukurydza kons;Groszek w puszce|\u{1F96B}+\u{1FADB}|groszek w,groszek kons;Ananas w puszce|\u{1F96B}+\u{1F34D}|ananas w,ananas kons;Brzoskwinie w puszce|\u{1F96B}+\u{1F351}|brzoskwinie w;
    Og\xF3rki kiszone|\u{1FAD9}+\u{1F952}|ogorki kisz,kiszone ogork;Og\xF3rki konserwowe|\u{1F96B}+\u{1F952}|ogorki kons,korniszon;Kapusta kiszona|\u{1FAD9}+\u{1F96C}|kapusta kisz,kiszona kap;Oliwki|\u{1FAD2}|oliwki;Suszone pomidory|\u{1FAD9}+\u2600\uFE0F|suszone pom;D\u017Cem|\u{1FAD9}+\u{1F353}|dzem,konfitur;Powid\u0142a|\u{1FAD9}+\u{1F347}|powidl;Mi\xF3d|\u{1F36F}|miod;Mas\u0142o orzechowe|\u{1F95C}+\u{1F9C8}|maslo orz;Krem czekoladowy|\u{1FAD9}+\u{1F36B}|nutell,krem czek,krem orz;
    Mleko kokosowe|\u{1F965}+\u{1F95B}|mleko kok,wiorki kok;Bulion|\u{1F372}+\u{1F9CA}|bulion,kostk ros,rosol;Zupa|\u{1F372}|zup;\u017Burek|\u{1F372}+\u{1F95A}|zurek,barszcz;Dro\u017Cd\u017Ce|\u{1F35E}+\u{1FAE7}|drozdz;Proszek do pieczenia|\u{1F9C1}+\u26AA|proszek do piecz,soda oczy;Cukier wanilinowy|\u{1F9C1}+\u{1F33C}|cukier wan,wanili;Kakao do pieczenia|\u{1F9C1}+\u{1F36B}|kakao do pie;\u017Belatyna|\u{1F36E}+\u{1F9CA}|zelatyn;Siemi\u0119 lniane|\u{1F33E}+\u{1F331}|siemi;S\u0142onecznik|\u{1F33B}|slonecznik;Pestki dyni|\u{1F383}+\u{1F330}|pestk;Chia|\u{1F944}+\u26AB|chia` },
  { id: "sosy", name: "Przyprawy i sosy", short: "Przyprawy", color: "brown", icon: "\u{1F9C2}", items: `
    S\xF3l|\u{1F9C2}|sol$,soli$;Pieprz|\u{1F9C2}+\u26AB|pieprz;Papryka s\u0142odka|\u{1F9C2}+\u{1F336}\uFE0F|papryka slod,papryka miel,papryka wedz,papryka ostra;Oregano|\u{1F33F}+\u{1F355}|oregan,ziola;Cynamon|\u{1F365}|cynamon;Kurkuma|\u{1F9C2}+\u{1F7E1}|kurkum;Curry|\u{1F35B}|curry;Czosnek granulowany|\u{1F9C4}+\u{1F9C2}|czosnek gran;Li\u015B\u0107 laurowy|\u{1F343}+\u{1F372}|lisc,ziele ang;Kminek|\u{1F9C2}+\u{1F33E}|kmin;Przyprawa do kurczaka|\u{1F9C2}+\u{1F357}|przypraw;Bazylia suszona|\u{1F33F}+\u{1F9C2}|bazylia sus;Ga\u0142ka muszkato\u0142owa|\u{1F330}+\u{1F9C2}|galk;
    Olej|\u{1F33B}+\u{1F4A7}|olej;Oliwa|\u{1FAD2}+\u{1F4A7}|oliw;Olej kokosowy|\u{1F965}+\u{1F4A7}|olej kok;Ocet|\u{1FAD9}+\u{1F4A7}|ocet,octu$;Ocet balsamiczny|\u{1F347}+\u{1F4A7}|balsamicz,ocet bal;Ketchup|\u{1F345}+\u{1F35F}|keczup,ketchup;Musztarda|\u{1F32D}+\u{1F7E1}|musztard;Majonez|\u{1F95A}+\u{1FAD9}|majonez;Sos sojowy|\u{1F376}|sos$,sosu$,sos soj;Sos pomidorowy|\u{1FAD9}+\u{1F35D}|sos pom,sos do spag;Pesto|\u{1FAD9}+\u{1F33F}|pesto;Sos BBQ|\u{1F356}+\u{1FAD9}|sos bar,sos bbq;Sos czosnkowy|\u{1F9C4}+\u{1F963}|sos czos;Sos ostry|\u{1F336}\uFE0F+\u{1F525}|sos ostr,tabasco,sriracha;Chrzan|\u{1FAD9}+\u26AA|chrzan;\u0106wik\u0142a|\u{1FAD9}+\u{1F360}|cwikl;Sos s\u0142odko-kwa\u015Bny|\u{1F34D}+\u{1F963}|sos slod;Syrop klonowy|\u{1F95E}+\u{1F341}|syrop klon;Tahini|\u{1FAD9}+\u{1F33E}|tahin` },
  { id: "slodycze", name: "S\u0142odycze i przek\u0105ski", short: "S\u0142odycze", color: "purple", icon: "\u{1F36B}", items: `
    Czekolada|\u{1F36B}|czekolad;Czekolada gorzka|\u{1F36B}+\u26AB|czekolada gor,gorzka cz;Ciastka|\u{1F36A}|ciastk;Herbatniki|\u{1F36A}+\u{1FAD6}|herbatnik;Biszkopty|\u{1F36A}+\u{1F7E1}|biszkopt;Pierniki|\u{1F36A}+\u{1F384}|piernik;Ciasto|\u{1F370}|ciasto$,ciasta$;Tort|\u{1F382}|tort;Szarlotka|\u{1F967}|szarlot;Babeczki|\u{1F9C1}+\u{1F353}|babeczk;Batoniki|\u{1F36B}+\u{1F95C}|baton;Cukierki|\u{1F36C}|cukierk;\u017Belki|\u{1F43B}+\u{1F36C}|zelk;Lizaki|\u{1F36D}|lizak;Guma do \u017Cucia|\u{1F36C}+\u{1F33F}|gum;Mi\u0119t\xF3wki|\u{1F36C}+\u2744\uFE0F|mietowk,tictac;
    Chipsy|\u{1F954}+\u{1F953}|chips,czips;Nachos|\u{1F32E}|nachos;Popcorn|\u{1F37F}|popcorn;Paluszki|\u{1F968}+\u{1F9C2}|paluszk;Chrupki kukurydziane|\u{1F33D}+\u{1F968}|chrupki kuk,chrupki;Krakersy|\u{1F358}|krakers;Wafle ry\u017Cowe|\u{1F358}+\u{1F35A}|wafle ryz;Wafelki|\u{1F9C7}|wafel,wafl;Orzechy w\u0142oskie|\u{1F330}|orzech,orzesz;Orzeszki ziemne|\u{1F95C}|orzeszki,orzechy ziem,fistasz;Migda\u0142y|\u{1F330}+\u{1F7E4}|migdal;Nerkowce|\u{1F95C}+\u{1F7E1}|nerkow;Pistacje|\u{1F95C}+\u{1F7E2}|pistacj;Mieszanka studencka|\u{1F95C}+\u{1F347}|mieszank,bakal;
    Budy\u0144|\u{1F36E}|budyn;Kisiel|\u{1F36E}+\u{1F353}|kisiel;Galaretka|\u{1F36E}+\u{1F534}|galaret;Pianki marshmallow|\u{1F361}|piank,marshmal;Cha\u0142wa|\u{1F36B}+\u{1F33E}|chalw;Baton proteinowy|\u{1F36B}+\u{1F4AA}|baton prot,proteinow;Bita \u015Bmietana|\u{1F366}+\u{1F353}|bita sm;Rurki do lod\xF3w|\u{1F366}+\u{1F9C7}|rurki,wafle do lod` },
  { id: "napoje", name: "Napoje", short: "Napoje", color: "indigo", icon: "\u{1F9C3}", items: `
    Woda niegazowana|\u{1F4A7}|wod;Woda gazowana|\u{1F4A7}+\u{1FAE7}|woda gaz;Woda smakowa|\u{1F4A7}+\u{1F34B}|woda smak;Sok pomara\u0144czowy|\u{1F9C3}+\u{1F34A}|sok$,soki$,soku$,sok pom;Sok jab\u0142kowy|\u{1F9C3}+\u{1F34E}|sok jab;Sok pomidorowy|\u{1F9C3}+\u{1F345}|sok pomid;Sok wieloowocowy|\u{1F9C3}|sok wiel,nektar,multiwit;Sok marchwiowy|\u{1F9C3}+\u{1F955}|sok march,kubus;Kompot|\u{1F379}|kompot;Smoothie|\u{1F964}+\u{1FAD0}|smooth;
    Cola|\u{1F964}|cola$,cole$,coca,pepsi;Cola zero|\u{1F964}+\u26AB|cola zer,cola light,pepsi max;Fanta|\u{1F964}+\u{1F34A}|fant,oranzad;Sprite|\u{1F964}+\u{1F34B}|sprit,7up;Lemoniada|\u{1F34B}+\u{1F9CA}|lemoniad,napoj;Ice tea|\u{1F379}+\u{1F9CA}|ice tea,mrozona herb;Tonik|\u{1F964}+\u{1FAE7}|tonik;Energetyk|\u{1F964}+\u26A1|energet,red bull,monster;Izotonik|\u{1F964}+\u{1F4AA}|izoton;
    Kawa ziarnista|\u2615+\u{1FAD8}|kawa$,kawy$,kawe$,kawa ziar;Kawa mielona|\u2615+\u{1F7E4}|kawa miel;Kawa rozpuszczalna|\u2615|kawa rozp,inka$;Kapsu\u0142ki do kawy|\u2615+\u{1F48A}|kapsulki do kaw,kapsulki kaw;Herbata czarna|\u{1FAD6}|herbat;Herbata zielona|\u{1F375}|herbata ziel,zielona herb,matcha;Herbata owocowa|\u{1FAD6}+\u{1F353}|herbata owoc;Herbata mi\u0119towa|\u{1FAD6}+\u{1F33F}|herbata miet,rumian,ziolowa;Kakao|\u{1F36B}+\u{1F95B}|kakao;Syrop owocowy|\u{1F379}+\u{1F353}|syrop,sok mal` },
  { id: "alkohol", name: "Alkohol", short: "Alkohol", color: "red", icon: "\u{1F377}", items: `
    Piwo|\u{1F37A}|piw;Piwo bezalkoholowe|\u{1F37A}+\u{1F6AB}|piwo bez,piwo 0;Wino czerwone|\u{1F377}|win;Wino bia\u0142e|\u{1F37E}+\u{1F347}|wino bial,biale win;Prosecco|\u{1F942}|prosec;Szampan|\u{1F37E}|szampan;W\xF3dka|\u{1F378}|wodka$,wodki$,wodke$;Whisky|\u{1F943}|whisk,bourbon,rum$;Gin|\u{1F378}+\u{1F34B}|gin$;Aperol|\u{1F379}+\u{1F34A}|aperol;Likier|\u{1F943}+\u{1F352}|likier,nalewk;Cydr|\u{1F37A}+\u{1F34E}|cydr` },
  { id: "chemia", name: "Dom i chemia", short: "Dom", color: "teal", icon: "\u{1F9FD}", items: `
    Papier toaletowy|\u{1F9FB}|papier toal,papier$;R\u0119czniki papierowe|\u{1F9FB}+\u{1F9FD}|reczniki pap,recznik;P\u0142yn do naczy\u0144|\u{1F9F4}+\u{1F37D}\uFE0F|plyn do nacz,plyn$,ludwik,fairy;Tabletki do zmywarki|\u{1F9FC}+\u{1F37D}\uFE0F|tabletki do zm,do zmyw,kapsulki do zmyw;S\xF3l do zmywarki|\u{1F9C2}+\u{1F37D}\uFE0F|sol do zmyw;Nab\u0142yszczacz|\u2728+\u{1F37D}\uFE0F|nablyszcz;G\u0105bki|\u{1F9FD}|gabk,zmywak;\u015Aciereczki|\u{1F9FD}+\u{1F535}|scierecz,mikrofibr;
    P\u0142yn do prania|\u{1F9FA}+\u{1F4A7}|plyn do pran,zel do pran;Proszek do prania|\u{1F9FA}|proszek,do pran;Kapsu\u0142ki do prania|\u{1F9FA}+\u{1F48A}|kapsulki do pran;P\u0142yn do p\u0142ukania|\u{1F9FA}+\u{1F338}|plyn do pluk,plukan;Odplamiacz|\u{1F455}+\u2728|odplam,vanish;Wybielacz|\u{1F455}+\u26AA|wybiel;Chusteczki do prania|\u{1F455}+\u{1F9FB}|chusteczki do pran;
    P\u0142yn do pod\u0142\xF3g|\u{1FAA3}|plyn do podl;P\u0142yn do WC|\u{1F6BD}|plyn do wc,domestos;Kostki do WC|\u{1F6BD}+\u{1F338}|kostki do wc,kostka do wc;P\u0142yn do szyb|\u{1FA9F}|plyn do szyb;P\u0142yn uniwersalny|\u{1F9F4}+\u2728|plyn uniw,ajax,cif$;Odkamieniacz|\u{1F4A7}+\u26AA|odkam;Udra\u017Cniacz|\u{1FAA0}|udrozn,udrazn,kret$;Worki na \u015Bmieci|\u{1F5D1}\uFE0F|work;Folia aluminiowa|\u{1F37D}\uFE0F+\u2728|foli;Papier do pieczenia|\u{1F4DC}|papier do piecz;Woreczki \u015Bniadaniowe|\u{1F6CD}\uFE0F+\u{1F96A}|woreczk,torebki sn;Folia spo\u017Cywcza|\u{1F37D}\uFE0F+\u{1F4A7}|folia spoz;
    Serwetki|\u{1F9FB}+\u{1F338}|serwet;R\u0119kawiczki gumowe|\u{1F9E4}|rekawicz;Mop|\u{1F9F9}+\u{1F4A7}|mop;Miot\u0142a|\u{1F9F9}|miotl,szczotka do zam;Baterie|\u{1F50B}|bateri;\u017Bar\xF3wki|\u{1F4A1}|zarow;\u015Awieczki|\u{1F56F}\uFE0F|swiec;Zapa\u0142ki|\u{1F525}|zapalk,zapalnicz,rozpalk;Od\u015Bwie\u017Cacz powietrza|\u{1F338}+\u{1F4A8}|odswiez;\u015Arodek na owady|\u{1F99F}|srodek na,na koma,na mrowk;
    Kwiaty|\u{1F490}|kwiat;Ziemia do kwiat\xF3w|\u{1FAB4}+\u{1F7E4}|ziemia;Naw\xF3z|\u{1FAB4}+\u{1F4A7}|nawoz,odzywka do kw;Doniczka|\u{1FAB4}+\u26AA|donic;Ta\u015Bma klej\u0105ca|\u{1F4E6}|tasm;Klej|\u{1F9F4}+\u{1F4E6}|klej;D\u0142ugopisy|\u{1F58A}\uFE0F|dlugop,zeszyt;Prezent|\u{1F381}|prezent,papier ozd;Kartka|\u{1F48C}|kartk;Torba na zakupy|\u{1F6CD}\uFE0F|torb,siatk;W\u0119giel do grilla|\u{1F525}+\u{1F356}|wegiel,brykiet` },
  { id: "higiena", name: "Higiena i apteka", short: "Higiena", color: "cyan", icon: "\u{1F9F4}", items: `
    Myd\u0142o|\u{1F9FC}|mydl;Myd\u0142o w p\u0142ynie|\u{1F9FC}+\u{1F4A7}|mydlo w;Szampon|\u{1F9F4}+\u{1FAE7}|szampon;Od\u017Cywka do w\u0142os\xF3w|\u{1F9F4}+\u{1F486}|odzywk,maska do wl;\u017Bel pod prysznic|\u{1F6BF}|zel$,zel pod;P\u0142yn do k\u0105pieli|\u{1F6C1}|plyn do kap,sol do kap;Dezodorant|\u{1F9F4}+\u{1F4A8}|dezodor,antyperspir;Krem do r\u0105k|\u{1F9F4}+\u{1F450}|krem do rak;Krem do twarzy|\u{1F9F4}+\u{1F338}|krem$,kremu$,krem do tw;Balsam do cia\u0142a|\u{1F9F4}+\u{1F33F}|balsam;Krem z filtrem|\u{1F9F4}+\u2600\uFE0F|krem z fil,krem do op,filtr uv;
    Pasta do z\u0119b\xF3w|\u{1FAA5}+\u{1F9F4}|pasta do zeb;Szczoteczka|\u{1FAA5}|szczotecz;Ni\u0107 dentystyczna|\u{1F9B7}|nic dent,nitk;P\u0142yn do ust|\u{1F9B7}+\u{1F4A7}|plyn do ust,plyn do plukania u;Chusteczki|\u{1F927}|chustecz;Maszynki do golenia|\u{1FA92}|maszynk,zyletk;Pianka do golenia|\u{1FA92}+\u{1FAE7}|pianka do gol;Waciki|\u2601\uFE0F|wacik,platki kos,wata$;Patyczki do uszu|\u{1F442}|patycz;Podpaski|\u{1FA77}|podpas,wkladk;Tampony|\u{1FA77}+\u{1F4A7}|tampon;
    Plastry|\u{1FA79}|plast;Tabletki przeciwb\xF3lowe|\u{1F48A}|leki$,lek$,ibuprom,apap,paracet,nurofen,przeciwbol;Witamina C|\u{1F48A}+\u{1F34A}|witamin;Witamina D|\u{1F48A}+\u2600\uFE0F|witamina d;Magnez|\u{1F48A}+\u{1F4AA}|magnez;Syrop na kaszel|\u{1F944}+\u{1F927}|syrop na;Tabletki na gard\u0142o|\u{1F48A}+\u2744\uFE0F|tabletki na g,na gardl;Krople do nosa|\u{1F443}|krople;\u017Bel do dezynfekcji|\u{1F9F4}+\u{1F6E1}\uFE0F|dezynf;Termometr|\u{1F321}\uFE0F|termometr;Lakier do w\u0142os\xF3w|\u{1F487}|lakier do wl;Farba do w\u0142os\xF3w|\u{1F487}+\u{1F3A8}|farba do wl;Zmywacz do paznokci|\u{1F485}|zmywacz,lakier do paz;P\u0142yn micelarny|\u{1F9F4}+\u{1F441}\uFE0F|micelar,demakij;Banda\u017C|\u{1FA79}+\u26AA|bandaz,gaza$` },
  { id: "dziecko", name: "Dziecko", short: "Dziecko", color: "amber", icon: "\u{1F9F8}", items: `
    Pieluchy|\u{1F476}|pieluch,pampers;Chusteczki nawil\u017Cane|\u{1F9FB}+\u{1F476}|chusteczki naw,nawilzan;Mleko modyfikowane|\u{1F37C}|mleko mod,bebilon,bebiko,nan$;Kaszka|\u{1F963}+\u{1F476}|kaszk;Mus owocowy|\u{1F34E}+\u{1F476}|mus$,musy$,mus ow,tubk;Obiadek w s\u0142oiczku|\u{1FAD9}+\u{1F476}|sloicz,obiadek;Chrupki dla dzieci|\u{1F33D}+\u{1F476}|chrupki dla;Soczek|\u{1F9C3}+\u{1F476}|soczk,soczek;Butelka|\u{1F37C}+\u{1F4A7}|butelk;Smoczek|\u{1F476}+\u2764\uFE0F|smocz;
    Krem na odparzenia|\u{1F9F4}+\u{1F476}|sudocrem,odparz,krem na odp;P\u0142yn do k\u0105pieli dla dzieci|\u{1F6C1}+\u{1F476}|plyn do kapieli dla;Szampon dla dzieci|\u{1FAE7}+\u{1F476}|szampon dla;Kredki|\u{1F58D}\uFE0F|kredk,flamast;Plastelina|\u{1F3A8}|plastel,farbk;Zabawka|\u{1F9F8}|zabawk;Ba\u0144ki mydlane|\u{1FAE7}|bank;Balony|\u{1F388}|balon;Naklejki|\u2B50|naklej` },
  { id: "zwierzaki", name: "Zwierzaki", short: "Zwierzaki", color: "brown", icon: "\u{1F43E}", items: `
    Karma dla kota|\u{1F408}|karma,karmy$,karme$,dla kota,saszetk;Karma mokra dla kota|\u{1F96B}+\u{1F408}|mokra dla k;\u017Bwirek|\u{1F408}+\u26AA|zwir;Przysmaki dla kota|\u{1F408}+\u{1F41F}|przysmaki dla k;Karma dla psa|\u{1F415}|dla psa,karma dla p;Karma mokra dla psa|\u{1F96B}+\u{1F415}|mokra dla p;Przysmaki dla psa|\u{1F9B4}|przysmak;Woreczki na psie kupy|\u{1F415}+\u{1F5D1}\uFE0F|woreczki na p,worki dla p;
    Karma dla ryb|\u{1F420}|dla ryb;Karma dla ptak\xF3w|\u{1F426}|dla ptak,slonina;Karma dla kr\xF3lika|\u{1F407}|dla krol,dla chom,sian;Zabawka dla kota|\u{1F9F6}|zabawka dla` },
  { id: "inne", name: "Inne", short: "Inne", color: "grey", icon: "\u{1F6D2}", items: `` }
];
var norm = (s) => String(s || "").toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9%]+/g, " ").trim();
var PRODUCTS = SHELVES.flatMap((shelf) => shelf.items.split(";").map((s) => s.trim()).filter(Boolean).map((line) => {
  const [name, icon, stems] = line.split("|");
  return { name, icon, shelf: shelf.id, key: norm(name), stems: (stems || norm(name)).split(",").map((s) => s.endsWith("$") ? `${norm(s)}$` : norm(s)) };
}));
var shelfOf = (id) => SHELVES.find((s) => s.id === id) || SHELVES[SHELVES.length - 1];
var RECENT_ICON = "\u{1F552}";
var SHEET = [.../* @__PURE__ */ new Set([RECENT_ICON, ...SHELVES.map((s) => s.icon), ...PRODUCTS.flatMap((p) => p.icon.split("+"))])];
var SHEET_COLS = 16;
var BY_KEY = new Map(PRODUCTS.map((p) => [p.key, p]));
function recognise(text) {
  const key = norm(text);
  if (BY_KEY.has(key)) return BY_KEY.get(key);
  const padded = ` ${key} `;
  let best = null;
  let at = Infinity;
  let length = 0;
  for (const p of PRODUCTS) {
    for (const stem of p.stems) {
      const whole = stem.endsWith("$");
      const s = whole ? stem.slice(0, -1) : stem;
      const i = padded.indexOf(whole ? ` ${s} ` : ` ${s}`);
      if (i >= 0 && (i < at || i === at && s.length > length)) {
        best = p;
        at = i;
        length = s.length;
      }
    }
  }
  return best;
}
function parseItem(text) {
  const s = String(text || "").trim().replace(/\s+/g, " ");
  const end = s.match(/^(.*\S)\s*[x×*]\s?(\d{1,2})$/i) || s.match(/^(.*\S)\s*\((\d{1,2})\)$/);
  if (end && Number(end[2]) > 0) return { name: end[1], qty: Number(end[2]) };
  const start = s.match(/^(\d{1,2})\s?[x×*]\s*(\D.*)$/i) || s.match(/^(\d{1,2})\s+(?!(?:k?g|dag|deka|m?l|litr\w*|szt\w*|op\w*|cm|m|%)\.?(?:\s|$))(\D.*)$/i);
  if (start && Number(start[1]) > 0) return { name: start[2], qty: Number(start[1]) };
  return { name: s, qty: 1 };
}
var formatItem = (name, qty) => qty > 1 ? `${name} \xD7${qty}` : name;
var capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function parseInput(text) {
  return String(text || "").replace(/(\d),(?=\d)/g, "$1").split(/[\n;,]/).map((s) => s.replace(/\u0001/g, ",")).map((s) => s.trim()).filter(Boolean).map((s) => {
    const { name, qty } = parseItem(s);
    const p = qty > 1 && !name.includes(" ") ? recognise(name) : null;
    return { name: p && norm(name).startsWith(p.stems[0].replace("$", "")) ? p.name : capital(name), qty };
  });
}
var rank = (h, now) => h ? Math.sqrt(h.n || 1) / (1 + Math.max(0, now - (h.t || 0)) / (14 * 864e5)) : 0;
function suggest(text, history2 = {}, now = Date.now(), limit = 12) {
  const q = norm(parseItem(text).name);
  if (!q) return [];
  const seen = /* @__PURE__ */ new Map();
  for (const h of Object.values(history2)) seen.set(norm(h.name), { name: h.name, h });
  for (const p of PRODUCTS) seen.set(p.key, { ...seen.get(p.key), name: (seen.get(p.key) || p).name, p });
  const out = [];
  for (const [key, c] of seen) {
    const at = key.startsWith(q) ? 3 : ` ${key}`.includes(` ${q}`) ? 2 : c.p && c.p.stems.some((s) => s.startsWith(q)) ? 1 : 0;
    if (at) out.push({ name: c.name, score: at + Math.min(1.5, rank(c.h, now)) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit).map((c) => c.name);
}
var BASICS = ["Chleb", "Mleko", "Jajka", "Mas\u0142o", "Pomidory", "Banany", "Ser \u017C\xF3\u0142ty", "Kurczak", "Makaron", "Woda niegazowana", "Papier toaletowy", "Kawa ziarnista"];
function recent(history2 = {}, now = Date.now(), limit = 16) {
  const own = Object.values(history2).sort((a, b) => rank(b, now) - rank(a, now)).map((h) => h.name);
  const keys = new Set(own.map(norm));
  const kinds = new Set(own.map(recognise));
  return [...own, ...BASICS.filter((n3) => !keys.has(norm(n3)) && !kinds.has(recognise(n3)))].slice(0, Math.max(limit, 0));
}

// www/floorplan/home/shopping-card.js
var STORE2 = "home_shopping";
var LIST = "home_shopping_list:";
var DONE = "completed";
var OPEN = "needs_action";
function merged(server, pending2) {
  const out = server.filter((i) => !(pending2.get(i.uid) || {}).removed).map((i) => ({ ...i, ...(pending2.get(i.uid) || {}).patch }));
  for (const [key, p] of pending2) if (p.created && !p.removed) out.push({ uid: key, ...p.patch });
  return out;
}
function settle2(server, pending2) {
  const unsent = [];
  for (const [key, p] of [...pending2]) {
    if (p.created) {
      const at = p.sent && server.find((i) => i.summary === p.sent && !p.known.has(i.uid));
      if (!at) continue;
      pending2.delete(key);
      clearTimeout(p.timer);
      if (p.removed || Object.entries(p.patch).some(([k, v]) => at[k] !== v)) {
        pending2.set(at.uid, { patch: p.patch, removed: p.removed });
        unsent.push(at.uid);
      }
    } else if (!p.timer) {
      const at = server.find((i) => i.uid === key);
      if (!at || !p.removed && Object.entries(p.patch).every(([k, v]) => at[k] === v)) pending2.delete(key);
    }
  }
  return unsent;
}
var STYLE19 = `${BASE}
  input, button { font-family:inherit; }
  .wrap { container: shopping / inline-size; }
  .wrap[data-view="shop"] .listpage, .wrap[data-view="list"] .shop { display:none; }
  /* the shop: as tall as the screen, the shelves and the goods scroll on their own */
  .shop { display:flex; flex-direction:column; gap:10px; min-height:420px; height: calc(100vh - 104px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
    height: calc(100svh - 104px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)); }
  .bar { flex:none; display:flex; gap:8px; }
  .find { ${TILE} flex:1; min-width:0; display:flex; align-items:center; gap:10px; height:54px; box-sizing:border-box; padding:0 8px 0 16px; border-radius:18px; }
  .find:focus-within { box-shadow:inset 0 0 0 2px var(--h-accent); }
  .find input { flex:1; min-width:0; height:100%; border:0; outline:0; background:none; color:inherit; font-size:max(16px, 1em); font-weight:500; text-overflow:ellipsis; }
  .find input::placeholder { color: var(--h-muted); opacity:1; font-weight:400; }
  .find input::-webkit-search-cancel-button { display:none; }
  .find button { height:38px; border-radius:12px; padding:0 14px; font-size:.84em; font-weight:700; background: var(--h-accent); color: var(--h-on-accent); }
  .tolist { flex:none; display:flex; align-items:center; gap:8px; height:54px; padding:0 8px 0 14px; border-radius:18px; font-size:.9em; font-weight:700; background: var(--h-accent); color: var(--h-on-accent); transition: transform .12s; }
  .tolist:active { transform:scale(.96); }
  .tolist ha-icon { --mdc-icon-size:21px; }
  .tolist span { min-width:30px; height:38px; box-sizing:border-box; padding:0 8px; border-radius:12px; line-height:38px; text-align:center; background: rgba(0,0,0,.16); }
  .body { flex:1; min-height:0; display:flex; gap:10px; }
  .rail, .goods { overflow-y:auto; overscroll-behavior:contain; scrollbar-width:none; }
  .rail::-webkit-scrollbar, .goods::-webkit-scrollbar { display:none; }
  .rail { ${TILE} flex:none; width:84px; box-sizing:border-box; display:flex; flex-direction:column; gap:2px; padding:6px; border-radius:22px; }
  .rail button { position:relative; flex:none; min-height:66px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; padding:6px 2px; border-radius:16px; font-size:.64em; line-height:1.1; font-weight:600; text-align:center; color: var(--h-muted); }
  .rail button > span:not(.pic) { max-width:100%; overflow-wrap:anywhere; }
  .rail .pic { --s:32px; }
  .rail button[aria-pressed="true"] { background: var(--tint); color:#101715; }
  .rail i { position:absolute; top:4px; right:8px; min-width:18px; height:18px; box-sizing:border-box; padding:0 4px; border-radius:9px; font-style:normal; font-size:1em; line-height:18px; font-weight:700; background: var(--h-accent); color: var(--h-on-accent); }
  .side { ${TILE} flex:1; min-width:0; box-sizing:border-box; display:flex; flex-direction:column; border-radius:22px; overflow:hidden; }
  .side h2 { flex:none; display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin:0; padding:14px 16px 10px; font-size:1.1em; font-weight:650; letter-spacing:-.015em; }
  .side h2 span { flex:none; font-size:.68em; font-weight:500; letter-spacing:0; color: var(--h-muted); }
  .goods { flex:1; min-height:0; display:grid; grid-template-columns:repeat(auto-fill, minmax(78px, 1fr)); grid-auto-rows:max-content; gap:8px; padding:0 10px 12px; }
  .good { position:relative; height:112px; border-radius:18px; background: var(--home-tile, rgba(127,127,127,.1)); transition: background-color .15s, transform .12s; }
  .good:has(.add:active) { transform:scale(.95); }
  .good .add { width:100%; height:100%; box-sizing:border-box; display:flex; flex-direction:column; align-items:center; gap:5px; padding:14px 5px 6px; border-radius:18px; }
  .good .pic { --s:48px; }
  .good b { max-width:100%; font-size:.72em; line-height:1.15; font-weight:600; text-align:center; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:break-word; hyphens:auto; }
  .good .n { position:absolute; top:5px; right:5px; min-width:22px; height:22px; box-sizing:border-box; padding:0 5px; border-radius:11px; font-size:.7em; line-height:22px; font-weight:700; text-align:center; color: var(--h-muted); background: rgba(127,127,127,.18); }
  .good.in { background: var(--tint); color:#101715; }
  .good.in .n { background:#101715; color:#fff; }
  .good.first { box-shadow:inset 0 0 0 2px var(--h-accent); }
  .good .sub { position:absolute; top:0; left:0; width:38px; height:38px; display:flex; align-items:flex-start; justify-content:flex-start; padding:5px; }
  .good .sub ha-icon { --mdc-icon-size:14px; width:22px; height:22px; align-items:center; justify-content:center; border-radius:11px; background: rgba(16,23,21,.14); }
  /* the list: a page of its own */
  .top { display:flex; align-items:center; gap:12px; padding:2px 4px 0; }
  .top > div:not(.ring) { flex:1; min-width:0; }
  .back { flex:none; width:46px; height:46px; border-radius:16px; display:flex; align-items:center; justify-content:center; background: var(--ha-card-background, var(--card-background-color, rgba(127,127,127,.12))); }
  h1 { margin:0; font-size:1.6em; line-height:1.05; letter-spacing:-.03em; font-weight:700; }
  .top small { display:block; margin-top:4px; font-size:.82em; color: var(--h-muted); }
  .ring { flex:none; width:52px; height:52px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:.76em; font-weight:700;
    background: radial-gradient(closest-side, var(--ring-in, var(--card-background-color, #fff)) 79%, transparent 80%), conic-gradient(var(--h-accent) calc(var(--p) * 1%), rgba(127,127,127,.22) 0); }
  .more { display:flex; align-items:center; justify-content:center; gap:8px; width:100%; height:52px; margin-top:0; border-radius:18px; font-size:.9em; font-weight:600; background: var(--home-tile, rgba(127,127,127,.12)); }
  /* a wide screen shows both */
  @container shopping (min-width: 860px) {
    .both { display:grid; grid-template-columns:minmax(0,1fr) 400px; gap:22px; align-items:start; }
    .both > .shop.shop { display:flex; } .both > .listpage.listpage { display:block; }
    .tolist, .back, .more { display:none !important; }
    .rail { width:104px; } .rail button { font-size:.7em; }
    .goods { grid-template-columns:repeat(auto-fill, minmax(96px, 1fr)); }
  }
  .pic { flex:none; display:block; width:var(--s); height:var(--s); font-size:calc(var(--s) * .8); line-height:var(--s); text-align:center; background-repeat:no-repeat; background-size:calc(var(--s) * ${SHEET_COLS}) auto; position:relative; }
  .pic .corner { width:54%; height:54%; font-size:.54em; line-height:1.3; background-size:${SHEET_COLS * 100}% auto; position:absolute; right:-10%; bottom:-6%; filter: drop-shadow(0 1px 1px rgba(0,0,0,.35)); }
  .list { columns:310px; column-gap:14px; margin-top:14px; }
  .group { ${TILE} break-inside:avoid; margin:0 0 14px; padding:14px 8px 8px; overflow:hidden; }
  .group h2 { display:flex; align-items:center; justify-content:space-between; margin:0; padding:0 8px 8px; font-size:.86em; font-weight:600; color: color-mix(in srgb, var(--c, currentColor) 45%, var(--h-text)); }
  .group h2 span { opacity:.8; font-weight:500; }
  .item { display:flex; align-items:center; gap:4px; min-height:60px; border-radius:16px; }
  .item .tick { flex:1; min-width:0; display:flex; align-items:center; gap:12px; padding:6px; text-align:left; align-self:stretch; border-radius:16px; }
  .item .plate { flex:none; width:48px; height:48px; border-radius:14px; display:flex; align-items:center; justify-content:center; background: var(--plate, rgba(127,127,127,.12)); }
  .item .pic { --s:36px; }
  .item b { min-width:0; font-size:.98em; font-weight:600; line-height:1.2; overflow-wrap:anywhere; }
  .qty { flex:none; display:flex; align-items:center; }
  .qty button { width:38px; height:44px; display:flex; align-items:center; justify-content:center; border-radius:12px; opacity:.85; }
  .qty button:hover { background: rgba(127,127,127,.16); }
  .qty span { min-width:20px; text-align:center; font-weight:700; font-size:.94em; }
  .where { flex:none; height:36px; padding:0 12px; border-radius:12px; font-size:.76em; font-weight:600; background: rgba(127,127,127,.18); }
  .pick { display:flex; flex-wrap:wrap; gap:6px; padding:2px 6px 10px; }
  .pick button { height:38px; display:flex; align-items:center; gap:6px; padding:0 12px 0 8px; border-radius:12px; font-size:.78em; font-weight:600; background: rgba(127,127,127,.16); }
  .pick .pic { --s:22px; }
  .basket h2 button { height:36px; padding:0 12px; margin:-8px -4px -8px 0; border-radius:12px; font-size:.92em; font-weight:600; background: rgba(127,127,127,.16); }
  .basket h2 button.sure { background: var(--h-accent); color: var(--h-on-accent); }
  .basket .item { min-height:48px; }
  .basket .plate { width:36px; height:36px; border-radius:11px; }
  .basket .pic { --s:26px; opacity:.55; }
  .basket b { text-decoration:line-through; font-weight:500; color: var(--h-muted); }
  .basket .tick > ha-icon { margin-left:auto; color: var(--h-accent); }
  .empty { ${TILE} margin-top:14px; padding:30px 20px; text-align:center; }
  .empty .pic { --s:76px; margin:0 auto 10px; }
  .empty b { display:block; font-size:1.1em; }
  .empty small { color: var(--h-muted); font-size:.84em; }
  .toast { position:fixed; z-index:6; left:50%; transform:translateX(-50%); bottom: calc(92px + env(safe-area-inset-bottom, 0px)); display:flex; align-items:center; gap:14px; max-width:calc(100vw - 32px); box-sizing:border-box;
    padding:8px 8px 8px 18px; min-height:52px; border-radius:18px; font-size:.88em; font-weight:500; background: var(--h-text); color: var(--card-background-color, #fff); box-shadow:0 8px 24px rgba(0,0,0,.3); }
  .toast button { height:36px; padding:0 14px; border-radius:12px; font-weight:700; background: rgba(127,127,127,.25); }
  button:focus-visible { outline:2px solid var(--h-accent); outline-offset:1px; }
` + SHOPPING_PIGMENT;
var sheet = null;
var waitingForSheet = /* @__PURE__ */ new Set();
function loadSheet() {
  if (sheet !== null) return;
  sheet = false;
  const base = /\/www\/floorplan\//.test(import.meta.url) ? "../../../dist/" : "./";
  const img = new Image();
  const src = new URL(`${base}shop-icons.webp?v=${CARD_VERSION}`, import.meta.url).href;
  img.onload = () => {
    if (img.naturalWidth * rows !== img.naturalHeight * SHEET_COLS) return;
    sheet = src;
    waitingForSheet.forEach((el) => el._hass && el.update());
  };
  img.src = src;
}
var rows = Math.ceil(SHEET.length / SHEET_COLS);
function picture(icon) {
  const [main, extra] = icon.split("+");
  const i = SHEET.indexOf(main);
  const corner = extra ? picture(extra).replace('class="pic"', 'class="pic corner"') : "";
  if (!sheet || i < 0) return `<span class="pic" aria-hidden="true">${main}${corner}</span>`;
  return `<span class="pic" aria-hidden="true" style="background-image:url('${escapeHtml(sheet)}');background-position:${i % SHEET_COLS / (SHEET_COLS - 1) * 100}% ${rows > 1 ? Math.floor(i / SHEET_COLS) / (rows - 1) * 100 : 0}%">${corner}</span>`;
}
if (typeof HTMLElement !== "undefined" && !customElements.get("home-shopping-card")) {
  class HomeShoppingCard extends HomeCard {
    static getStubConfig(hass) {
      return { entity: Object.keys(hass && hass.states || {}).find((id) => id.startsWith("todo.")) || "todo.lista_zakupow" };
    }
    constructor() {
      super();
      this._server = [];
      this._pending = /* @__PURE__ */ new Map();
      this._memory = { items: {}, shelves: {} };
      this._tab = "recent";
      this._text = "";
      this._view = "shop";
      this._queue = Promise.resolve();
      this._flushNow = () => {
        if (!document.hidden) return;
        this._flushAll();
        const at = (s) => (this.shadowRoot.querySelector(s) || {}).scrollTop || 0;
        this._scrolled = { ".goods": at(".goods"), ".rail": at(".rail") };
      };
    }
    validate(config) {
      if (!String(config.entity || "").startsWith("todo.")) throw new Error("Podaj list\u0119 w polu `entity`, np. todo.lista_zakupow");
    }
    getCardSize() {
      return 12;
    }
    getGridOptions() {
      return { columns: "full" };
    }
    watched() {
      return [this._config.entity];
    }
    // „zakupki#lista” opens the list at once (the alert about the shopping leads there); the plain address the shop.
    _follow() {
      const view = location.hash === "#lista" ? "list" : "shop";
      if (view !== this._view) {
        this._view = view;
        if (this._config && this._hass) this.update();
      }
    }
    // The view is kept in the address, so it is still there when Home Assistant puts the card back or loads the page anew.
    _show(view) {
      this._view = view;
      const { pathname, search } = location;
      history.replaceState(history.state, "", `${pathname}${search}${view === "list" ? "#lista" : ""}`);
      this.update();
    }
    connectedCallback() {
      keepPlace();
      const scrolled = this._scrolled;
      if (scrolled) {
        requestAnimationFrame(() => {
          for (const [s, top] of Object.entries(scrolled)) {
            const el = this.shadowRoot.querySelector(s);
            if (el && !el.scrollTop) el.scrollTop = top;
          }
        });
      }
      this._onWay || (this._onWay = () => this._follow());
      window.addEventListener("location-changed", this._onWay);
      window.addEventListener("popstate", this._onWay);
      this._follow();
      waitingForSheet.add(this);
      document.addEventListener("visibilitychange", this._flushNow);
      if (this._hass && this._config) this._subscribe();
    }
    disconnectedCallback() {
      window.removeEventListener("location-changed", this._onWay);
      window.removeEventListener("popstate", this._onWay);
      waitingForSheet.delete(this);
      document.removeEventListener("visibilitychange", this._flushNow);
      this._flushAll();
      this._unsubscribe();
    }
    render() {
      loadSheet();
      if (!this._bound) this._bind();
      this._loadMemory();
      if (!this._loaded) {
        try {
          const kept = JSON.parse(localStorage.getItem(LIST + this._config.entity));
          if (Array.isArray(kept)) {
            this._server = kept;
            this._loaded = true;
          }
        } catch {
        }
      }
      this.update();
      if (this.isConnected) this._subscribe();
    }
    // --- the list
    _subscribe() {
      const id = this._config.entity;
      const conn = this._hass.connection;
      if (this._subscribed === id && this._conn === conn) return;
      this._unsubscribe();
      this._subscribed = id;
      this._conn = conn;
      const got = (msg) => {
        if (this._subscribed !== id) return;
        this._server = msg && msg.items || [];
        this._loaded = true;
        this._error = null;
        try {
          localStorage.setItem(LIST + id, JSON.stringify(this._server));
        } catch {
        }
        settle2(this._server, this._pending).forEach((uid) => this._flush(uid));
        this.update();
      };
      Promise.resolve(conn.subscribeMessage(got, { type: "todo/item/subscribe", entity_id: id })).then((stop) => {
        if (this._subscribed === id) this._stop = stop;
        else stop();
      }).catch(() => {
        this._subscribed = null;
        this._error = "Nie mog\u0119 wczyta\u0107 listy zakup\xF3w";
        this.update();
      });
    }
    _unsubscribe() {
      if (this._stop) Promise.resolve(this._stop()).catch(() => {
      });
      this._stop = null;
      this._subscribed = null;
    }
    _items() {
      return merged(this._server, this._pending).map((i) => {
        const { name, qty } = parseItem(i.summary);
        const p = recognise(name);
        const own = this._memory.shelves[norm(name)];
        return { ...i, name, qty, key: norm(name), icon: p && (!own || own === p.shelf) ? p.icon : shelfOf(own).icon, shelf: own || (p ? p.shelf : "inne") };
      });
    }
    // Shown at once, sent a moment later: three quick taps on a product are one „×3”.
    _change(uid, patch, { removed = false, created = false } = {}) {
      const old = this._pending.get(uid) || { created };
      clearTimeout(old.timer);
      const p = { ...old, removed, patch: { ...old.patch, ...patch }, timer: null };
      if (p.created && !p.sent && removed) this._pending.delete(uid);
      else {
        p.timer = setTimeout(() => this._flush(uid), "status" in patch && !created ? 0 : 600);
        this._pending.set(uid, p);
      }
      this.update();
    }
    _flushAll() {
      for (const [uid, p] of this._pending) if (p.timer) {
        clearTimeout(p.timer);
        this._flush(uid);
      }
    }
    _flush(uid) {
      const p = this._pending.get(uid);
      if (!p) return;
      p.timer = null;
      if (p.created && p.sent) return;
      const target = { entity_id: this._config.entity };
      const was = this._server.find((i) => i.uid === uid);
      let send;
      if (p.created) {
        p.sent = p.patch.summary;
        p.known = new Set(this._server.map((i) => i.uid));
        send = () => this.call("todo", "add_item", { item: p.sent }, target);
      } else if (p.removed) send = () => this.call("todo", "remove_item", { item: [uid] }, target);
      else {
        const data = { item: uid };
        if (p.patch.summary && (p.busy || !was || was.summary !== p.patch.summary)) data.rename = p.patch.summary;
        if (p.patch.status && (p.busy || !was || was.status !== p.patch.status)) data.status = p.patch.status;
        if (Object.keys(data).length < 2) {
          this._pending.delete(uid);
          this.update();
          return;
        }
        send = () => this.call("todo", "update_item", data, target);
      }
      p.busy = true;
      this._queue = this._queue.then(send).then(() => {
        setTimeout(() => this._give(p), 8e3);
      }, (e) => {
        this._give(p);
        this._say(`Nie uda\u0142o si\u0119 zapisa\u0107${e && e.message ? `: ${e.message}` : ""}`);
      });
    }
    _give(p) {
      for (const [uid, now] of this._pending) if (now === p) this._pending.delete(uid);
      this.update();
    }
    add(name, qty = 1) {
      const key = norm(name);
      if (!key) return;
      const at = this._items().find((i) => i.key === key && i.status !== DONE) || this._items().find((i) => i.key === key);
      if (at && at.status !== DONE) this._change(at.uid, { summary: formatItem(at.name, Math.min(99, at.qty + qty)) });
      else if (at) this._change(at.uid, { summary: formatItem(at.name, qty), status: OPEN });
      else this._change(`new:${key}:${Date.now()}`, { summary: formatItem(name, qty), status: OPEN }, { created: true });
      if (!at || at.status === DONE) this._remember(name);
    }
    // --- memory of this home: what was bought, and on which shelf its own products stand
    async _loadMemory() {
      if (this._memoryAsked) return;
      this._memoryAsked = true;
      let local = null;
      try {
        local = JSON.parse(localStorage.getItem(STORE2));
      } catch {
      }
      let saved = null;
      try {
        saved = (await this._hass.callWS({ type: "frontend/get_user_data", key: STORE2 })).value;
      } catch {
      }
      const take = (m, k) => m && m[k] || {};
      const items = { ...take(local, "items") };
      for (const from of [take(saved, "items"), this._memory.items]) for (const [k, v] of Object.entries(from)) if (!items[k] || v.t >= items[k].t) items[k] = v;
      this._order = null;
      this._memory = { items, shelves: { ...take(local, "shelves"), ...take(saved, "shelves"), ...this._memory.shelves } };
      this.update();
    }
    _remember(name) {
      const key = norm(name);
      const old = this._memory.items[key];
      this._memory.items[key] = { name, n: Math.min(999, (old && old.n || 0) + 1), t: Date.now() };
      const all = Object.entries(this._memory.items);
      if (all.length > 200) this._memory.items = Object.fromEntries(all.sort((a, b) => b[1].t - a[1].t).slice(0, 200));
      this._save();
    }
    _save() {
      clearTimeout(this._saving);
      this._saving = setTimeout(() => {
        try {
          localStorage.setItem(STORE2, JSON.stringify(this._memory));
        } catch {
        }
        Promise.resolve(this._hass.callWS({ type: "frontend/set_user_data", key: STORE2, value: this._memory })).catch(() => {
        });
      }, 800);
    }
    // Everything known to this home: remembered by this user, or ticked off on the shared list.
    _history() {
      const out = { ...this._memory.items };
      for (const i of this._server) {
        const { name } = parseItem(i.summary);
        const key = norm(name);
        if (key && !out[key]) out[key] = { name, n: 1, t: 0 };
      }
      return out;
    }
    // --- drawing
    _say(text, undo) {
      clearTimeout(this._toastTimer);
      this._toast = { text, undo };
      this._toastTimer = setTimeout(() => {
        this._toast = null;
        this.update();
      }, 5e3);
      this.update();
    }
    _goods(items) {
      const on2 = new Map(items.filter((i) => i.status !== DONE).map((i) => [i.key, i.qty]));
      const typed = this._text.trim();
      const history2 = this._history();
      let names;
      if (typed) {
        names = parseInput(typed).length > 1 ? [] : suggest(typed, history2);
        const own = parseInput(typed)[0];
        if (own && !names.some((n3) => norm(n3) === norm(own.name))) names.push(own.name);
      } else names = this._tab === "recent" ? this._recentOnes(history2, on2) : [...new Map([
        ...PRODUCTS.filter((p) => p.shelf === this._tab).map((p) => p.name),
        ...Object.values(history2).filter((h) => this._shelf(h.name) === this._tab && !recognise(h.name)).map((h) => h.name)
      ].map((n3) => [norm(n3), n3])).values()];
      this._shown = names;
      return names.map((n3, i) => {
        const shelf = this._shelf(n3);
        const p = recognise(n3);
        const qty = on2.get(norm(n3));
        const [, tint] = pigmentOf(shelfOf(shelf).color);
        const label = escapeHtml(n3);
        return `<div class="good ${qty ? "in" : ""} ${typed && !i ? "first" : ""}" style="--tint:${tint}"><button class="add" data-add="${i}" aria-label="${qty ? `${label}, na li\u015Bcie: ${qty}. Dodaj jeszcze` : `Dodaj: ${label}`}">
          ${picture(p ? p.icon : shelfOf(shelf).icon)}<b lang="pl">${label}</b><span class="n">${qty ? qty > 1 ? qty : "\u2713" : "+"}</span></button>${qty ? `<button class="sub" data-sub="${i}" aria-label="${qty > 1 ? "Mniej" : "Zdejmij z listy"}: ${label}"><ha-icon icon="mdi:minus"></ha-icon></button>` : ""}</div>`;
      }).join("");
    }
    // What is not on the list yet comes first. Put in order when the shelf is opened, so nothing moves under the finger.
    _recentOnes(history2, on2) {
      if (!this._order || this._orderFor !== this._loaded) {
        const all = recent(history2, Date.now(), 60);
        this._order = [...all.filter((n3) => !on2.has(norm(n3))), ...all.filter((n3) => on2.has(norm(n3)))].slice(0, 16);
        this._orderFor = this._loaded;
      }
      return this._order;
    }
    _shelf(name) {
      const p = recognise(name);
      return this._memory.shelves[norm(name)] || (p ? p.shelf : "inne");
    }
    _item(i) {
      const open = i.status !== DONE;
      const uid = escapeHtml(i.uid);
      const label = escapeHtml(i.name);
      return `<div class="item"><button class="tick" data-tick="${uid}" aria-label="${open ? `Do koszyka: ${label}${i.qty > 1 ? `, ${i.qty}` : ""}` : `Wr\xF3\u0107 na list\u0119: ${label}`}"><span class="plate">${picture(i.icon)}</span><b>${label}${!open && i.qty > 1 ? ` \xD7${i.qty}` : ""}</b>${open ? "" : '<ha-icon icon="mdi:check-circle"></ha-icon>'}</button>${open ? `${i.shelf === "inne" ? `<button class="where" data-where="${uid}" aria-expanded="${this._where === i.uid}">Jaka p\xF3\u0142ka?</button>` : ""}<div class="qty"><button data-less="${uid}" aria-label="${i.qty > 1 ? "Mniej" : "Usu\u0144"}: ${label}"><ha-icon icon="${i.qty > 1 ? "mdi:minus" : "mdi:close"}"></ha-icon></button><span>${i.qty}</span><button data-more="${uid}" aria-label="Wi\u0119cej: ${label}"><ha-icon icon="mdi:plus"></ha-icon></button></div>` : ""}</div>${open && this._where === i.uid && i.shelf === "inne" ? `<div class="pick">${SHELVES.filter((s) => s.id !== "inne").map((s) => `<button data-shelf="${s.id}">${picture(s.icon)}${escapeHtml(s.name)}</button>`).join("")}</div>` : ""}`;
    }
    update() {
      if (!this._config) return;
      if (this.isConnected && this._conn && this._hass.connection !== this._conn) this._subscribe();
      const items = this._items();
      const todo = items.filter((i) => i.status !== DONE);
      const done = items.filter((i) => i.status === DONE);
      const tabs = [{ id: "recent", name: "Ostatnie", short: "Ostatnie", color: "grey", icon: RECENT_ICON }, ...SHELVES.filter((s) => s.id !== "inne")];
      const tab = tabs.find((t) => t.id === this._tab) || tabs[0];
      const groups = SHELVES.map((s) => ({ s, list: todo.filter((i) => i.shelf === s.id) })).filter((g) => g.list.length);
      const many = (n3) => `${n3} ${plural(n3, "produkt", "produkty", "produkt\xF3w")}`;
      const sub = this._error || (!this._loaded ? "Wczytuj\u0119\u2026" : todo.length ? `${many(todo.length)} do kupienia` : done.length ? "Wszystko w koszyku" : "Lista jest pusta");
      const typed = this._text.trim();
      const goods = this._goods(items);
      paint(this.shadowRoot, `<style>${STYLE19}</style><div class="wrap" data-view="${this._view}"><div class="both">
        <section class="shop">
          <div class="bar"><form class="find"><ha-icon icon="mdi:magnify"></ha-icon><input type="search" placeholder="Szukaj lub wpisz" aria-label="Dodaj do listy, np. 2 mleka, chleb" autocomplete="off" autocorrect="off" enterkeyhint="done"><button type="submit" ${typed ? "" : 'hidden style="display:none"'}>Dodaj</button></form>
            <button class="tolist" data-view="list" aria-label="Lista: ${many(todo.length)}"><ha-icon icon="mdi:format-list-checks"></ha-icon>Lista<span>${todo.length}</span></button></div>
          <div class="body"><nav class="rail" aria-label="Dzia\u0142y" ${typed ? 'style="display:none"' : ""}>${tabs.map((s) => {
        const n3 = s.id === "recent" ? 0 : todo.filter((i) => i.shelf === s.id).length;
        return `<button data-tab="${s.id}" aria-pressed="${tab === s}" style="--tint:${pigmentOf(s.color)[1]}">${picture(s.icon)}<span>${escapeHtml(s.short)}</span>${n3 ? `<i aria-label="na li\u015Bcie: ${n3}">${n3}</i>` : ""}</button>`;
      }).join("")}</nav>
            <div class="side"><h2>${typed ? "Wyniki" : escapeHtml(tab.name)}<span>${many(this._shown.length)}</span></h2><div class="goods">${goods}</div></div></div>
        </section>
        <section class="listpage">
          <div class="top"><button class="back" data-view="shop" aria-label="Wr\xF3\u0107 do sklepu"><ha-icon icon="mdi:arrow-left"></ha-icon></button><div><h1>${escapeHtml(this._config.name || "Lista zakup\xF3w")}</h1><small role="status">${escapeHtml(sub)}</small></div>${items.length ? `<div class="ring" style="--p:${Math.round(done.length / items.length * 100)}" aria-label="W koszyku ${done.length} z ${items.length}">${done.length}/${items.length}</div>` : ""}</div>
          <div class="list">${groups.map(({ s, list }) => {
        const [deep, tint] = pigmentOf(s.color);
        return `<section class="group" style="--deep:${deep};--tint:${tint};--c:${roomColor(s.color)}"><h2>${escapeHtml(s.name)}<span>${list.length}</span></h2>${list.map((i) => this._item(i)).join("")}</section>`;
      }).join("")}${done.length ? `<section class="group basket"><h2>W koszyku<button data-clear class="${this._sure ? "sure" : ""}">${this._sure ? "Na pewno wyczy\u015Bci\u0107?" : "Wyczy\u015B\u0107"}</button></h2>${done.map((i) => this._item(i)).join("")}</section>` : ""}</div>
          ${this._loaded && !items.length ? `<div class="empty">${picture("\u{1F6D2}")}<b>Nic nie trzeba kupowa\u0107</b><small>Wr\xF3\u0107 do sklepu i dotknij produktu.</small></div>` : "<div hidden></div>"}
          <button class="more" data-view="shop"><ha-icon icon="mdi:plus"></ha-icon>Dodaj produkty</button>
        </section></div></div>
        ${this._toast ? `<div class="toast" role="status"><span>${escapeHtml(this._toast.text)}</span>${this._toast.undo ? "<button data-undo>Cofnij</button>" : ""}</div>` : ""}`);
    }
    _submit() {
      const input = this.shadowRoot.querySelector(".find input");
      const typed = this._text.trim();
      if (!typed) return;
      const list = parseInput(typed);
      const first = this._shown[0];
      if (list.length === 1 && first && !norm(typed).includes(" ") && norm(first).startsWith(norm(list[0].name))) list[0].name = first;
      input.value = "";
      this._text = "";
      list.forEach((i) => this.add(i.name, i.qty));
      this.update();
    }
    _bind() {
      this._bound = true;
      const root = this.shadowRoot;
      const find2 = (uid) => this._items().find((i) => i.uid === uid);
      root.addEventListener("input", (e) => {
        if (!e.target.closest(".find")) return;
        this._text = e.target.value;
        this.update();
        root.querySelector(".goods").scrollTop = 0;
      });
      root.addEventListener("submit", (e) => {
        e.preventDefault();
        this._submit();
      });
      root.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this._text) {
          e.target.value = "";
          this._text = "";
          this.update();
        }
        if (e.target.closest(".find")) e.stopPropagation();
      });
      root.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        const d = b.dataset;
        if (!("clear" in d)) this._sure = false;
        if (d.add) {
          const name = this._shown[Number(d.add)];
          const typed = this._text.trim();
          this.add(name, typed ? parseItem(typed).qty : 1);
          if (typed) {
            root.querySelector(".find input").value = "";
            this._text = "";
          }
        } else if (d.sub) {
          const key = norm(this._shown[Number(d.sub)]);
          const i = this._items().find((x) => x.key === key && x.status !== DONE);
          if (i && i.qty > 1) this._change(i.uid, { summary: formatItem(i.name, i.qty - 1) });
          else if (i) this._change(i.uid, {}, { removed: true });
        } else if (d.view) {
          this._show(d.view);
          this.scrollIntoView({ block: "start" });
          window.scrollTo({ top: 0 });
        } else if (d.tab) {
          this._tab = d.tab;
          this._order = null;
          root.querySelector(".goods").scrollTop = 0;
        } else if (d.tick) {
          const i = find2(d.tick);
          if (i) this._change(i.uid, { status: i.status === DONE ? OPEN : DONE });
        } else if (d.more) {
          const i = find2(d.more);
          if (i) this._change(i.uid, { summary: formatItem(i.name, Math.min(99, i.qty + 1)) });
        } else if (d.less) {
          const i = find2(d.less);
          if (i && i.qty > 1) this._change(i.uid, { summary: formatItem(i.name, i.qty - 1) });
          else if (i) {
            this._change(i.uid, {}, { removed: true });
            this._say(`Usuni\u0119to: ${i.name}`, () => this.add(i.name));
          }
        } else if (d.where) this._where = this._where === d.where ? null : d.where;
        else if (d.shelf) {
          const i = find2(this._where);
          if (i) {
            this._memory.shelves[i.key] = d.shelf;
            this._save();
          }
          this._where = null;
        } else if ("undo" in d && this._toast) {
          const { undo } = this._toast;
          this._toast = null;
          undo();
        } else if ("clear" in d) {
          if (!this._sure) {
            this._sure = true;
            clearTimeout(this._sureTimer);
            this._sureTimer = setTimeout(() => {
              this._sure = false;
              this.update();
            }, 4e3);
          } else {
            this._sure = false;
            for (const i of this._items().filter((x) => x.status === DONE)) this._change(i.uid, {}, { removed: true });
          }
        }
        this.update();
      });
    }
  }
  customElements.define("home-shopping-card", HomeShoppingCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "home-shopping-card", name: "Home \u2013 zakupy", description: "Lista zakup\xF3w jak ma\u0142y sklep: p\xF3\u0142ki z obrazkami, ostatnio kupowane, podpowiedzi i podzia\u0142 na dzia\u0142y" });
}

// www/floorplan/modules/light.js
init_registry();
init_live();
init_paint();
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
var css2 = ([r, g, b]) => `rgb(${r},${g},${b})`;
function lightGlow(stateObj) {
  const a = stateObj && stateObj.attributes || {};
  const on2 = !!stateObj && stateObj.state === "on";
  const brightness = typeof a.brightness === "number" ? a.brightness : 255;
  return {
    on: on2,
    color: css2(lightRgb(a)),
    opacity: on2 ? Math.round((0.12 + 0.28 * brightness / 255) * 1e3) / 1e3 : 0
  };
}
function powerAction(states, entities) {
  return entities.some((id) => states[id] && states[id].state === "on") ? "turn_off" : "turn_on";
}
var lightModule = {
  glow: lightGlow,
  badge(stateObj, conf) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    const on2 = stateObj.state === "on";
    return {
      icon: conf.icon || stateObj.attributes.icon || "mdi:lightbulb",
      active: on2,
      pulse: false,
      unavailable: stateObj.state === "unavailable",
      color: on2 ? lightGlow(stateObj).color : null
    };
  },
  // Tap: on / off. Hold: the popup with brightness and colours (a plain on/off light has none:
  // then the Home Assistant dialog).
  tap(ctx) {
    ctx.hass.callService("homeassistant", ctx.stateObj.state === "on" ? "turn_off" : "turn_on", { entity_id: ctx.conf.entity });
  },
  hold(ctx) {
    if (!lightCaps(ctx.stateObj).brightness) return false;
    const el = document.createElement("floorplan-light-popup");
    el.card = ctx.card;
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  }
};
registerModule("light", lightModule);
var STYLE20 = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); }
  .head { display:flex; align-items:center; gap:12px; margin-right:36px; }
  .head h2 { flex:1; margin:0; font-size:1rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .head .sub { font-size:.8rem; opacity:.65; }
  .power { width:52px; height:30px; border-radius:15px; border:0; cursor:pointer; position:relative; flex:none;
           background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 15%, transparent); transition: background .2s; }
  .power::before { content:''; position:absolute; inset:-7px -4px; }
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
  .sw { width:36px; height:36px; border-radius:50%; border:2px solid color-mix(in srgb, var(--primary-text-color, #e6e9ee) 15%, transparent); cursor:pointer; padding:0; }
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
      const ids2 = this._ids;
      return Promise.resolve(
        this._hass.callService("light", service, { entity_id: ids2.length === 1 ? ids2[0] : ids2, ...data })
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
      this.shadowRoot.innerHTML = `<style>${STYLE20}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub"></div></h2><button class="power" aria-label="W\u0142\u0105cz / wy\u0142\u0105cz"></button></div>
        ${caps.brightness ? `<div class="row"><div class="label"><span>Jasno\u015B\u0107</span><span class="bri-val"></span></div>
          <input class="bri" type="range" min="1" max="100" step="1" aria-label="Jasno\u015B\u0107"></div>` : ""}
        ${caps.colorTemp ? `<div class="row"><div class="label"><span>Barwa bieli</span><span class="temp-val"></span></div>
          <input class="temp" type="range" min="${caps.minK}" max="${caps.maxK}" step="50" aria-label="Barwa bieli"></div>` : ""}
        ${caps.color ? `<div class="row"><div class="label"><span>Kolor</span></div><div class="swatches">
          ${PRESETS.map((c) => `<button class="sw" data-rgb="${c.join(",")}" style="background:${css2(c)}" title="${css2(c)}"></button>`).join("")}
          <label class="sw custom" title="W\u0142asny kolor"><input type="color" aria-label="W\u0142asny kolor"></label></div></div>` : ""}`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      $(".power").addEventListener("click", () => {
        const action = powerAction(this._hass.states, this._ids);
        this._call(action);
      });
      const slider = (sel, toData) => {
        const el = $(sel);
        if (!el) return;
        holdRange(el, () => this._update());
        el.addEventListener("input", () => this._preview(sel, Number(el.value)));
        el.addEventListener("change", () => {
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
      const on2 = this._ids.some((id) => this._hass.states[id] && this._hass.states[id].state === "on");
      const glow = lightGlow(st);
      this.style.setProperty("--light-color", glow.color);
      const root = this.shadowRoot;
      root.querySelector(".power").classList.toggle("on", on2);
      root.querySelector(".power").classList.toggle("wait", this._ids.some((id) => waiting(id, "state")));
      const pct = on2 && typeof a.brightness === "number" ? Math.max(1, Math.round(a.brightness / 255 * 100)) : 0;
      const onCount = this._ids.filter((id) => this._hass.states[id] && this._hass.states[id].state === "on").length;
      root.querySelector(".sub").textContent = this._ids.length > 1 ? `W\u0142\u0105czone: ${onCount} z ${this._ids.length}` : on2 ? pct ? `W\u0142\u0105czone \xB7 ${pct}%` : "W\u0142\u0105czone" : "Wy\u0142\u0105czone";
      const bri = root.querySelector(".bri");
      if (bri && !bri._held) {
        bri.value = String(pct || 1);
        this._preview(".bri", pct);
      }
      const temp = root.querySelector(".temp");
      if (temp && a.color_temp_kelvin && !temp._held) {
        temp.value = String(a.color_temp_kelvin);
        this._preview(".temp", a.color_temp_kelvin);
      }
    }
  }
  customElements.define("floorplan-light-popup", FloorplanLightPopup);
}

// www/floorplan/floorplan-card.js
init_default();
init_vacuum();

// www/floorplan/modules/climate.js
init_registry();
init_plan_render();
init_paint();
init_live();
init_popup_style();
init_hero();
var MODE_NAMES = { off: "Wy\u0142.", heat: "Grzanie", auto: "Auto", heat_cool: "Auto", cool: "Ch\u0142odzenie", dry: "Osuszanie", fan_only: "Wentylator" };
var FAN_NAMES = {
  auto: "Auto",
  low: "Niski",
  middle: "\u015Aredni",
  medium: "\u015Aredni",
  mid: "\u015Aredni",
  high: "Wysoki",
  strong: "Mocny",
  turbo: "Turbo",
  quiet: "Cichy",
  mute: "Cichy",
  silent: "Cichy",
  sleep: "Sen",
  focus: "Skupiony",
  diffuse: "Rozproszony"
};
var SWING_NAMES = { off: "Wy\u0142.", on: "W\u0142.", vertical: "Pion", horizontal: "Poziom", both: "Pion + poziom" };
var MODE_ICONS = {
  off: "mdi:power",
  heat: "mdi:fire",
  cool: "mdi:snowflake",
  dry: "mdi:water-percent",
  fan_only: "mdi:fan",
  auto: "mdi:thermostat-auto",
  heat_cool: "mdi:sun-snowflake-variant"
};
var ACTIONS = {
  cooling: { color: "#38bdf8", icon: "mdi:snowflake", text: "\u2744 Ch\u0142odzi", fx: "snow" },
  heating: { color: "rgb(255,120,60)", icon: "mdi:fire", text: "\u{1F525} Grzeje", fx: null },
  drying: { color: "#2dd4bf", icon: "mdi:water-percent", text: "\u{1F4A7} Osusza", fx: "drops" },
  fan: { color: "#a5b4fc", icon: "mdi:fan", text: "\u{1F300} Wentyluje", fx: "air" }
};
var fanName = (m) => FAN_NAMES[String(m).toLowerCase()] || m;
var PRESET_NAMES = { eco: "Eco", comfort: "Komfort", away: "Poza domem", home: "W domu", sleep: "Sen", boost: "Boost", none: "Brak" };
function isAirConditioner(stateObj) {
  const modes = stateObj && stateObj.attributes && stateObj.attributes.hvac_modes || [];
  return modes.some((m) => m === "cool" || m === "dry" || m === "fan_only");
}
function acAction(stateObj) {
  if (!stateObj || ["off", "unavailable", "unknown"].includes(stateObj.state)) return null;
  const act = stateObj.attributes.hvac_action;
  if (act === "idle" || act === "off") return null;
  if (act === "cooling" || act === "heating" || act === "drying" || act === "fan") return act;
  return { cool: "cooling", heat: "heating", dry: "drying", fan_only: "fan" }[stateObj.state] || (act === "preheating" ? "heating" : "fan");
}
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
    preset: a.preset_mode || null,
    ac: isAirConditioner(stateObj),
    action: isAirConditioner(stateObj) ? acAction(stateObj) : null,
    fanModes: a.fan_modes || [],
    fanMode: a.fan_mode || null,
    swingModes: a.swing_modes || [],
    swing: a.swing_mode || null,
    humidity: typeof a.current_humidity === "number" ? a.current_humidity : null
  };
}
function stepTarget(info, target, dir) {
  const next = Math.round((target + dir * info.step) / info.step) * info.step;
  return Math.round(Math.min(info.max, Math.max(info.min, next)) * 10) / 10;
}
function climateWait(id, info) {
  if (waiting(id, "state")) return info.mode === "off" ? "Wy\u0142\u0105czam\u2026" : "W\u0142\u0105czam\u2026";
  return waiting(id) ? "Ustawiam\u2026" : "";
}
var fmt2 = (t) => t === null ? "\u2013" : `${Math.round(t * 10) / 10}\xB0`;
var climateModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    const info = climateInfo(stateObj);
    if (info.ac) {
      const act = info.action && ACTIONS[info.action];
      return {
        icon: conf.icon || "mdi:air-conditioner",
        active: !!act,
        pulse: false,
        unavailable: stateObj.state === "unavailable",
        flat: true,
        color: act ? act.color : null,
        anim: act ? "ac" : null
      };
    }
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
var STYLE21 = BASE_STYLE + HERO_STYLE + `
  :host { --accent: #d2551f; }
  .temps { display:flex; align-items:center; justify-content:space-between; margin-top:14px; gap:10px; }
  .cur { font-size:.8rem; opacity:.7; }
  .cur b { display:block; font-size:1.4rem; font-weight:500; opacity:1; }
  .set { display:flex; align-items:center; gap:10px; }
  .set button { width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; color:inherit; font-size:1.3rem;
                background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 8%, transparent); }
  .set button:hover { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 14%, transparent); }
  :host([data-off]) .temps { opacity:.45; }
  .target { font-size:2rem; font-weight:300; min-width:3.2ch; text-align:center; }
  .heating { color: color-mix(in srgb, var(--accent) 75%, var(--primary-text-color, #e6e9ee)); }
  .head .action { font-size:.8rem; margin-top:2px; opacity:1; }
  .action.ac { color: color-mix(in srgb, var(--accent) 55%, var(--primary-text-color, #e6e9ee)); }
  .chips button ha-icon { --mdc-icon-size:16px; margin-right:4px; vertical-align:-3px; }
  .ac .set { justify-content:center; width:100%; margin-top:6px; }
`;
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-climate-popup")) {
  class FloorplanClimatePopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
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
      const shown2 = info.target;
      const wait = waiting(this.conf.entity);
      const key = JSON.stringify([info, wait]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute("data-off", info.mode === "off");
      const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
      if (info.ac) this._renderAc(st, info, shown2, name);
      else paint(this.shadowRoot, `<style>${STYLE21}</style>
        <div class="head"><h2>${escapeHtml(name)}
          <div class="sub action ${info.heating ? "heating" : ""}">${climateWait(this.conf.entity, info) || (info.mode === "unavailable" ? "Niedost\u0119pny" : info.heating ? "\u{1F525} Grzeje" : info.mode === "off" ? "Wy\u0142\u0105czony" : "Nie grzeje")}</div></h2>
          <button class="power ${info.mode !== "off" && info.mode !== "unavailable" ? "on" : ""}" aria-label="W\u0142\u0105cz / wy\u0142\u0105cz"></button></div>
        <div class="temps">
          <div class="cur">Teraz<b>${fmt2(info.current)}</b></div>
          ${info.target === null ? "" : `<div class="set">
            <button class="minus" aria-label="Zmniejsz">\u2212</button>
            <span class="target">${fmt2(shown2)}</span>
            <button class="plus" aria-label="Zwi\u0119ksz">+</button></div>`}
        </div>
        ${info.modes.length ? `<div class="label">Tryb</div><div class="chips">${info.modes.map((m) => `<button data-mode="${escapeHtml(m)}" class="${m === info.mode ? "on" : ""}">${escapeHtml(MODE_NAMES[m] || m)}</button>`).join("")}</div>` : ""}
        ${info.presets.length ? `<div class="label">Preset</div><div class="chips">${info.presets.map((p) => `<button data-preset="${escapeHtml(p)}" class="${p === info.preset ? "on" : ""}">${escapeHtml(PRESET_NAMES[p] || p)}</button>`).join("")}</div>` : ""}`);
      const root = this.shadowRoot;
      const bump = (dir) => {
        const now = climateInfo(this._hass.states[this.conf.entity]);
        setSoon(
          this._hass,
          this,
          this.conf.entity,
          "temperature",
          stepTarget(now, now.target, dir),
          (temperature) => this._call("set_temperature", { temperature })
        );
      };
      const minus = root.querySelector(".minus");
      if (minus) {
        on(minus, "click", () => bump(-1));
        on(root.querySelector(".plus"), "click", () => bump(1));
      }
      on(root.querySelector(".power"), "click", () => this._call(info.mode === "off" ? "turn_on" : "turn_off"));
      root.querySelectorAll("button[data-mode]").forEach((b) => on(b, "click", () => this._call("set_hvac_mode", { hvac_mode: b.dataset.mode })));
      root.querySelectorAll("button[data-preset]").forEach((b) => on(b, "click", () => this._call("set_preset_mode", { preset_mode: b.dataset.preset })));
      root.querySelectorAll("button[data-fan]").forEach((b) => on(b, "click", () => this._call("set_fan_mode", { fan_mode: b.dataset.fan })));
      root.querySelectorAll("button[data-swing]").forEach((b) => on(b, "click", () => this._call("set_swing_mode", { swing_mode: b.dataset.swing })));
      root.querySelectorAll("button").forEach((b) => {
        b.disabled = info.mode === "unavailable";
      });
    }
    // Air conditioner: the room temperature in a ring (snow falling while it cools), target −/+,
    // modes with icons, fan speed and swing.
    _renderAc(st, info, shown2, name) {
      const act = info.action ? ACTIONS[info.action] : null;
      const on2 = info.mode !== "off" && info.mode !== "unavailable";
      this.style.setProperty("--accent", act ? act.color : "#38bdf8");
      const sub = climateWait(this.conf.entity, info) || (!st || info.mode === "unavailable" ? "Niedost\u0119pna" : !on2 ? "Wy\u0142\u0105czona" : act ? act.text : "Czeka");
      const span = info.max - info.min || 1;
      const ring = {
        value: info.current === null ? 0 : (info.current - info.min) / span,
        big: info.current === null ? "\u2013" : String(Math.round(info.current * 10) / 10).replace(".", ","),
        unit: "\xB0",
        caption: "w pokoju",
        color: act ? act.color : "#64748b",
        live: !!act,
        fx: act ? act.fx : null,
        icon: act ? act.icon : MODE_ICONS[info.mode] || "mdi:air-conditioner"
      };
      const facts = [
        { icon: MODE_ICONS[info.mode] || "mdi:tune-variant", name: "Tryb", value: on2 ? MODE_NAMES[info.mode] || info.mode : "wy\u0142." },
        info.fanMode ? { icon: "mdi:fan", name: "Nawiew", value: fanName(info.fanMode) } : null,
        info.swing && info.swingModes.length ? { icon: "mdi:arrow-oscillating", name: "Swing", value: SWING_NAMES[info.swing] || info.swing } : null,
        info.humidity !== null ? { icon: "mdi:water-percent", name: "Wilgotno\u015B\u0107", value: `${Math.round(info.humidity)}%` } : null
      ];
      const chips = (list, attr, current, label, names, icons) => list.length ? `<div class="label">${label}</div><div class="chips">${list.map((m) => `<button data-${attr}="${escapeHtml(m)}" class="${on2 && m === current ? "on" : ""}">${icons && icons[m] ? `<ha-icon icon="${icons[m]}"></ha-icon>` : ""}${escapeHtml(names(m))}</button>`).join("")}</div>` : "";
      paint(this.shadowRoot, `<style>${STYLE21}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub action ac">${escapeHtml(sub)}</div></h2>
          <button class="power ${on2 ? "on" : ""}" aria-label="W\u0142\u0105cz / wy\u0142\u0105cz"></button></div>
        ${heroHtml(ring, facts)}
        ${info.target === null ? "" : `<div class="temps ac"><div class="set">
          <button class="minus" aria-label="Zmniejsz">\u2212</button>
          <span class="target">${fmt2(shown2)}</span>
          <button class="plus" aria-label="Zwi\u0119ksz">+</button></div></div>`}
        ${chips(info.modes.filter((m) => m !== "off"), "mode", info.mode, "Tryb", (m) => MODE_NAMES[m] || m, MODE_ICONS)}
        ${chips(info.fanModes, "fan", info.fanMode, "Nawiew", fanName)}
        ${chips(info.swingModes, "swing", info.swing, "Swing", (m) => SWING_NAMES[m] || m)}
        ${chips(info.presets, "preset", info.preset, "Preset", (p) => PRESET_NAMES[p] || p)}`);
    }
  }
  customElements.define("floorplan-climate-popup", FloorplanClimatePopup);
}

// www/floorplan/modules/air.js
init_registry();
init_plan_render();
init_paint();
init_live();
init_popup_style();
init_device();
init_hero();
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
var STYLE22 = BASE_STYLE + SIBLING_STYLE + HERO_STYLE + `
  .speed { display:flex; align-items:center; gap:10px; }
  .speed input { flex:1; accent-color: var(--primary-color, #4fa3ff); margin:0; }
  .speed .pct { width:38px; text-align:right; font-size:.8rem; opacity:.7; }
  .temps { display:flex; align-items:center; justify-content:space-between; margin-top:14px; gap:10px; }
  .cur { font-size:.8rem; opacity:.7; }
  .cur b { display:block; font-size:1.4rem; font-weight:500; opacity:1; }
  .set { display:flex; align-items:center; gap:10px; }
  .set button { width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; color:inherit; font-size:1.3rem;
                background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 8%, transparent); }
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
  // Unplugged or out of range: nothing here would work.
  _lock(st) {
    const gone2 = !st || st.state === "unavailable";
    this.shadowRoot.querySelectorAll("button, input").forEach((b) => {
      b.disabled = gone2;
    });
  }
  _head(name, sub, on2) {
    return `<div class="head"><h2>${escapeHtml(name)}<div class="sub">${escapeHtml(sub)}</div></h2>
      <button class="power main ${on2 ? "on" : ""} ${waiting(this.conf.entity, "state") ? "wait" : ""}" aria-label="W\u0142\u0105cz / wy\u0142\u0105cz"></button></div>`;
  }
  _bindCommon(domain, on2) {
    const root = this.shadowRoot;
    on(root.querySelector(".power.main"), "click", () => this._call(domain, on2 ? "turn_off" : "turn_on", { entity_id: this.conf.entity }));
    bindSiblings(root, (d, s, data) => this._call(d, s, data));
  }
};
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-fan-popup")) {
  customElements.define("floorplan-fan-popup", class extends AirPopup {
    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = fanInfo(st);
      const sib = deviceSiblings(this._hass, this.conf.entity, this.conf.related);
      const key = JSON.stringify([info, sib, st && st.state, waiting(this.conf.entity)]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute("data-off", !info.on);
      const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
      const gone2 = !st || st.state === "unavailable";
      const sub = gone2 ? "Niedost\u0119pny" : !info.on ? "Wy\u0142\u0105czony" : [info.preset && modeName(info.preset), info.percentage !== null && info.speed ? `${info.percentage}%` : null].filter(Boolean).join(" \xB7 ") || "W\u0142\u0105czony";
      const purifier = isPurifier(st, this.conf);
      const pm = purifier ? findSensor(sib, "pm25") : null;
      const pmV = pm && Number.isFinite(Number(pm.value)) ? Number(pm.value) : null;
      const filter = sib.sensors.find((x) => /filter|filtr/i.test(`${x.id} ${x.name}`) && x.unit === "%") || null;
      const ring = purifier ? {
        value: pmV === null ? 0 : Math.min(1, pmV / 75),
        big: pmV === null ? "\u2013" : String(Math.round(pmV)),
        unit: "\xB5g",
        caption: pmV === null ? "PM2.5" : `PM2.5 \xB7 ${pmLabel(pmV)}`,
        color: pmColor(pmV),
        live: info.on,
        fx: info.on ? "air" : null,
        icon: "mdi:air-purifier"
      } : {
        value: (info.percentage || 0) / 100,
        big: info.on ? String(info.percentage ?? "") : "wy\u0142.",
        unit: info.on && info.percentage !== null ? "%" : "",
        caption: "pr\u0119dko\u015B\u0107",
        color: "#38bdf8",
        live: info.on,
        fx: info.on ? "air" : null,
        icon: "mdi:fan"
      };
      const facts = [
        { icon: "mdi:power", name: "Stan", value: gone2 ? "niedost\u0119pny" : info.on ? "pracuje" : "wy\u0142\u0105czony" },
        info.preset ? { icon: "mdi:tune-variant", name: "Tryb", value: modeName(info.preset) } : null,
        purifier && info.percentage !== null && info.speed ? { icon: "mdi:fan", name: "Pr\u0119dko\u015B\u0107", value: `${info.percentage}%` } : null,
        filter ? { icon: "mdi:air-filter", name: "Filtr", value: `${Math.round(Number(filter.value))}%`, warn: Number(filter.value) < 10 } : null
      ];
      paint(this.shadowRoot, `<style>${STYLE22}</style>
        ${this._head(name, sub, info.on)}
        ${heroHtml(ring, facts)}
        ${info.presets.length ? `<div class="label">Tryb</div><div class="chips">${info.presets.map((p) => `<button data-preset="${escapeHtml(p)}" class="${info.on && p === info.preset ? "on" : ""}">${escapeHtml(modeName(p))}</button>`).join("")}</div>` : ""}
        ${info.speed ? `<div class="label">Pr\u0119dko\u015B\u0107</div><div class="speed">
          <input type="range" class="pct-in" min="0" max="100" step="${info.step}" value="${info.percentage || 0}" aria-label="Pr\u0119dko\u015B\u0107">
          <span class="pct">${info.percentage || 0}%</span></div>` : ""}
        ${info.canOscillate ? `<div class="label">Ruch</div><div class="opts"><div class="opt"><span>Oscylacja</span>
          <button class="power osc ${info.oscillating ? "on" : ""}" aria-label="Oscylacja"></button></div></div>` : ""}
        ${siblingsHtml(sib, { skipSensors: [pm && pm.id, filter && filter.id].filter(Boolean) })}`);
      this._bindCommon("fan", info.on);
      const root = this.shadowRoot;
      root.querySelectorAll("button[data-preset]").forEach((b) => on(b, "click", () => this._call("fan", "set_preset_mode", { entity_id: this.conf.entity, preset_mode: b.dataset.preset })));
      const range = root.querySelector(".pct-in");
      if (range) {
        holdRange(range, () => {
          this._key = null;
          this._render();
        });
        on(range, "input", () => root.querySelector(".pct").textContent = `${range.value}%`);
        on(range, "change", () => {
          this._key = null;
          this._call("fan", "set_percentage", { entity_id: this.conf.entity, percentage: Number(range.value) });
        });
      }
      const osc = root.querySelector(".osc");
      if (osc) on(osc, "click", () => this._call("fan", "oscillate", { entity_id: this.conf.entity, oscillating: !info.oscillating }));
      this._lock(st);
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
      const shown2 = info.target;
      const key = JSON.stringify([info, cur, sib, shown2, st && st.state, waiting(this.conf.entity)]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute("data-off", !info.on);
      const name = this.conf.name || st && st.attributes.friendly_name || this.conf.entity;
      const act = { humidifying: "Nawil\u017Ca", drying: "Osusza", idle: "Czeka", off: "Wy\u0142\u0105czony" };
      const gone2 = !st || st.state === "unavailable";
      const sub = gone2 ? "Niedost\u0119pny" : !info.on ? "Wy\u0142\u0105czony" : [info.mode && modeName(info.mode), info.action && act[info.action]].filter(Boolean).join(" \xB7 ") || "W\u0142\u0105czony";
      const water = sib.sensors.find((x) => /water|woda|tank|zbiornik/i.test(`${x.id} ${x.name}`) && x.unit === "%") || null;
      const waterV = water && Number.isFinite(Number(water.value)) ? Number(water.value) : null;
      const ring = {
        value: cur.value === null ? 0 : cur.value / 100,
        big: cur.value === null ? "\u2013" : String(Math.round(cur.value)),
        unit: "%",
        caption: "wilgotno\u015B\u0107",
        color: humidityColor(cur.value),
        live: info.on,
        fx: info.on && info.action !== "idle" ? "drops" : null,
        water: waterV === null ? null : waterV / 100,
        icon: "mdi:water-percent"
      };
      const facts = [
        { icon: "mdi:power", name: "Stan", value: gone2 ? "niedost\u0119pny" : !info.on ? "wy\u0142\u0105czony" : info.action && act[info.action] || "w\u0142\u0105czony" },
        shown2 === null ? null : { icon: "mdi:target", name: "Cel", value: `${shown2}%` },
        info.mode ? { icon: "mdi:tune-variant", name: "Tryb", value: modeName(info.mode) } : null,
        waterV === null ? null : { icon: "mdi:cup-water", name: "Woda", value: `${Math.round(waterV)}%`, warn: waterV < 15 }
      ];
      paint(this.shadowRoot, `<style>${STYLE22}</style>
        ${this._head(name, sub, info.on)}
        ${heroHtml(ring, facts)}
        <div class="temps">
          <div class="cur">Ustaw wilgotno\u015B\u0107</div>
          ${shown2 === null ? "" : `<div class="set">
            <button class="minus" aria-label="Mniej">\u2212</button><span class="target">${shown2}%</span>
            <button class="plus" aria-label="Wi\u0119cej">+</button></div>`}
        </div>
        ${info.modes.length ? `<div class="label">Tryb</div><div class="chips">${info.modes.map((m) => `<button data-mode="${escapeHtml(m)}" class="${m === info.mode ? "on" : ""}">${escapeHtml(modeName(m))}</button>`).join("")}</div>` : ""}
        ${siblingsHtml(sib, { skipSensors: [cur.sensor, water && water.id].filter(Boolean) })}`);
      this._bindCommon("humidifier", info.on);
      const root = this.shadowRoot;
      const bump = (dir) => {
        const now = humidifierInfo(this._hass.states[this.conf.entity]);
        setSoon(
          this._hass,
          this,
          this.conf.entity,
          "humidity",
          Math.max(now.min, Math.min(now.max, now.target + dir * 5)),
          (humidity) => this._call("humidifier", "set_humidity", { entity_id: this.conf.entity, humidity })
        );
      };
      const minus = root.querySelector(".minus");
      if (minus) {
        on(minus, "click", () => bump(-1));
        on(root.querySelector(".plus"), "click", () => bump(1));
      }
      root.querySelectorAll("button[data-mode]").forEach((b) => on(b, "click", () => this._call("humidifier", "set_mode", { entity_id: this.conf.entity, mode: b.dataset.mode })));
      this._lock(st);
    }
  });
}

// www/floorplan/modules/appliance.js
init_live();
init_registry();
init_plan_render();
init_paint();
init_popup_style();
init_device();
init_hero();
var tail = (v) => String(v || "").split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
var STATES = {
  inactive: "Wy\u0142\u0105czona",
  ready: "Gotowa",
  delayedstart: "Start op\xF3\u017Aniony",
  run: "Pracuje",
  pause: "Pauza",
  actionrequired: "Wymaga dzia\u0142ania",
  finished: "Zako\u0144czona",
  error: "B\u0142\u0105d",
  aborting: "Przerywanie",
  on: "W\u0142\u0105czona",
  off: "Wy\u0142\u0105czona",
  unavailable: "Niedost\u0119pna"
};
var RUNNING = /* @__PURE__ */ new Set(["run", "delayedstart", "pause", "aborting", "actionrequired"]);
var PROGRAMS = {
  eco50: "Eco 50\xB0",
  auto1: "Auto 35\u201345\xB0",
  auto2: "Auto 45\u201365\xB0",
  auto3: "Auto 65\u201375\xB0",
  intensiv70: "Intensywny 70\xB0",
  intensiv45: "Intensywny 45\xB0",
  intensivpower: "Intensywny",
  quick45: "Szybki 45\xB0",
  quick65: "Szybki 65\xB0",
  glas40: "Delikatny 40\xB0",
  glasscare: "Szk\u0142o",
  nightwash: "Nocny",
  kurz60: "Kr\xF3tki 60\xB0",
  prerinse: "P\u0142ukanie wst\u0119pne",
  machinecare: "Czyszczenie maszyny",
  expresssparkly65: "Ekspres 65\xB0",
  steamfresh: "Od\u015Bwie\u017Canie par\u0105",
  maximumcleaning: "Maksymalne czyszczenie",
  mixedload: "Mieszany",
  silence: "Cichy",
  quickd: "Szybki",
  cotton: "Bawe\u0142na",
  easycare: "Syntetyki",
  mix: "Mieszane",
  delicatessilk: "Delikatne / jedwab",
  wool: "We\u0142na",
  rinse: "P\u0142ukanie",
  spin: "Wirowanie",
  drum: "Czyszczenie b\u0119bna"
};
function programName(option) {
  const raw = String(option || "");
  const key = raw.replace(/^.*program[._]/i, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (PROGRAMS[key]) return PROGRAMS[key];
  const words2 = raw.replace(/^.*program[._]/i, "").split(/[._\s]+/).filter(Boolean);
  const t = words2.join(" ").replace(/([a-z])(\d)/gi, "$1 $2");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : raw;
}
var find = (list, re) => list.find((x) => re.test(x.id)) || null;
function minutesTo(iso, now) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.round((t - now) / 6e4)) : null;
}
var hhmm = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
function applianceInfo(hass, entityId, related = [], now = Date.now()) {
  const st = hass && hass.states[entityId];
  const sib = deviceSiblings(hass, entityId, related);
  const all = [{ id: entityId, value: st ? st.state : "unavailable", unit: "", deviceClass: st && st.attributes.device_class }, ...sib.sensors];
  const used = /* @__PURE__ */ new Set([entityId]);
  const take = (x) => {
    if (x) used.add(x.id);
    return x;
  };
  const opState = take(find(all, /operation_state$/)) || (st && /^sensor\./.test(entityId) ? all[0] : null);
  const stateKey = opState ? tail(opState.value) : st ? tail(st.state) : "unavailable";
  const progressS = take(find(sib.sensors, /program_progress$|progress$/));
  const finishS = take(find(sib.sensors, /finish_time$|program_finish$/));
  const remainS = take(find(sib.sensors, /remaining_program_time$|remaining_time$/));
  const doorS = take(find(sib.sensors, /door(_state)?$/));
  const powerSw = sib.switches.find((x) => /_power$/.test(x.id)) || null;
  const program = sib.selects.find((x) => /active_program$/.test(x.id)) || sib.selects.find((x) => /selected_program$|_program$/.test(x.id)) || null;
  const remoteS = take(find(sib.sensors, /remote_(control_)?start(_allowed)?$/));
  const warn = (re, text) => {
    const s = take(find(sib.sensors, re));
    return s && /present|on|nearly|empty|true/i.test(tail(s.value)) && !/^off$|confirmed|false/.test(tail(s.value)) ? text : null;
  };
  const warnings = [
    warn(/salt_nearly_empty$|salt$/, "Uzupe\u0142nij s\xF3l"),
    warn(/rinse_aid_nearly_empty$|rinse_aid$/, "Uzupe\u0142nij nab\u0142yszczacz")
  ].filter(Boolean);
  const progressN = progressS && Number(progressS.value);
  const progress = Number.isFinite(progressN) ? Math.max(0, Math.min(100, Math.round(progressN))) : null;
  let finishIso = finishS && finishS.value && !/unknown|unavailable/.test(finishS.value) ? finishS.value : null;
  if (!finishIso && remainS && Number.isFinite(Number(remainS.value))) {
    const secs = /min/.test(remainS.unit) ? Number(remainS.value) * 60 : Number(remainS.value);
    finishIso = new Date(now + secs * 1e3).toISOString();
  }
  const running = RUNNING.has(stateKey);
  const finished = stateKey === "finished";
  const doorKey = doorS ? tail(doorS.value) : null;
  const door = doorKey ? doorKey === "on" || doorKey === "open" ? "open" : doorKey === "locked" ? "locked" : "closed" : null;
  const btn = (re) => (sib.buttons.find((b) => re.test(b.id)) || {}).id || null;
  const kind = /pralk|washer(?!.*dish)/i.test(entityId) && !/dish|zmywark/i.test(entityId) ? "washer" : /dryer|suszark/i.test(entityId) ? "dryer" : "dishwasher";
  return {
    kind,
    state: stateKey,
    label: STATES[stateKey] || (opState ? opState.value : st ? st.state : "Niedost\u0119pna"),
    running,
    finished,
    progress,
    finishAt: finishIso && running ? hhmm(finishIso) : null,
    minutesLeft: finishIso && running ? minutesTo(finishIso, now) : null,
    door,
    program: program && program.value && !/unknown|unavailable/.test(program.value) ? programName(program.value) : null,
    programs: program ? program.options : [],
    programValue: program ? program.value : null,
    selectId: program ? program.id : null,
    power: powerSw ? { id: powerSw.id, on: powerSw.on } : null,
    buttons: { pause: btn(/pause/), resume: btn(/resume/), stop: btn(/stop/) },
    remote: remoteS ? /on|true|allowed/.test(tail(remoteS.value)) : null,
    warnings,
    used,
    sib
  };
}
var ICONS2 = { dishwasher: "mdi:dishwasher", washer: "mdi:washing-machine", dryer: "mdi:tumble-dryer" };
var applianceModule = {
  badge(stateObj, conf, hass) {
    if (!stateObj) return { icon: "mdi:help", active: false, pulse: false, unavailable: true };
    const info = applianceInfo(hass, conf.entity, conf.related);
    return {
      icon: conf.icon || ICONS2[info.kind],
      active: info.running || info.finished,
      pulse: info.finished,
      unavailable: stateObj.state === "unavailable",
      color: info.finished ? "rgb(74,222,128)" : null,
      label: info.running ? info.progress !== null ? `${info.progress}%` : info.finishAt ? `do ${info.finishAt}` : null : info.finished ? "Gotowe" : info.warnings.length ? "\u26A0" : null
    };
  },
  tap(ctx) {
    const el = document.createElement("floorplan-appliance-popup");
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  }
};
registerModule("appliance", applianceModule);
registerModule("dishwasher", applianceModule);
var STYLE23 = BASE_STYLE + SIBLING_STYLE + HERO_STYLE + `
  .note { font-size:.75rem; opacity:.6; margin-top:6px; }
  .chips button.on { background: var(--primary-color, #4fa3ff); }
`;
if (typeof HTMLElement !== "undefined" && !customElements.get("floorplan-appliance-popup")) {
  customElements.define("floorplan-appliance-popup", class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
    }
    set hass(hass) {
      this._hass = hass;
      this._render();
    }
    _call(domain, service, data) {
      Promise.resolve(this._hass.callService(domain, service, data)).catch((err) => console.warn(`floorplan-card: ${domain}.${service} failed`, err));
    }
    // A command the machine answers by changing its state.
    _send(what, domain, service, data) {
      if (sending(this.conf.entity)) return;
      const undo = track(this._hass, this, this.conf.entity, what);
      Promise.resolve(this._hass.callService(domain, service, data)).catch((err) => {
        console.warn(`floorplan-card: ${domain}.${service} failed`, err);
        undo();
      });
    }
    _render() {
      const st = this._hass.states[this.conf.entity];
      const i = applianceInfo(this._hass, this.conf.entity, this.conf.related);
      const key = JSON.stringify([
        i.state,
        i.progress,
        i.finishAt,
        i.minutesLeft,
        i.door,
        i.program,
        i.programs,
        i.power,
        i.remote,
        i.warnings,
        i.sib,
        st && st.state,
        sending(this.conf.entity)
      ]);
      if (key === this._key) return;
      this._key = key;
      const name = this.conf.name || deviceName(this._hass, this.conf.entity) || st && st.attributes.friendly_name || this.conf.entity;
      const doorName = { open: "Otwarte", closed: "Zamkni\u0119te", locked: "Zablokowane" };
      const ring = i.running ? {
        value: (i.progress ?? 0) / 100,
        big: i.progress !== null ? String(i.progress) : "\u2026",
        unit: i.progress !== null ? "%" : "",
        caption: i.minutesLeft !== null ? `zosta\u0142o ${i.minutesLeft} min` : i.label,
        color: i.state === "pause" ? "#facc15" : "#38bdf8",
        live: i.state !== "pause",
        fx: i.state === "pause" ? null : "bubbles",
        icon: ICONS2[i.kind]
      } : i.finished ? { value: 1, big: "\u2713", caption: "gotowe", color: "#4ade80", icon: ICONS2[i.kind] } : { value: 0, big: "", caption: i.label, color: "#64748b", icon: ICONS2[i.kind] };
      const facts = [
        i.program ? { icon: "mdi:playlist-play", name: "Program", value: i.program } : null,
        i.finishAt ? { icon: "mdi:clock-end", name: "Koniec o", value: i.finishAt } : null,
        i.door ? { icon: i.door === "open" ? "mdi:door-open" : "mdi:door-closed", name: "Drzwi", value: doorName[i.door], warn: i.door === "open" && i.running } : null,
        i.remote === null ? null : { icon: "mdi:remote", name: "Start zdalny", value: i.remote ? "w\u0142\u0105czony" : "wy\u0142\u0105czony" },
        ...i.warnings.map((w) => ({ icon: "mdi:alert-outline", name: w, warn: true }))
      ];
      const sent = sending(this.conf.entity);
      const b = (id, icon, label, primary) => id ? `<button data-press="${escapeHtml(id)}" ${sent ? "disabled" : ""} class="${primary ? "primary" : ""} ${sent === id ? "sent wait" : ""}"><ha-icon icon="${icon}"></ha-icon>${label}</button>` : "";
      const controls = [
        i.state === "pause" ? b(i.buttons.resume, "mdi:play", "Wzn\xF3w", true) : i.running ? b(i.buttons.pause, "mdi:pause", "Pauza", true) : "",
        i.running ? b(i.buttons.stop, "mdi:stop", "Stop") : ""
      ].join("");
      const canStart = !i.running && i.selectId && i.programs.length && i.remote !== false;
      const rest = {
        ...i.sib,
        sensors: i.sib.sensors.filter((x) => !i.used.has(x.id)),
        switches: i.sib.switches.filter((x) => !i.power || x.id !== i.power.id),
        selects: i.sib.selects.filter((x) => x.id !== i.selectId)
      };
      paint(this.shadowRoot, `<style>${STYLE23}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub">${escapeHtml(i.label)}${sent ? " \xB7 wys\u0142ano\u2026" : ""}</div></h2>
          ${i.power ? `<button class="power main ${i.power.on ? "on" : ""}" aria-label="Zasilanie"></button>` : ""}</div>
        ${heroHtml(ring, facts)}
        ${controls ? `<div class="label">Sterowanie</div><div class="btns">${controls}</div>` : ""}
        ${i.programs.length && !i.running ? `<div class="label">${canStart ? "Uruchom program" : "Programy"}</div><div class="chips">${i.programs.map((p) => `<button data-program="${escapeHtml(p)}" class="${(sent ? p === sent : p === i.programValue) ? "on" : ""} ${p === sent ? "sent wait" : ""}" ${canStart && !sent ? "" : "disabled"}>${escapeHtml(programName(p))}</button>`).join("")}</div>${i.remote === false ? '<div class="note">\u017Beby uruchamia\u0107 zdalnie, w\u0142\u0105cz \u201EStart zdalny\u201D na zmywarce.</div>' : ""}` : ""}
        ${siblingsHtml(rest)}`);
      const root = this.shadowRoot;
      const pw = root.querySelector(".power.main");
      if (pw) on(pw, "click", () => this._call("switch", i.power.on ? "turn_off" : "turn_on", { entity_id: i.power.id }));
      root.querySelectorAll("button[data-press]").forEach((x) => on(x, "click", () => this._send(x.dataset.press, "button", "press", { entity_id: x.dataset.press })));
      root.querySelectorAll("button[data-program]").forEach((x) => on(x, "click", () => this._send(x.dataset.program, "select", "select_option", { entity_id: i.selectId, option: x.dataset.program })));
      bindSiblings(root, (d, s, data) => this._call(d, s, data));
    }
  });
}

// www/floorplan/floorplan-card.js
var HOLD_MS = 500;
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
  /* Controls over the plan follow the dashboard's theme. */
  .stage { --fp-solid: var(--card-background-color, #1b2027); --fp-text: var(--primary-text-color, #e6e9ee);
           --fp-chip: color-mix(in srgb, var(--fp-solid) 92%, transparent); --fp-line: color-mix(in srgb, var(--fp-text) 12%, transparent);
           --fp-on-accent: var(--text-primary-color, #fff);
           --fp-day: color-mix(in srgb, var(--fp-solid) 90%, var(--primary-color, #4fa3ff)); }
  .stage.istwin .badge:not(.active) { background: var(--fp-chip); color: var(--fp-text); border-color: var(--fp-line); box-shadow:0 2px 8px rgba(0,0,0,.2); }
  .stage.istwin .badge .lbl { background: var(--fp-chip); color: var(--fp-text); }
  .badge { position:absolute; transform:translate(-50%,-50%); width:38px; height:38px; border-radius:50%;
           border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0; padding:0;
           display:flex; align-items:center; justify-content:center; cursor:pointer;
           box-shadow:0 2px 8px rgba(0,0,0,.45); backdrop-filter: blur(4px); -webkit-tap-highlight-color: transparent;
           transition: background .2s ease, color .2s ease, transform .15s ease; touch-action: manipulation; }
  .badge:hover { transform:translate(-50%,-50%) scale(1.08); }
  .badge ha-icon { --mdc-icon-size:20px; pointer-events:none; }
  .badge.active { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); border-color: transparent; }
  .badge.active.colored { background: var(--on-color); color:#1b2027; box-shadow: 0 2px 8px rgba(0,0,0,.3); }
  .badge.wait ha-icon { animation: fp-wait 1.1s ease-in-out .5s infinite alternate; } /* sent, not confirmed yet */
  @keyframes fp-wait { to { opacity:.4; } }
  .badge .hit { position:absolute; inset:-3px; border-radius:50%; } /* 44 px to touch */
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
  /* Room tags in 3D: small, see-through, readings on the same line ("Sypialnia 21,6\xB0 41%"). */
  .rlabel .t { margin-left:5px; font-weight:600; }
  .rlabel .t:empty { display:none; }
  .room-temp { fill:#ffcf9a; font-weight:600; white-space:pre; text-anchor:middle; dominant-baseline:middle; pointer-events:none; }
  /* 3D: the whole flat shows rooms (name, temperature); a tapped room zooms in and shows its devices. */
  /* Rooms you are not in (all of them on the whole flat): only devices that are on, as small icons
     without labels. The room you flew into shows every device at full size. */
  .stage.istwin .gplate { display:none; }
  /* While the 3D home is being built and the camera flies in, the icons and readings wait, then fade in. */
  .stage.istwin .scene > .badge { transition: opacity .5s ease, background .2s ease, color .2s ease, transform .15s ease; }
  .stage.istwin.twin-wait .scene > .badge, .stage.istwin.twin-wait .rlabel { opacity:0; pointer-events:none; }
  .stage.istwin:not(.focused) .scene > .badge:not(.active), .stage.istwin.focused .scene > .badge.out:not(.active) { display:none; }
  .stage.istwin:not(.focused) .scene > .badge, .stage.istwin.focused .scene > .badge.out { transform: translate(-50%,-50%) scale(.75); }
  .stage.istwin:not(.focused) .scene > .badge .hit, .stage.istwin.focused .scene > .badge.out .hit { inset:-10px; }
  /* Picking lights: every light at full size, nothing else. */
  .stage.istwin.selecting .scene > .badge:not(.light) { display:none; }
  .stage.istwin.selecting .scene > .badge.light:not(.behind) { display:flex; transform: translate(-50%,-50%); }
  .stage.istwin:not(.focused) .scene > .badge:hover, .stage.istwin.focused .scene > .badge.out:hover { transform: translate(-50%,-50%) scale(.8); }
  .stage.istwin:not(.focused) .scene > .badge .lbl, .stage.istwin.focused .scene > .badge.out .lbl { display:none; }
  .stage.istwin .rlabel { display:block; position:absolute; transform:translate(-50%,-100%); pointer-events:auto; cursor:pointer;
                          padding:2px 8px; border-radius:9px; background: var(--fp-chip); color: var(--fp-text);
                          border:1px solid var(--fp-line); font-family:inherit; font-size:13px; font-weight:600; line-height:1.45; white-space:nowrap; transition: opacity .2s; }
  @container (max-width: 520px) { .stage.istwin .rlabel { font-size:12px; padding:1px 6px; } }
  /* A device in the room does not answer. */
  .rlabel .w { display:none; color: color-mix(in srgb, #d98a2b 75%, var(--fp-text)); --mdc-icon-size:14px; vertical-align:-2px; }
  .rlabel.warn .w { display:inline-flex; }
  .rlabel.warn .t:not(:empty) + .w { margin-left:4px; }
  .stage.istwin .rlabel.behind { display:none; }
  /* 3D: no room names (rooms are plain to see), only the readings ("21,6\xB0 41%"); a hint says
     rooms can be tapped. A room without sensors has no tag. */
  .stage.istwin .rlabel .n { display:none; }
  .stage.istwin .rlabel .t { margin-left:0; }
  .stage.istwin .rlabel.empty { display:none; }
  .room-hint { display:none; position:absolute; left:50%; bottom:14px; transform:translateX(-50%); z-index:2; pointer-events:none;
               padding:7px 14px; border-radius:999px; background: var(--fp-chip); color: var(--fp-text); white-space:nowrap; border:1px solid var(--fp-line);
               font-size:13px; font-weight:500; transition: opacity .6s ease, transform .6s ease; }
  .stage.istwin .room-hint { display:block; }
  .stage.selecting .room-hint { display:none; }
  .room-hint.gone { opacity:0; transform: translate(-50%, 8px); }
  /* A tag that would cover a bigger room's tag gives way (the room stays tappable on its floor). */
  .stage.istwin .rlabel.crowded { visibility:hidden; }
  .badge.anim-spin ha-icon { animation: fp-spin 1.4s linear infinite; }
  /* Air conditioner at work: waves of air blowing down from the icon, in the colour of what it does. */
  .badge.anim-ac::before, .badge.anim-ac::after { content:''; position:absolute; left:50%; top:calc(100% - 6px); width:24px; height:9px;
                margin-left:-12px; border:2px solid transparent; border-bottom-color: var(--on-color, #38bdf8);
                border-radius:0 0 50% 50% / 0 0 100% 100%; opacity:0; pointer-events:none; animation: fp-breeze 1.8s ease-out infinite; }
  .badge.anim-ac::after { animation-delay:.9s; }
  @keyframes fp-breeze { 0% { transform: translateY(-4px) scaleX(.55); opacity:0; } 25% { opacity:.95; }
                         100% { transform: translateY(11px) scaleX(1.35); opacity:0; } }
  @media (prefers-reduced-motion: reduce) { .badge.anim-ac::before, .badge.anim-ac::after { animation:none; } }
  .badge.anim-clean ha-icon { animation: fp-wiggle 1.1s ease-in-out infinite; }
  .badge.anim-clean::before { content:''; position:absolute; inset:-6px; border-radius:50%;
                border:2px dashed var(--primary-color, #4fa3ff); animation: fp-spin 4s linear infinite; }
  @keyframes fp-spin { to { transform: rotate(360deg); } }
  @keyframes fp-wiggle { 0%,100% { transform: rotate(-10deg); } 50% { transform: rotate(10deg); } }
  .badge.selected { outline:3px solid var(--home-accent, var(--primary-color, #4fa3ff)); outline-offset:2px; }
  .gplate { position:absolute; transform:translate(-50%,-50%); pointer-events:none; z-index:1; }
  .gplate svg.goo { position:absolute; left:0; top:0; overflow:visible; }
  svg.goo g { fill: #3a4657; transition: fill .3s ease; }
  svg.goo g.active { fill: var(--primary-color, #4fa3ff); }
  .gplate > .badge, .gplate > .badge:hover {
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
  .sel-toggle { width:36px; height:36px; border-radius:10px; cursor:pointer;
                border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0;
                display:flex; align-items:center; justify-content:center; --mdc-icon-size:20px; }
  .stage.selecting .sel-toggle { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .stage.istwin .sel-toggle { display:none; } /* 3D: in the menu */
  .selbar { position:absolute; left:8px; right:8px; bottom:8px; display:none; align-items:center; gap:6px; flex-wrap:wrap;
            padding:8px 10px; border-radius:14px; background: var(--fp-chip); box-shadow:0 6px 20px rgba(0,0,0,.2); z-index:2;
            color: var(--fp-text); border:1px solid var(--fp-line); font-size:.85rem; }
  .stage.selecting .selbar { display:flex; }
  .selbar .cnt { flex:1; min-width:100px; }
  .selbar button { font:inherit; font-size:.8rem; color:inherit; border:0; border-radius:12px; padding:0 12px; min-height:40px; cursor:pointer;
  .selbar button:disabled { opacity:.4; }
                   background: color-mix(in srgb, var(--fp-text) 10%, transparent); }
  .selbar button.primary { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .badge.unavailable { opacity:.45; filter:grayscale(1); }
  .badge.muted { opacity:.6; box-shadow: inset 0 0 0 2px rgba(255,107,107,.7); }
  .badge.pulse::after { content:''; position:absolute; inset:-1px; border-radius:50%;
                        border:2px solid var(--primary-color, #4fa3ff); animation: fp-pulse 1.8s ease-out infinite; }
  @keyframes fp-pulse { from { transform:scale(1); opacity:.9; } to { transform:scale(1.9); opacity:0; } }
  .scene { position:relative; width:100%; }
  /* One toolbar row that wraps on a narrow card: view controls left, full screen / selection right. */
  .stage { container-type:inline-size; }
  .topbar { position:absolute; top:8px; left:8px; right:8px; display:flex; align-items:flex-start; gap:6px; z-index:2;
            pointer-events:none; }
  .topbar button { pointer-events:auto; }
  .view-ctl { display:flex; flex-wrap:wrap; gap:6px; flex:1 1 auto; min-width:0; align-items:center; }
  .ctl-right { display:flex; gap:6px; flex:none; margin-left:auto; }
  .topbar .tb { min-width:44px; height:44px; padding:0; border-radius:14px; cursor:pointer; box-sizing:border-box;
                display:inline-flex; align-items:center; justify-content:center; --mdc-icon-size:22px;
                font:inherit; font-size:14px; font-weight:600; color: var(--fp-text); background: var(--fp-chip); border:1px solid var(--fp-line); }
  .topbar .tb ha-icon { display:inline-flex; }
  .topbar .v-back { padding:0 14px 0 10px; gap:8px; max-width:100%; }
  .stage:not(.istwin) .topbar .v-back, .stage:not(.focused):not(.moved) .topbar .v-back { display:none; }
  .v-back .vt { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .v-back .vr { font-weight:500; opacity:.75; white-space:nowrap; }
  /* What is used now and then: walls, turning, picking lights. */
  .stage:not(.istwin) .v-more { display:none; }
  .v-menu { position:absolute; top:52px; right:0; width:min(264px, 100%); box-sizing:border-box; padding:12px; border-radius:18px; display:none;
            flex-direction:column; gap:10px; pointer-events:auto; color: var(--fp-text); background: var(--fp-solid); border:1px solid var(--fp-line);
            box-shadow:0 10px 30px rgba(20,25,50,.18); font-size:14px; }
  .stage.istwin .v-menu.open { display:flex; }
  .v-menu .mh { font-size:12px; font-weight:600; opacity:.7; margin-bottom:-4px; }
  .v-menu .seg { display:flex; gap:4px; }
  .v-menu button { flex:1 1 0; min-width:0; min-height:44px; padding:0 8px; border:0; border-radius:12px; cursor:pointer; font:inherit; font-size:13px; font-weight:600;
                   color: var(--fp-text); background: color-mix(in srgb, var(--fp-text) 8%, transparent);
                   display:flex; align-items:center; justify-content:center; gap:6px; --mdc-icon-size:18px; }
  .v-menu button.on { background: var(--primary-color, #4fa3ff); color: var(--fp-on-accent); }
  /* Digital twin: the three.js canvas under the badges, which follow the projected points. */
  .twin-host { display:none; }
  .stage.istwin { aspect-ratio: var(--ar); overflow:hidden; touch-action:none;
                  background: var(--fp-day); transition: background-color .6s ease; }
  .stage.istwin.night { background:#1c2130; }
  @media (max-width: 600px) { .stage.istwin { aspect-ratio: 0.95; } }
  .stage.istwin .twin-host { display:block; position:absolute; inset:0; }
  .twin-host canvas { display:block; width:100%; height:100%; cursor:grab; }
  .twin-host canvas:active { cursor:grabbing; }
  .stage.istwin .scene { position:absolute; inset:0; pointer-events:none; }
  .stage.istwin .scene > svg { display:none; }
  .stage.istwin .scene > .badge { pointer-events:auto; }
  .stage.istwin .badge.behind { display:none; }
  .twin-status { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); padding:6px 14px; border-radius:14px; max-width:88%; box-sizing:border-box;
                 background: var(--fp-chip); color: var(--fp-text); border:1px solid var(--fp-line); font-size:13px; font-weight:500; text-align:center; pointer-events:none; }
  .twin-status:empty { display:none; }
  .retry { display:block; margin:8px auto 4px; min-height:44px; padding:0 18px; border:0; border-radius:14px; cursor:pointer; pointer-events:auto;
           font:inherit; font-weight:600; background: var(--primary-color, #4fa3ff); color: var(--text-primary-color, #fff); }
  .view-ctl .pv-note { font-size:12px; color: var(--fp-text); padding:4px 8px; border-radius:8px; background: var(--fp-chip); }
  /* Full screen: the card fills the screen (native fullscreen where the browser allows it). */
  /* Full screen: the card moves into a modal <dialog> (the browser's top layer, above everything
     Home Assistant draws); its popups open inside it. */
  .fs-dialog { padding:0; border:0; margin:0; width:100vw; height:100vh; height:100dvh; max-width:100vw; max-height:100vh;
               max-height:100dvh; background: var(--ha-card-background, #1b2027); color:inherit; overflow:hidden; }
  .fs-dialog::backdrop { background:#000; }
  /* Phones: keep clear of the status bar, notch and home bar (the app's own insets where it sets them),
     and on touch screens leave a finger's room at the top even when the system reports no inset. */
  .fs-dialog { box-sizing:border-box;
    padding: max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px))
             max(env(safe-area-inset-right, 0px), var(--safe-area-inset-right, 0px))
             max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px))
             max(env(safe-area-inset-left, 0px), var(--safe-area-inset-left, 0px)); }
  @media (pointer: coarse) {
    .fs-dialog { padding-top: max(28px, env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px)); }
  }
  /* A phone: the 3D card takes the screen's height under Home Assistant's header (mini player included). */
  @media (max-width: 600px) {
    ha-card.tall:not(.fs) { display:flex; flex-direction:column;
      height: calc(100vh - var(--header-height, 56px) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px - var(--home-dock-space, 0px));
      height: calc(100dvh - var(--header-height, 56px) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px - var(--home-dock-space, 0px)); }
    ha-card.tall:not(.fs) .stage.istwin { flex:1; min-height:0; aspect-ratio:auto; }
  }
  /* A computer: the 2D plan is never taller than the screen either; narrower, centred. */
  @media (min-width: 601px) {
    ha-card:not(.fs) .stage:not(.istwin) > .scene {
      max-width: calc((100vh - var(--header-height, 56px) - 24px) * var(--plan-ar, 10));
      max-width: calc((100dvh - var(--header-height, 56px) - 24px) * var(--plan-ar, 10)); margin: 0 auto; }
  }
  /* A computer: the 3D view never grows taller than the screen (a wide panel view would need scrolling). */
  @media (min-width: 601px) {
    ha-card.tall:not(.fs) .stage.istwin {
      max-height: calc(100vh - var(--header-height, 56px) - 24px - var(--fp-mini, 0px) - var(--home-dock-space, 0px));
      max-height: calc(100dvh - var(--header-height, 56px) - 24px - var(--fp-mini, 0px) - var(--home-dock-space, 0px)); }
  }
  ha-card.fs { height:100%; border-radius:0; display:flex; flex-direction:column; margin:0; }
  ha-card.fs .stage { flex:1; min-height:0; aspect-ratio:auto; overflow:hidden; container-type:size; }
  ha-card.fs .stage:not(.istwin) .scene { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%);
                                          width:min(100cqw, calc(100cqh * var(--plan-ar, 1))); }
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
  .mini button.pp { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .error { padding:16px; color: var(--error-color, #ff6b6b); }
  .loading { padding:40px 16px; text-align:center; color: var(--secondary-text-color, #9aa4b1); font-size:.9rem; }
  .debug { position:absolute; left:8px; bottom:8px; padding:4px 10px; border-radius:8px; font:12px monospace;
           background:rgba(0,0,0,.7); color:#ffd166; pointer-events:none; }
` + PLAN_PIGMENT;
var POPUP_STYLE = `
  .fp-pop { position:fixed; z-index:9999; left:0; top:0; animation: fp-pop .14s ease-out; }
  /* The dashboard card's own colours (copied from the plan: this sits in the page's body). */
  .fp-dialog { position:relative; box-sizing:border-box; width:min(340px, calc(100vw - 16px));
               max-height:min(72vh, 520px); overflow:auto; padding:14px; border-radius:20px;
               color: var(--primary-text-color, #e6e9ee); background: var(--card-background-color, #1b2027);
               border:1px solid color-mix(in srgb, var(--primary-text-color, #e6e9ee) 10%, transparent);
               box-shadow: 0 18px 50px rgba(15,20,45,.28); overscroll-behavior: contain; }
  .fp-dialog.wide { width:min(600px, calc(100vw - 16px)); max-height:min(88vh, 640px); }
  .fp-arrow { position:absolute; width:14px; height:14px; background: var(--card-background-color, #1b2027);
              border:1px solid color-mix(in srgb, var(--primary-text-color, #e6e9ee) 10%, transparent); transform: rotate(45deg); }
  .fp-pop.top .fp-arrow { bottom:-7px; left: calc(var(--arrow) - 7px); border-top:0; border-left:0; }
  .fp-pop.bottom .fp-arrow { top:-7px; left: calc(var(--arrow) - 7px); border-bottom:0; border-right:0; }
  .fp-pop.right .fp-arrow { left:-7px; top: calc(var(--arrow) - 7px); border-top:0; border-right:0; }
  .fp-pop.left .fp-arrow { right:-7px; top: calc(var(--arrow) - 7px); border-bottom:0; border-left:0; }
  .fp-pop.top .fp-arrow, .fp-pop.bottom .fp-arrow, .fp-pop.left .fp-arrow, .fp-pop.right .fp-arrow { z-index:1; }
  .fp-close { position:absolute; top:6px; right:6px; width:40px; height:40px; border-radius:50%; border:0; z-index:2;
              background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 7%, transparent); color: var(--primary-text-color, #e6e9ee); cursor:pointer;
              display:flex; align-items:center; justify-content:center; --mdc-icon-size:18px; }
  .fp-pop.sheet { left:0 !important; right:0; top:auto !important; bottom:0; animation: fp-sheet .2s ease-out; }
  .fp-pop.sheet .fp-dialog { width:100vw; max-height:60vh; border-radius:20px 20px 0 0; padding:16px 16px calc(20px + env(safe-area-inset-bottom, 0px)); }
  .fp-pop.sheet .fp-arrow { display:none; }
  .fp-pop.sheet .fp-dialog::before { content:''; display:block; width:40px; height:4px; border-radius:2px;
              background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 22%, transparent); margin:-6px auto 10px; }
  @keyframes fp-pop { from { opacity:0; transform: scale(.96); } }
  @keyframes fp-sheet { from { transform: translateY(100%); } }
`;
var TWINS = /* @__PURE__ */ new Map();
var TWIN_KEEP_MS = 10 * 60 * 1e3;
var twinScriptFails = 0;
function dropTwin(t) {
  t.gone = true;
  clearTimeout(t.releaseTimer);
  if (TWINS.get(t.url) === t) TWINS.delete(t.url);
  if (t.api) t.api.dispose();
  t.host.remove();
  t.status.remove();
}
function swallowClick() {
  const stop = (e) => {
    if (e.detail !== 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    done();
  };
  const done = () => {
    window.removeEventListener("click", stop, true);
    window.removeEventListener("pointerdown", done, true);
  };
  window.addEventListener("click", stop, true);
  setTimeout(() => window.addEventListener("pointerdown", done, true));
}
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
    return { mode: "2d", entities: [] };
  }
  setConfig(config) {
    if (!config) throw new Error("floorplan-card: brak konfiguracji");
    if (!Array.isArray(config.entities === void 0 ? [] : config.entities)) throw new Error('floorplan-card: "entities" musi by\u0107 list\u0105');
    const entities = (config.entities || []).map(fixPoint);
    if (Array.isArray(config.objects)) config = { ...config, objects: config.objects.map(fixPoint) };
    entities.forEach((e, i) => {
      if (!e || !e.entity || typeof e.x !== "number" || typeof e.y !== "number") {
        throw new Error(`floorplan-card: encja #${i + 1} wymaga p\xF3l "entity", "x" i "y"`);
      }
    });
    const prev = this._config;
    this._config = { ...config, entities: linkObjectEntities(entities, config.objects) };
    this.maEntryId = config.ma_config_entry_id || null;
    const source = this._sourceKey(config);
    if (this._basePlan && prev && source === this._sourceKey(prev)) {
      this._plan = withRoomNames(this._basePlan, this._config);
      this._render();
      return;
    }
    this._plan = null;
    this._basePlan = null;
    this._load();
  }
  // What the plan comes from: the Sweet Home file (model), or an older plan_data / plan.json.
  _sourceKey(config) {
    const model = configModel(config);
    if (model) return `model:${modelUrl(model)}`;
    return config.plan_data || config.plan || null;
  }
  set hass(hass) {
    followLook(this, hass);
    const prev = this._hass;
    this._hass = live(hass, this);
    hass = this._hass;
    if (this._popup) this._popup.content.hass = hass;
    if (prev && this._watched && this._watched.every((id) => prev.states[id] === hass.states[id])) return;
    this._updateBadges();
  }
  // Entities whose state the card shows.
  _watchList() {
    const c = this._config;
    const ids2 = /* @__PURE__ */ new Set(["sun.sun"]);
    for (const e of c.entities) {
      ids2.add(e.entity);
      if (e.power_entity) ids2.add(e.power_entity);
      for (const r of [].concat(e.related || [])) if (typeof r === "string") ids2.add(r);
    }
    for (const id of Object.values(c.room_temperatures || {})) ids2.add(id);
    for (const id of Object.values(c.room_humidities || {})) ids2.add(id);
    for (const id of [...ids2]) {
      const st = this._hass && this._hass.states[id];
      for (const m of st && st.attributes && st.attributes.group_members || []) ids2.add(m);
    }
    return [...ids2];
  }
  _state(id) {
    return this._hass && this._hass.states[id];
  }
  get hass() {
    return this._hass;
  }
  getCardSize() {
    return 6;
  }
  async _load() {
    const config = this._config;
    const key = this._sourceKey(config);
    this.shadowRoot.innerHTML = `<style>${CARD_STYLE}</style><ha-card><div class="stage"></div><div class="mini"></div></ha-card>`;
    this._miniKey = null;
    const card = this.shadowRoot.querySelector("ha-card");
    if (this._fs) {
      this._fs = false;
      this._fsDialog = null;
      if (this._fsNative && document.fullscreenElement) document.exitFullscreen().catch(() => {
      });
      this._fsNative = false;
    }
    const fail = (msg) => {
      if (this._sourceKey(this._config) !== key) return;
      this._loadFailed = true;
      card.innerHTML = `<div class="error">${escapeHtml(msg)}<button class="retry">Spr\xF3buj ponownie</button></div>`;
      card.querySelector(".retry").addEventListener("click", () => this._load());
    };
    this._loadFailed = false;
    let base = null;
    const model = configModel(config);
    if (model) {
      const stage = card.querySelector(".stage");
      const quick = cachedModel(model);
      if (quick) {
        this._model = quick;
        this._basePlan = quick.plan;
        this._plan = withRoomNames(quick.plan, this._config);
        this._render();
        loadModel(model).then((m) => {
          if (this._sourceKey(this._config) !== key) return;
          const changed = m.sig !== quick.sig;
          this._model = m;
          if (changed) {
            this._disposeTwin();
            this._basePlan = m.plan;
            this._plan = withRoomNames(m.plan, this._config);
            this._render();
          }
        }).catch((err) => console.warn("floorplan-card: model check failed", err));
        return;
      }
      stage.innerHTML = '<div class="loading">Wczytywanie modelu Sweet Home\u2026</div>';
      try {
        this._model = await loadModel(model, {
          onProgress: (i, n3) => {
            stage.firstChild.textContent = `Pierwsze wczytanie modelu: meble ${i}/${n3}\u2026`;
          }
        });
      } catch (err) {
        fail(err.message);
        return;
      }
      base = this._model.plan;
    } else if (config.plan_data) {
      this._model = null;
      base = config.plan_data;
    } else if (config.plan) {
      this._model = null;
      try {
        const res = await fetch(config.plan, { cache: "no-cache" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        base = await res.json();
      } catch (err) {
        fail(`Nie uda\u0142o si\u0119 wczyta\u0107 planu: ${config.plan} (${err.message})`);
        return;
      }
    } else {
      card.innerHTML = '<div class="empty">Podaj w edytorze karty plik modelu Sweet Home 3D (.sh3d).</div>';
      return;
    }
    if (config.mode === "3d" && !model) {
      card.innerHTML = '<div class="empty">Karta 3D potrzebuje pliku modelu Sweet Home 3D (.sh3d): podaj go w edytorze karty.</div>';
      return;
    }
    if (this._sourceKey(this._config) !== key) return;
    this._basePlan = base;
    this._plan = withRoomNames(base, this._config);
    this._render();
  }
  _render() {
    const stage = this.shadowRoot.querySelector(".stage");
    this._clearGroups();
    this._twinShown = false;
    if (this._twin && (!this._model || this._twin.url !== this._model.url)) this._disposeTwin();
    this._vb = null;
    this._groupKey = null;
    const glows = this._config.entities.filter((c) => typeof moduleFor(c).glow === "function").map((c) => ({ id: c.entity, x: c.x, y: c.y }));
    stage.innerHTML = `<div class="scene">${renderPlanSvg(this._furniturePlan(), { glows, furniture: this._config.furniture !== false })}</div>`;
    const scene = stage.querySelector(".scene");
    this._drawObjects(stage.querySelector("svg.plan"));
    this._glows = [...stage.querySelectorAll("circle.glow")].map((circle) => {
      const grad = stage.querySelector(circle.getAttribute("fill").replace(/^url\((.*)\)$/, "$1"));
      const conf = this._config.entities.find((c) => c.entity === circle.dataset.entity);
      return { circle, conf, stops: grad ? [...grad.querySelectorAll("stop")] : [], entity: circle.dataset.entity };
    });
    const vb = viewBox(this._plan);
    for (const lbl of stage.querySelectorAll("svg .room-label")) {
      const tag = document.createElement("div");
      tag.className = "rlabel empty";
      this._roomAreas = null;
      tag.dataset.roomId = lbl.dataset.roomId;
      const room = this._plan.rooms.find((r) => r.id === lbl.dataset.roomId);
      tag.innerHTML = '<span class="n"></span><span class="t"></span><span class="w" title="Urz\u0105dzenie nie odpowiada"><ha-icon icon="mdi:alert-circle-outline"></ha-icon></span>';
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
      btn.innerHTML = '<ha-icon></ha-icon><i class="hit"></i>';
      btn.classList.toggle("light", moduleFor(conf) === lightModule);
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
      if (this._viewState().mode === "3d" && room && room.classList.contains("rlabel")) this._focusRoom(room.dataset.roomId);
    });
    this._selected = this._selected || /* @__PURE__ */ new Set();
    this._bindSelection(stage);
    if (this._focus && !this._plan.rooms.some((r) => r.id === this._focus)) this._focus = null;
    this._setupView(stage, vb);
    this._updateBadges();
  }
  // ---- views: the 2D plan and the 3D twin ----
  _viewState() {
    if (!this._view) {
      let saved = {};
      try {
        saved = JSON.parse(localStorage.getItem("floorplan-card-view") || "{}");
      } catch (e) {
        saved = {};
      }
      const c = this._config;
      const mode = saved.mode || c.view;
      this._view = {
        mode: mode === "3d" || mode === "twin" ? "3d" : "2d",
        level: saved.level || (WALL_LEVELS[c.walls] ? c.walls : "medium")
      };
    }
    const kind = this._cardMode();
    if (kind !== "both") this._view.mode = kind;
    if (this._view.mode === "3d" && (!this._model || this._inPreview())) this._view.mode = "2d";
    return this._view;
  }
  // The card's preview in Home Assistant's card editor. It shows the 2D plan only: the dashboard card
  // behind the dialog keeps its 3D scene, and a phone runs out of graphics memory with two of them
  // (each move of an icon in the editor would also rebuild the preview's lights and shadows).
  _inPreview() {
    if (this.preview === true) return true;
    if (this._previewChecked !== void 0 && this.isConnected) return this._previewChecked;
    let n3 = this;
    let found = false;
    for (let i = 0; i < 60 && n3; i++) {
      if (/^hui-(dialog-edit-card|card-preview|section-preview|dialog-create-card|card-picker)$/.test(n3.localName || "")) {
        found = true;
        break;
      }
      n3 = n3.parentNode || n3.host;
    }
    if (this.isConnected) this._previewChecked = found;
    return found;
  }
  // What this card shows: '2d', '3d', or 'both' (older configs: a 2D/3D switch).
  _cardMode() {
    const m = this._config && this._config.mode;
    return m === "2d" || m === "3d" ? m : "both";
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
    stage.style.setProperty("--plan-ar", `${(vb.w / vb.h).toFixed(3)}`);
    stage.style.setProperty("--plan-ar", `${(vb.w / vb.h).toFixed(4)}`);
    const topbar = document.createElement("div");
    topbar.className = "topbar";
    const right = document.createElement("div");
    right.className = "ctl-right";
    const fsBtn = document.createElement("button");
    fsBtn.className = "tb fs-btn";
    fsBtn.addEventListener("click", () => this._setFullscreen(!this._fs));
    right.appendChild(fsBtn);
    const sel = stage.querySelector(".sel-toggle");
    if (sel) {
      sel.classList.add("tb");
      right.appendChild(sel);
    }
    const ctl = document.createElement("div");
    ctl.className = "view-ctl";
    const kind = this._cardMode();
    const has3d = !!this._model && kind !== "2d" && !this._inPreview();
    ctl.innerHTML = has3d ? `${kind === "both" ? '<button class="tb v-mode" title="Widok 2D / 3D"></button>' : ""}
        <button class="tb v-back" title="Poka\u017C ca\u0142e mieszkanie"><ha-icon icon="mdi:arrow-left"></ha-icon><span class="vt"></span><span class="vr"></span></button>` : this._model && kind !== "2d" ? '<span class="pv-note">Podgl\u0105d 2D \xB7 model 3D zobaczysz na pulpicie</span>' : "";
    if (has3d) {
      const more = document.createElement("button");
      more.className = "tb v-more";
      more.title = "Wi\u0119cej";
      more.setAttribute("aria-label", "Wi\u0119cej");
      more.setAttribute("aria-expanded", "false");
      more.innerHTML = '<ha-icon icon="mdi:dots-horizontal"></ha-icon>';
      right.appendChild(more);
      const menu = document.createElement("div");
      menu.className = "v-menu";
      menu.innerHTML = `<div class="mh">\u015Aciany</div>
        <div class="seg">${Object.keys(WALL_LEVELS).map((l) => `<button class="v-level" data-level="${l}">${LEVEL_NAMES[l]}</button>`).join("")}</div>
        <div class="mh">Obr\xF3t</div>
        <div class="seg"><button class="v-rot" data-dir="-1"><ha-icon icon="mdi:rotate-left"></ha-icon>W lewo</button><button class="v-rot" data-dir="1"><ha-icon icon="mdi:rotate-right"></ha-icon>W prawo</button></div>
        ${this._lightIds().length > 1 ? '<button class="m-select"><ha-icon icon="mdi:checkbox-multiple-marked-outline"></ha-icon>Zaznacz kilka \u015Bwiate\u0142</button>' : ""}`;
      topbar.appendChild(menu);
      const open = (on2) => {
        menu.classList.toggle("open", on2);
        more.setAttribute("aria-expanded", String(on2));
      };
      more.addEventListener("click", () => open(!menu.classList.contains("open")));
      stage.addEventListener("pointerdown", (e) => {
        if (!e.composedPath().some((n3) => n3 === menu || n3 === more)) open(false);
      });
      const pick = menu.querySelector(".m-select");
      if (pick) pick.addEventListener("click", () => {
        open(false);
        this._setSelecting(true);
      });
    }
    topbar.append(ctl, right);
    stage.appendChild(topbar);
    this._syncFullscreenButton();
    if (has3d) {
      if (kind === "both") ctl.querySelector(".v-mode").addEventListener("click", () => {
        const v = this._viewState();
        v.mode = v.mode === "2d" ? "3d" : "2d";
        this._saveView();
        this._applyView();
      });
      ctl.querySelector(".v-back").addEventListener("click", () => this._goHome());
      topbar.querySelectorAll(".v-level").forEach((b) => b.addEventListener("click", () => {
        this._viewState().level = b.dataset.level;
        this._saveView();
        if (this._twin && this._twin.api) this._twin.api.setLevel(b.dataset.level);
        this._applyView();
      }));
      topbar.querySelectorAll(".v-rot").forEach((b) => b.addEventListener("click", () => {
        if (this._twin && this._twin.api) this._twin.api.rotate(Number(b.dataset.dir) * 45);
      }));
    }
    if (this._ro) this._ro.disconnect();
    if (typeof ResizeObserver !== "undefined") {
      this._ro = new ResizeObserver(() => {
        if (this._viewState().mode === "3d") {
          if (this._twin && this._twin.api) this._twin.api.resize();
        } else this._layoutGroups();
        this._updateBadges();
      });
      this._ro.observe(stage);
    }
    this._applyView();
  }
  _applyView() {
    const stage = this.shadowRoot.querySelector(".stage");
    if (!stage || !this._vb) return;
    const v = this._viewState();
    const is3d = v.mode === "3d";
    stage.classList.toggle("istwin", is3d);
    const haCard = this.shadowRoot.querySelector("ha-card");
    if (haCard) haCard.classList.toggle("tall", is3d && this._config.full_height !== false && !this._inPreview());
    const t = this._twin;
    stage.classList.toggle("twin-wait", is3d && !(t && t.api && t.api.shown && t.api.shown()));
    stage.classList.toggle("focused", !!this._focus && is3d);
    for (const { btn } of this._badges.values()) btn.classList.toggle("out", btn.dataset.room !== (this._focus || ""));
    const ctl = stage.querySelector(".view-ctl");
    const modeBtn = ctl && ctl.querySelector(".v-mode");
    if (modeBtn) modeBtn.textContent = is3d ? "2D" : "3D";
    stage.querySelectorAll(".v-level").forEach((b) => b.classList.toggle("on", b.dataset.level === v.level));
    this._updateBack();
    this._layoutGroups();
    if (is3d) {
      const entering = !this._twinShown;
      this._showTwin(stage);
      if (entering && !this._focus && this._twin && this._twin.loaded) this._showRoomHint(stage);
    } else if (this._twinShown) this._hideTwin();
  }
  // A short hint when the whole flat appears in 3D: tap a room to see its devices.
  _showRoomHint(stage, text = "Dotknij pokoju, \u017Ceby zobaczy\u0107 urz\u0105dzenia") {
    let hint = stage.querySelector(".room-hint");
    if (!hint) {
      hint = document.createElement("div");
      hint.className = "room-hint";
      stage.appendChild(hint);
    }
    hint.textContent = text;
    hint.classList.remove("gone");
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => hint.classList.add("gone"), 3500);
  }
  // The way back: from a room (its name and readings on the button), or after moving the camera.
  _goHome() {
    const t = this._twin;
    if (t) t.moved = false;
    if (this._focus) this._focusRoom(null);
    else {
      if (t && t.api) t.api.focusHome();
      this._applyView();
    }
  }
  _updateBack() {
    const stage = this.shadowRoot.querySelector(".stage");
    const b = stage && stage.querySelector(".v-back");
    if (!b) return;
    stage.classList.toggle("moved", !!(this._twin && this._twin.moved));
    const room = this._focus && this._plan.rooms.find((r) => r.id === this._focus);
    const tag = room && [...stage.querySelectorAll(".rlabel")].find((x) => x.dataset.roomId === room.id);
    const set = (sel, text) => {
      const el = b.querySelector(sel);
      if (el.textContent !== text) el.textContent = text;
    };
    set(".vt", room && room.name || "Ca\u0142e mieszkanie");
    set(".vr", tag ? tag.querySelector(".t").textContent : "");
  }
  // Flies into a room (its devices appear) or, with null, back out to the whole flat.
  _focusRoom(id) {
    if ((id || null) === (this._focus || null)) return;
    this._focus = id || null;
    this._focusedAt = performance.now();
    if (this._twin) {
      this._twin.focus = this._focus;
      if (!id) this._twin.moved = false;
    }
    const hint = this.shadowRoot.querySelector(".room-hint");
    if (hint) hint.classList.add("gone");
    const t = this._twin;
    const room = id && this._plan.rooms.find((r) => r.id === id);
    if (t && t.api) {
      if (room) t.api.focusRoom(room.points);
      else t.api.focusHome();
    }
    this._applyView();
  }
  // ---- digital twin (three.js, loaded on demand from floorplan-twin.js) ----
  _twinScript() {
    return this._config.twin_script || new URL(`./floorplan-twin.js?v=${CARD_VERSION}`, import.meta.url).href;
  }
  _showTwin(stage) {
    let t = this._twin;
    if (!t) {
      let kept = TWINS.get(this._model.url);
      if (kept && (!kept.owner || !kept.owner.isConnected) && (kept.failed || kept.api && kept.api.lost())) {
        dropTwin(kept);
        kept = null;
      }
      if (kept && (!kept.owner || !kept.owner.isConnected || kept.owner === this)) {
        clearTimeout(kept.releaseTimer);
        t = this._twin = kept;
        t.owner = this;
        if (t.focus && this._plan.rooms.some((r) => r.id === t.focus)) this._focus = t.focus;
        else if (t.api && t.focus) t.api.focusHome();
        t.focus = this._focus || null;
        t.daylightKey = null;
        stage.classList.toggle("focused", !!this._focus);
        for (const { btn } of this._badges.values()) btn.classList.toggle("out", btn.dataset.room !== (this._focus || ""));
      }
    }
    if (!t) {
      const host = document.createElement("div");
      host.className = "twin-host";
      const status = document.createElement("div");
      status.className = "twin-status";
      status.textContent = "Wczytywanie modelu 3D\u2026";
      t = this._twin = { url: this._model.url, host, status, api: null, owner: this, focus: null };
      TWINS.set(t.url, t);
      let script = this._twinScript();
      if (twinScriptFails) script += `${script.includes("?") ? "&" : "?"}try=${twinScriptFails}`;
      const failed = (msg) => {
        if (t.gone) return;
        t.failed = true;
        status.innerHTML = `${escapeHtml(msg)}<button class="retry">Spr\xF3buj ponownie</button>`;
        status.querySelector(".retry").addEventListener("click", () => t.owner && t.owner._rebuildTwin());
      };
      const model = this._model;
      const conf = this._config;
      const level2 = this._viewState().level;
      import(
        /* @vite-ignore */
        script
      ).then((mod) => {
        if (t.gone) return;
        t.api = mod.createTwin(host, {
          url: t.url,
          buffer: model.buffer || void 0,
          level: level2,
          shadows: conf.twin_shadows !== false,
          intro: conf.intro !== false,
          // The same top view on every screen: a small tilt from straight down.
          tilt: conf.tilt ?? 18,
          rotation: conf.rotation || 0,
          onFrame: () => t.owner && t.owner._placeTwinBadges(),
          onPick: (pt) => {
            const o2 = t.owner;
            if (!o2 || performance.now() - (o2._outsideAt || -1e4) < 700) return;
            const id = pt ? roomAt(o2._plan.rooms, pt.x, pt.y, 0) : null;
            if (o2._roomPicker) {
              if (id) o2._roomPicker(id);
            } else if (!o2._selecting) o2._focusRoom(id);
          },
          onMove: () => {
            t.moved = true;
            if (t.owner) t.owner._updateBack();
          },
          // Usually the graphics come back by themselves in a moment; if not, build the scene again.
          onLost: () => setTimeout(() => {
            if (!t.gone && t.owner && t.api.lost() && document.visibilityState !== "hidden") t.owner._rebuildTwin();
          }, 3e3),
          onStatus: (s) => {
            if (s.phase === "models") status.textContent = `Modele mebli: ${s.done}/${s.total}`;
            else if (s.phase === "download") status.textContent = "Pobieranie modelu\u2026";
            else if (s.phase === "done") {
              status.textContent = "";
              t.loaded = true;
              const o2 = t.owner;
              const st = o2 && o2.shadowRoot.querySelector(".stage");
              if (o2 && st && !o2._focus && o2._viewState().mode === "3d") o2._showRoomHint(st);
            } else if (s.phase === "objects") status.textContent = `Obiekty 3D: ${s.errors.join("; ")}`;
          }
        });
        t.api.ready.catch((err) => {
          failed(`Nie uda\u0142o si\u0119 wczyta\u0107 modelu 3D: ${err.message}`);
        });
        const o = t.owner;
        if (!o) return;
        t.api.setLevel(o._viewState().level);
        o._syncTwinObjects();
        o._updateTwinLights();
        o._updateDaylight();
        t.api.resize();
      }).catch((err) => {
        twinScriptFails += 1;
        failed(`Nie uda\u0142o si\u0119 wczyta\u0107 ${script.split("?")[0].split("/").pop()}: ${err.message}`);
      });
    }
    if (t.host.parentNode !== stage) stage.insertBefore(t.host, stage.firstChild);
    if (t.status.parentNode !== stage) stage.appendChild(t.status);
    this._twinShown = true;
    if (t.api) {
      t.api.setLevel(this._viewState().level);
      t.api.resize();
      this._syncTwinObjects();
    }
    this._placeTwinBadges();
  }
  // Objects added in the card (config `objects`), placed in the twin from their model files.
  _syncTwinObjects() {
    const t = this._twin;
    if (!t || !t.api || !t.api.setObjects) return;
    const list = (this._config.objects || []).filter((o) => o && o.model).map((o) => ({ ...o, url: modelUrl(o.model) }));
    t.api.setObjects(list).then(() => {
      if (t.status.textContent.startsWith("Obiekty 3D") && !t.api.info().objectErrors.length) t.status.textContent = "";
    });
  }
  // Badges stand on their entity's spot in the twin, a little above the floor.
  _placeTwinBadges() {
    const t = this._twin;
    if (!this._twinShown || !t || !t.api) return;
    const stage = this.shadowRoot.querySelector(".stage");
    if (stage) stage.classList.toggle("twin-wait", !!(t.api.shown && !t.api.shown()));
    for (const { btn, conf } of this._badges.values()) {
      const top = conf.object && t.api.objectTop ? t.api.objectTop(conf.object) : null;
      const z = top !== null ? top + 25 : typeof conf.z === "number" ? conf.z : 110;
      const p = t.api.project(conf.x, conf.y, z);
      btn.classList.toggle("behind", !p);
      if (!p) continue;
      btn.style.left = `${p.x.toFixed(1)}px`;
      btn.style.top = `${p.y.toFixed(1)}px`;
    }
    const cut = (this._plan.wallHeight || 250) * (WALL_LEVELS[this._viewState().level] || 1);
    for (const tag of this.shadowRoot.querySelectorAll(".rlabel:not(.empty)")) {
      const p = t.api.project(Number(tag.dataset.x), Number(tag.dataset.y), cut + 15);
      tag.classList.toggle("behind", !p);
      if (!p) continue;
      tag.style.left = `${p.x.toFixed(1)}px`;
      tag.style.top = `${p.y.toFixed(1)}px`;
    }
    this._declutterTags();
  }
  // Room tags never cover each other: bigger rooms first; a smaller room's tag moves up or down
  // a little, or hides when there is no room for it.
  _declutterTags() {
    const tags = [...this.shadowRoot.querySelectorAll(".stage.istwin .rlabel:not(.behind):not(.empty)")];
    if (!tags.length) return;
    if (!this._roomAreas) {
      this._roomAreas = new Map((this._plan.rooms || []).map((r) => {
        let a = 0;
        r.points.forEach(([x1, y1], i) => {
          const [x2, y2] = r.points[(i + 1) % r.points.length];
          a += x1 * y2 - x2 * y1;
        });
        return [r.id, Math.abs(a / 2)];
      }));
    }
    tags.sort((a, b) => (this._roomAreas.get(b.dataset.roomId) || 0) - (this._roomAreas.get(a.dataset.roomId) || 0));
    const placed = [];
    const hits = (r) => placed.some((q) => r.left < q.right + 2 && q.left < r.right + 2 && r.top < q.bottom + 1 && q.top < r.bottom + 1);
    for (const tag of tags) {
      tag.classList.remove("crowded");
      tag.style.marginTop = "";
      const base = tag.getBoundingClientRect();
      let rect = null;
      for (const dy of [0, -(base.height + 2), base.height + 2]) {
        const r = { left: base.left, right: base.right, top: base.top + dy, bottom: base.bottom + dy };
        if (!hits(r)) {
          rect = r;
          if (dy) tag.style.marginTop = `${dy}px`;
          break;
        }
      }
      if (rect) placed.push(rect);
      else tag.classList.add("crowded");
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
      tag.style.marginTop = "";
      tag.classList.remove("behind", "crowded");
    }
  }
  // Room readings (room_temperatures / room_humidities: { room id: entity }) with their units,
  // under the room name on the 2D plan and on the room tags in 3D.
  _updateRoomTemps() {
    const temps = this._config.room_temperatures || {};
    const hums = this._config.room_humidities || {};
    const root = this.shadowRoot;
    const st = (id) => id && this._hass.states[id];
    const text = (room) => [temperatureText(st(temps[room])), humidityText(st(hums[room]))].filter(Boolean).join("  \xB7  ");
    for (const tag of root.querySelectorAll(".rlabel")) {
      const t = text(tag.dataset.roomId).replace(/ °C/g, "\xB0").replace(/ %/g, "%").replace(/\s+·\s+/g, " ");
      const warn = [...this._badges.values()].some(({ btn, conf }) => {
        if (btn.dataset.room !== tag.dataset.roomId) return false;
        const s = st(conf.entity);
        return !s || s.state === "unavailable";
      });
      const el = tag.querySelector(".t");
      if (el.textContent !== t || tag.classList.contains("warn") !== warn) {
        el.textContent = t;
        tag.classList.toggle("warn", warn);
        tag.classList.toggle("empty", !t && !warn);
        if (this._twinShown) this._placeTwinBadges();
      }
    }
    this._updateBack();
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
        el.style.fontSize = `${Math.round(size * 0.72)}px`;
        if (lbl.getAttribute("transform")) el.setAttribute("transform", lbl.getAttribute("transform"));
        lbl.after(el);
      }
      if (el.textContent !== t) el.textContent = t;
    }
  }
  // Outdoor light in the twin: from sun.sun (dim at night, so lamps that are on light the rooms).
  // `daylight: false` keeps it always day.
  _updateDaylight() {
    const sunState = this._hass && this._hass.states["sun.sun"];
    const night = this._config.night_brightness;
    const sun = this._config.daylight === false ? { level: 1, azimuth: null, elevation: null } : daylightFromSun(sunState, night != null ? Number(night) / 100 : void 0);
    const d = sunSteps(sun);
    const stage = this.shadowRoot.querySelector(".stage");
    if (stage) stage.classList.toggle("night", this._config.daylight !== false && typeof sun.elevation === "number" && sun.elevation < 0);
    const t = this._twin;
    if (!t || !t.api || !t.api.setDaylight) return;
    const key = `${d.level}|${d.azimuth}|${d.elevation}`;
    if (t.daylightKey === key) return;
    t.daylightKey = key;
    t.api.setDaylight(d);
  }
  // Full screen: the card moves into a modal <dialog> (top layer: above Home Assistant's header,
  // sidebar and anything with a z-index), and the page asks the browser for full screen too.
  _setFullscreen(on2) {
    const card = this.shadowRoot.querySelector("ha-card");
    if (!card || on2 === !!this._fs) return;
    this._fs = on2;
    const doc = document;
    if (on2) {
      const dlg = doc.createElement("dialog");
      dlg.className = "fs-dialog";
      this.shadowRoot.appendChild(dlg);
      dlg.appendChild(card);
      dlg.addEventListener("cancel", (e) => {
        e.preventDefault();
        if (this._popup) this.closePopup();
        else if (!(this._popupClosedAt > performance.now() - 300)) this._setFullscreen(false);
      });
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
      this._fsDialog = dlg;
      card.classList.add("fs");
      if (!this._fsBound) {
        this._fsBound = true;
        doc.addEventListener("fullscreenchange", () => {
          if (this._fs && this._fsNative && !doc.fullscreenElement) {
            this._fsNative = false;
            this._setFullscreen(false);
          }
        });
      }
      const root = doc.documentElement;
      if (!doc.fullscreenElement && typeof root.requestFullscreen === "function") {
        root.requestFullscreen().then(() => {
          this._fsNative = true;
        }).catch(() => {
          this._fsNative = false;
        });
      }
    } else {
      card.classList.remove("fs");
      const dlg = this._fsDialog;
      this._fsDialog = null;
      if (this._popup && dlg && dlg.contains(this._popup.host)) this.closePopup();
      if (dlg) {
        this.shadowRoot.insertBefore(card, dlg);
        if (dlg.open && typeof dlg.close === "function") dlg.close();
        dlg.remove();
      }
      if (this._fsNative && doc.fullscreenElement) doc.exitFullscreen().catch(() => {
      });
      this._fsNative = false;
    }
    this._syncFullscreenButton();
    this._groupKey = null;
    if (this._twin && this._twin.api) this._twin.api.resize();
  }
  _syncFullscreenButton() {
    const b = this.shadowRoot.querySelector(".fs-btn");
    if (!b) return;
    b.innerHTML = `<ha-icon icon="${this._fs ? "mdi:close" : "mdi:fullscreen"}"></ha-icon>`;
    b.setAttribute("aria-label", this._fs ? "Zamknij pe\u0142ny ekran" : "Pe\u0142ny ekran");
    b.title = this._fs ? "Zamknij pe\u0142ny ekran" : "Pe\u0142ny ekran";
  }
  // Lights that are on in Home Assistant light up the twin around their badge.
  _updateTwinLights() {
    const t = this._twin;
    if (!t || !t.api || !this._hass) return;
    const lights = [];
    for (const g of this._glows || []) {
      const glow = moduleFor(g.conf).glow(this._state(g.entity));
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
    dropTwin(t);
  }
  // After a failed download or lost graphics: the same view, from the start.
  _rebuildTwin() {
    this._disposeTwin();
    if (this._viewState().mode === "3d") {
      this._applyView();
      this._updateBadges();
    }
  }
  // Back on screen (the app from the background, the network again): repair what broke meanwhile.
  _wake() {
    if (document.visibilityState === "hidden" || !this.isConnected || !this._config) return;
    const t = this._twin;
    if (this._loadFailed) this._load();
    else if (t && t.owner === this && (t.failed || t.api && t.api.lost())) this._rebuildTwin();
  }
  // The card leaves the page: keep its scene for a while, a new card may take it over.
  _releaseTwin() {
    const t = this._twin;
    if (!t) return;
    this._twin = null;
    this._twinShown = false;
    t.focus = this._focus || null;
    t.owner = null;
    clearTimeout(t.releaseTimer);
    t.releaseTimer = setTimeout(() => {
      if (!t.owner) dropTwin(t);
    }, TWIN_KEEP_MS);
  }
  // Objects added in the card, seen from above on the 2D plan (a box with the object's name).
  _drawObjects(svg) {
    const list = (this._config.objects || []).filter((o) => o && typeof o.x === "number" && typeof o.y === "number");
    if (!svg || !list.length) return;
    const NS = "http://www.w3.org/2000/svg";
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "objects");
    for (const o of list) {
      const w = Number(o.width) || 40;
      const d = Number(o.depth) || 40;
      const item = document.createElementNS(NS, "g");
      item.setAttribute("class", "furn obj");
      item.setAttribute("transform", `translate(${o.x} ${o.y}) rotate(${Number(o.angle) || 0})`);
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("class", "f-base");
      r.setAttribute("x", String(-w / 2));
      r.setAttribute("y", String(-d / 2));
      r.setAttribute("width", String(w));
      r.setAttribute("height", String(d));
      r.setAttribute("rx", "4");
      item.appendChild(r);
      g.appendChild(item);
    }
    const labels = svg.querySelector("g.labels");
    svg.insertBefore(g, labels);
  }
  _furniturePlan() {
    return this._config.furniture === "boxes" && this._plan.shapes ? { ...this._plan, shapes: void 0 } : this._plan;
  }
  _updateMini() {
    const host = this.shadowRoot.querySelector(".mini");
    if (!host || !this._hass) return;
    if (this._config.mini_player === false) {
      host.innerHTML = "";
      return;
    }
    const rows2 = miniPlayerRows(this._hass, this._config.entities);
    const next = this._miniNext && rows2.find((r) => r.entity === this._miniNext.id);
    if (next && next.title === this._miniNext.from) Object.assign(next, { title: "Nast\u0119pny utw\xF3r\u2026", artist: "" });
    else this._miniNext = null;
    const key = JSON.stringify(rows2);
    if (key === this._miniKey) return;
    this._miniKey = key;
    const card = this.shadowRoot.querySelector("ha-card");
    if (card) card.style.setProperty("--fp-mini", rows2.length ? `${10 + rows2.length * 58}px` : "0px");
    host.innerHTML = rows2.map((r) => `<div class="row ${r.playing ? "playing" : ""}" data-entity="${escapeHtml(r.entity)}">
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
      row.querySelector(".pp").addEventListener("click", () => call(row.classList.contains("playing") ? "media_pause" : "media_play"));
      row.querySelector(".nx").addEventListener("click", () => {
        const from = (this._hass.states[id].attributes || {}).media_title || "Bez tytu\u0142u";
        const wait = { id, from };
        this._miniNext = wait;
        setTimeout(() => {
          if (this._miniNext === wait) {
            this._miniNext = null;
            this._updateMini();
          }
        }, 6e3);
        this._updateMini();
        call("media_next_track");
      });
      row.querySelector(".info").addEventListener("click", () => {
        const badge = this._badges.get(id);
        if (badge) this._tap(badge.btn, badge.conf);
      });
    });
  }
  _updateGlows() {
    for (const g of this._glows || []) {
      const glow = moduleFor(g.conf).glow(this._state(g.entity));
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
    this._updateDaylight();
    this._updateRoomTemps();
    this._watched = this._watchList();
    for (const { btn, conf } of this._badges.values()) {
      const stateObj = this._state(conf.entity);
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
      btn.classList.toggle("anim-ac", b.anim === "ac");
      btn.classList.toggle("flat", !!b.flat);
      btn.classList.toggle("wait", waiting(conf.entity, "state"));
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
    const on2 = !!c.group && !this._selecting && v.mode === "2d";
    const W = scene.clientWidth;
    const H = scene.clientHeight;
    const key = !on2 || !W ? "off" : `2d|${W}x${H}`;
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
    let timer3 = null;
    let held = false;
    const cancel = () => clearTimeout(timer3);
    let from = null;
    let dragged = false;
    btn.addEventListener("pointermove", (e) => {
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) <= (e.pointerType === "touch" ? 15 : 6)) return;
      dragged = true;
      cancel();
    });
    btn.addEventListener("pointerdown", (e) => {
      held = false;
      dragged = false;
      from = { x: e.clientX, y: e.clientY };
      timer3 = setTimeout(() => {
        held = true;
        if (navigator.vibrate) navigator.vibrate(15);
        const mod = moduleFor(conf);
        const stateObj = this._hass && this._hass.states[conf.entity];
        if (mod.hold && stateObj && mod.hold({ hass: this._hass, conf, stateObj, card: this, anchor: btn }) !== false) return;
        this.fireMoreInfo(conf.entity);
      }, HOLD_MS);
    });
    btn.addEventListener("pointerup", cancel);
    btn.addEventListener("pointerleave", cancel);
    btn.addEventListener("pointercancel", cancel);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (held || dragged && e.detail !== 0) return;
      if (!this._hass) return;
      if (this._selecting && moduleFor(conf) === lightModule) return this._toggleSelected(conf.entity);
      if (this._viewState().mode === "3d") {
        const room = btn.dataset.room;
        if (room && room !== this._focus && this._plan.rooms.some((r) => r.id === room)) return this._focusRoom(room);
        if (this._focusedAt && performance.now() - this._focusedAt < 600) return;
      }
      this._tap(btn, conf);
    });
  }
  _tap(btn, conf) {
    const stateObj = this._hass.states[conf.entity];
    if (!stateObj) return this.fireMoreInfo(conf.entity);
    const mod = moduleFor(conf);
    if (stateObj.state === "unavailable" && (mod === lightModule || mod === defaultModule)) {
      const stage = this.shadowRoot.querySelector(".stage");
      const name = conf.name || stateObj.attributes.friendly_name || conf.entity;
      if (this._viewState().mode === "3d") this._showRoomHint(stage, `${name}: nie odpowiada`);
      else this.fireMoreInfo(conf.entity);
      return;
    }
    mod.tap({ hass: this._hass, conf, stateObj, card: this, anchor: btn });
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
        const ids2 = [...this._selected];
        if (act === "close") return this._setSelecting(false);
        if (act === "all") {
          this._selected = new Set(this._lightIds());
          return this._updateSelection();
        }
        if (!ids2.length) return;
        if (act === "control") {
          const el = document.createElement("floorplan-light-popup");
          el.conf = { entity: ids2[0] };
          el.entities = ids2;
          el.hass = this._hass;
          this.openPopup(el, b);
          return;
        }
        Promise.resolve(this._hass.callService("light", act, { entity_id: ids2 })).catch((err) => console.warn("floorplan-card: light call failed", err));
      })
    );
    stage.append(toggle, bar);
    this._updateSelection();
  }
  _setSelecting(on2) {
    this._selecting = on2;
    this._selected = /* @__PURE__ */ new Set();
    if (!on2) this.closePopup();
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
    stage.querySelectorAll('.selbar [data-act^="turn"], .selbar [data-act="control"]').forEach((b) => {
      b.disabled = !(this._selected && this._selected.size);
    });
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
    if (this._fs) this._setFullscreen(false);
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
    const look = getComputedStyle(this);
    for (const v of [
      "--primary-text-color",
      "--secondary-text-color",
      "--card-background-color",
      "--primary-color",
      "--text-primary-color",
      "--divider-color",
      "--home-accent",
      "--home-on-accent",
      "--error-color"
    ]) {
      const val = look.getPropertyValue(v).trim();
      if (val) host.style.setProperty(v, val);
    }
    if (this.hasAttribute("look")) host.style.fontFamily = look.fontFamily;
    const pop = root.querySelector(".fp-pop");
    const dialog = root.querySelector(".fp-dialog");
    dialog.appendChild(content);
    if (content.wide) dialog.classList.add("wide");
    root.querySelector(".fp-close").addEventListener("click", () => this.closePopup());
    const onKey = (e) => {
      if (e.key === "Escape") this.closePopup();
    };
    const onDown = (e) => {
      const path = e.composedPath();
      if (path.includes(host) || anchor && path.includes(anchor)) return;
      if (this._roomPicker && path.some((el) => el.classList && (el.dataset && el.dataset.roomId || el.classList.contains("twin-canvas")))) return;
      this.closePopup();
      const other = [...this._badges.values()].find((b) => path.includes(b.btn));
      if (other && !pop.classList.contains("sheet") && ![lightModule, defaultModule].includes(moduleFor(other.conf))) return;
      this._outsideAt = performance.now();
      swallowClick();
    };
    const place2 = () => {
      const sheet2 = window.innerWidth < 600 || !anchor;
      pop.classList.toggle("sheet", sheet2);
      if (sheet2) return;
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
    window.addEventListener("resize", place2);
    window.addEventListener("scroll", place2, true);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place2) : null;
    (this._fsDialog || document.body).appendChild(host);
    place2();
    if (ro) ro.observe(dialog);
    this._popup = { host, content, anchor, onKey, onDown, place: place2, ro };
    return true;
  }
  // Rooms of the plan, for popups that work per room.
  get planBounds() {
    return this._plan ? this._plan.bounds : null;
  }
  get planRooms() {
    return this._plan && this._plan.rooms || [];
  }
  // Lets the open popup pick rooms by clicking them on the plan; `fn(roomId)` or null to stop.
  setRoomPicker(fn) {
    this._roomPicker = fn;
    const stage = this.shadowRoot.querySelector(".stage");
    if (stage) stage.classList.toggle("picking-rooms", !!fn);
  }
  highlightRooms(ids2 = []) {
    const set = new Set(ids2);
    const t = this._twin;
    if (t && t.api) t.api.highlight(ids2, getComputedStyle(this).getPropertyValue("--primary-color").trim() || void 0);
    this.shadowRoot.querySelectorAll("path.room").forEach((p) => p.classList.toggle("vac-sel", set.has(p.dataset.roomId)));
  }
  closePopup() {
    if (this._popup) this._popupClosedAt = performance.now();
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
    const stage = this.shadowRoot.querySelector(".stage");
    if (this._ro && stage) this._ro.observe(stage);
    this._onWake = this._onWake || (() => this._wake());
    document.addEventListener("visibilitychange", this._onWake);
    window.addEventListener("online", this._onWake);
    if (this._loadFailed) this._load();
    else if (this._vb && this._config && this._viewState().mode === "3d") this._applyView();
  }
  disconnectedCallback() {
    this._previewChecked = void 0;
    if (this._onWake) {
      document.removeEventListener("visibilitychange", this._onWake);
      window.removeEventListener("online", this._onWake);
    }
    if (this._fs) this._setFullscreen(false);
    if (this._ro) this._ro.disconnect();
    this._releaseTwin();
    this.closePopup();
  }
};
if (!customElements.get("floorplan-card")) {
  console.info(`%c FLOORPLAN-CARD %c ${CARD_VERSION} `, "background:#4fa3ff;color:#fff;font-weight:600", "background:#232a33;color:#fff");
  customElements.define("floorplan-card", FloorplanCard);
  class Floorplan3dCard extends FloorplanCard {
    static getStubConfig() {
      return { mode: "3d", entities: [] };
    }
    setConfig(config) {
      super.setConfig({ mode: "3d", ...config });
    }
  }
  customElements.define("floorplan-3d-card", Floorplan3dCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "floorplan-card",
    name: "Floorplan Card \u2013 plan 2D",
    description: "Plan mieszkania z Sweet Home 3D z klikalnymi encjami (Music Assistant, \u015Bwiat\u0142a, \u2026)"
  }, {
    type: "floorplan-3d-card",
    name: "Floorplan Card \u2013 model 3D",
    description: "Mieszkanie w 3D prosto z pliku Sweet Home 3D: pokoje, temperatury, \u015Bwiat\u0142a wed\u0142ug s\u0142o\u0144ca"
  });
}
