// Redraws `root` from html keeping the elements that are still there: a button being pressed is
// not swapped for a new one (the tap would be lost), and switches slide instead of jumping.
export function paint(root, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  sync(root, t.content);
}

// One handler per event: a repeated redraw replaces it instead of adding another.
export function on(el, type, fn) {
  el[`on${type}`] = fn;
}

function sync(old, next) {
  const want = [...next.childNodes];
  const have = [...old.childNodes].filter((n) => !(n.dataset && 'card' in n.dataset));
  want.forEach((n, i) => {
    const o = have[i];
    if (!o) old.insertBefore(n, have.length ? have[have.length - 1].nextSibling : old.firstChild) && have.push(n);
    else if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) { o.replaceWith(n); have[i] = n; }
    else if (n.nodeType !== 1) { if (o.data !== n.data) o.data = n.data; }
    else same(o, n);
  });
  have.slice(want.length).forEach((o) => o.remove());
}

function same(o, n) {
  const custom = o.localName.includes('-');
  for (const a of [...o.attributes]) if (!n.hasAttribute(a.name) && !(custom && a.name === 'style')) o.removeAttribute(a.name);
  for (const a of n.attributes) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
  o.onclick = null;
  if (o.localName === 'input' && n.hasAttribute('value')) o.value = n.getAttribute('value');
  if (custom && !n.childNodes.length) return; // draws its own content
  sync(o, n);
}
