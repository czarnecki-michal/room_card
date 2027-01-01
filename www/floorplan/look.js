// A theme may ask the cards for a look of their own: `home-look: pigment` in the theme's YAML becomes
// --home-look, and every card under that theme gets look="pigment" on its host. Style sheets do the rest.
const cards = new Set();
let timers = [];
let themeKey = null;
let fontAsked = false;

// Its typeface comes with the plugin (two small files next to the bundle), fetched only when the look is used.
function loadFont() {
  if (fontAsked || typeof FontFace === 'undefined') return;
  fontAsked = true;
  // From the sources (demo) the files are in dist/ too.
  const base = /\/www\/floorplan\//.test(import.meta.url) ? '../../dist/' : './';
  const files = [['pigment-latin.woff2', 'U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122, U+2212'],
    ['pigment-latin-ext.woff2', 'U+0100-0130, U+0132-0151, U+0154-02BA, U+1E00-1E9F, U+20A0-20AB']];
  for (const [file, unicodeRange] of files) {
    const face = new FontFace('Bricolage Grotesque', `url("${new URL(base + file, import.meta.url).href}") format("woff2")`,
      { weight: '200 800', display: 'swap', unicodeRange });
    document.fonts.add(face);
  }
}

function read(el) {
  const look = getComputedStyle(el).getPropertyValue('--home-look').trim().replace(/["']/g, '');
  if ((el.getAttribute('look') || '') === look) return;
  if (look) el.setAttribute('look', look); else el.removeAttribute('look');
  if (look === 'pigment') loadFont();
}

// Home Assistant puts a view's theme on a little after its cards: look now, and twice more.
export function refreshLooks() {
  timers.forEach(clearTimeout);
  timers = [0, 250, 1500].map((ms) => setTimeout(() => cards.forEach((el) => {
    if (el.isConnected) read(el);
    else if (ms === 1500) cards.delete(el);
  }), ms));
}

// Called with every hass a card gets; cheap when nothing about the theme has changed.
export function followLook(el, hass) {
  const t = hass && hass.themes;
  const key = t ? `${t.darkMode}|${t.theme}|${JSON.stringify(hass.selectedTheme || '')}|${Object.keys(t.themes || {}).length}` : '';
  const changed = key !== themeKey || (t && t !== followLook.themes);
  themeKey = key;
  followLook.themes = t;
  if (!cards.has(el)) {
    cards.add(el);
    if (el.isConnected) read(el);
    refreshLooks();
  } else if (changed) refreshLooks();
}

if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('settheme', refreshLooks);
