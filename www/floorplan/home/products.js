// The shop behind the shopping card: shelves in the order one walks through a shop, and what stands on them.
// (Also the words of a list: how many, what it is, what to suggest.)
// A product: name | picture (an emoji, drawn from dist/shop-icons.webp) | word stems it is recognised by, without
// Polish letters; a stem ending in $ must be the whole word. The first word
// that says something decides („sok pomarańczowy” is a juice); of the stems that start there, the longest.
export const SHELVES = [
  { id: 'warzywa', name: 'Warzywa i owoce', short: 'Warzywa i owoce', color: 'green', icon: '🥦', items: `
    Pomidory|🍅|pomidor;Pomidorki koktajlowe|🍅|pomidorki kokt,koktajlow;Ogórki|🥒|ogork;Papryka|🫑|papryk;Cebula|🧅|cebul;Czosnek|🧄|czosn;Ziemniaki|🥔|ziemniak,kartofl;
    Marchew|🥕|march;Sałata|🥬|salat,rukol,roszponk,szpinak;Kapusta|🥬|kapust;Brokuł|🥦|brokul;Kalafior|🥦|kalafior;Cukinia|🥒|cukin;Bakłażan|🍆|baklazan;Pieczarki|🍄|pieczar,grzyb,boczniak;
    Kukurydza|🌽|kukurydz;Awokado|🥑|awokad,avocad;Papryczka chili|🌶️|papryczk,chili$,chilli$;Bataty|🍠|batat,burak;Dynia|🎃|dyni;Groszek|🫛|grosz,fasolk;Natka pietruszki|🌿|pietrusz,koperek,koper$,bazyli,kolendr,szczypior,mieta$,natk;
    Jabłka|🍎|jabl;Banany|🍌|banan;Cytryny|🍋|cytryn;Limonki|🍋|limonk;Pomarańcze|🍊|pomarancz,mandaryn,grejpfrut;Gruszki|🍐|gruszk;Winogrona|🍇|winogron;Truskawki|🍓|truskawk,malin;Borówki|🫐|borow,jagod;
    Kiwi|🥝|kiwi;Arbuz|🍉|arbuz;Melon|🍈|melon;Brzoskwinie|🍑|brzoskwin,nektaryn,morel,sliwk;Wiśnie|🍒|wisni,czeresni;Ananas|🍍|ananas;Mango|🥭|mango;Imbir|🫚|imbir` },
  { id: 'pieczywo', name: 'Pieczywo', color: 'amber', icon: '🥖', items: `
    Chleb|🍞|chleb;Bułki|🥖|bulk,bulecz,kajzer;Bagietka|🥖|bagiet;Chleb tostowy|🍞|chleb tost,tostow;Rogale|🥐|rogal,croissant;Tortilla|🫓|tortill,pita$,wrap;Bajgle|🥯|bajgl;Drożdżówki|🥐|drozdzow;Precle|🥨|precl,paluszk;Pączki|🍩|pacz,donut` },
  { id: 'nabial', name: 'Nabiał i jajka', color: 'blue', icon: '🧀', items: `
    Mleko|🥛|mlek;Jajka|🥚|jaj;Masło|🧈|masl,margaryn;Ser żółty|🧀|ser$,sera$,sery$,ser zolt,gouda,cheddar;Twaróg|🧀|twarog,twarozek,ser bial;Mozzarella|🧀|mozzarel;Feta|🧀|feta$,fete$,ser feta;Parmezan|🧀|parmez,grana;
    Serek|🥣|serek,serk;Jogurt naturalny|🥣|jogurt;Jogurt owocowy|🍓|jogurt owoc;Śmietana|🥛|smietan;Kefir|🥛|kefir,maslank;Mleko owsiane|🌾|mleko ows,napoj ows,owsiane mleko;Hummus|🥣|humus,hummus;Tofu|🧊|tofu` },
  { id: 'mieso', name: 'Mięso i ryby', color: 'red', icon: '🥩', items: `
    Kurczak|🍗|kurcz,indyk,udka,skrzydelk,filet z kurcz,filet z ind;Mięso mielone|🥩|mielon,mies;Wołowina|🥩|wolow,stek;Schab|🥩|schab,karkowk,wieprz,zeberk;Szynka|🥓|szynk,wedlin,poledwic,salami$;Boczek|🥓|bocz;Parówki|🌭|parow;Kiełbasa|🌭|kielbas,kabanos;
    Łosoś|🐟|losos,ryb,dorsz,pstrag,sledz,makrel;Tuńczyk|🐟|tuncz;Krewetki|🦐|krewet;Pasztet|🥫|pasztet` },
  { id: 'mrozonki', name: 'Mrożonki', color: 'cyan', icon: '🧊', items: `
    Lody|🍨|lody$,lodow,lodow;Pizza mrożona|🍕|pizz;Frytki|🍟|frytk;Warzywa mrożone|🥦|mrozon,warzywa na pat;Pierogi|🥟|pierog,pierozk,uszka$;Paluszki rybne|🐟|paluszki ryb;Lód|🧊|lod$,kostki lod` },
  { id: 'spizarnia', name: 'Spiżarnia', color: 'orange', icon: '🍝', items: `
    Makaron|🍝|makaron,spaghetti,penne$;Ryż|🍚|ryz;Kasza|🌾|kasz;Mąka|🌾|maka$,maki$,make$;Cukier|🧂|cukier$,cukru,cukier puder;Sól|🧂|sol$,soli$;Pieprz|🧂|pieprz,przypraw,oregano,cynamon,kurkum;Olej|🫒|olej;Oliwa|🫒|oliw;Ocet|🫙|ocet$,octu$;
    Płatki owsiane|🥣|platk,owsian,musli$,granol;Ketchup|🍅|keczup,ketchup;Musztarda|🌭|musztard;Majonez|🥚|majonez;Passata|🥫|passat,przecier,koncentrat,pomidory w pusz,krojone pom;Ciecierzyca|🫘|ciecierz,soczewic,fasol;Kukurydza w puszce|🌽|kukurydza w,kukurydza kons;
    Ogórki kiszone|🥒|ogorki kisz,ogorki kons,korniszon;Oliwki|🫒|oliwki;Dżem|🫙|dzem,konfitur;Miód|🍯|miod$,miodu$;Masło orzechowe|🥜|maslo orz;Orzechy|🥜|orzech,orzesz,migdal,nerkow;Bulion|🍲|bulion,kostk ros,rosol;Zupa|🍲|zup;Sos sojowy|🍶|sos$,sos soj,sosu;Mleko kokosowe|🥥|mleko kok,kokos;Drożdże|🍞|drozdz$,drozdze;Proszek do pieczenia|🧁|proszek do piecz,cukier wanil` },
  { id: 'slodycze', name: 'Słodycze i przekąski', color: 'pink', icon: '🍫', items: `
    Czekolada|🍫|czekolad,nutell,krem czek;Ciastka|🍪|ciastk,herbatnik,biszkopt;Ciasto|🍰|ciasto$,ciasta$,tort;Batoniki|🍫|baton;Cukierki|🍬|cukierk,zelk,guma$,gumy$;Lizaki|🍭|lizak;Chipsy|🥔|chips,czips;Popcorn|🍿|popcorn;Wafle ryżowe|🍘|wafl,wafle ryz;Krakersy|🍘|krakers;Budyń|🍮|budyn,kisiel,galaretk` },
  { id: 'napoje', name: 'Napoje', color: 'indigo', icon: '🧃', items: `
    Woda|💧|woda$,wody$,wode$,woda gaz,woda miner;Sok|🧃|sok$,soki$,soku$,nektar$;Kawa|☕|kawa$,kawy$,kawe$,kapsulk;Herbata|🫖|herbat;Cola|🥤|cola$,cole$,coca,pepsi,fant,sprite,napoj,lemoniad,ice tea;Piwo|🍺|piw;Wino|🍷|wino$,wina$;Prosecco|🥂|prosecc,szampan;Kakao|🍫|kakao` },
  { id: 'chemia', name: 'Dom i chemia', color: 'purple', icon: '🧽', items: `
    Papier toaletowy|🧻|papier toal,papier$;Ręczniki papierowe|🧻|reczniki pap,recznik;Płyn do naczyń|🧴|plyn do nacz,plyn$,ludwik;Tabletki do zmywarki|🧼|tablet,do zmyw,kapsulki do zmyw,nablyszcz;Płyn do prania|🧺|plyn do pran,proszek,kapsulki do pran,do pran;Płyn do płukania|🧺|plyn do pluk,plukan;
    Gąbki|🧽|gabk,zmywak,sciereczk;Worki na śmieci|🗑️|work;Płyn do podłóg|🪣|plyn do podl,domestos,plyn do wc,plyn do szyb,odkamien,kret$;Folia i papier do pieczenia|📜|foli,papier do piecz,woreczk;Serwetki|🧻|serwet;Baterie|🔋|bateri;Żarówki|💡|zarow;Świeczki|🕯️|swiec,swiecz,zapalk;Kwiaty|💐|kwiat,ziemia do,doniczk` },
  { id: 'higiena', name: 'Higiena i apteka', color: 'teal', icon: '🧴', items: `
    Mydło|🧼|mydl;Szampon|🧴|szampon,odzywk;Żel pod prysznic|🧴|zel$,zel pod;Pasta do zębów|🪥|pasta do zeb,nitka$;Szczoteczka|🪥|szczotecz;Dezodorant|🧴|dezodor,antyperspir;Krem|🧴|krem$,kremu$,balsam,krem do;Chusteczki|🤧|chustecz;Maszynki do golenia|🪒|maszynk,pianka do gol,zyletk;
    Waciki|☁️|wacik,patycz,wata$;Podpaski|🩷|podpas,tampon,wkladk;Plastry|🩹|plast;Leki|💊|leki$,lek$,ibuprom,apap,paracet,nurofen,witamin,magnez` },
  { id: 'dziecko', name: 'Dziecko i zwierzaki', color: 'brown', icon: '🧸', items: `
    Pieluchy|👶|pieluch,pampers;Chusteczki nawilżane|🧻|chusteczki naw,nawilzan;Mleko modyfikowane|🍼|mleko mod,bebilon,bebiko,nan$;Kaszka|🥣|kaszk;Mus owocowy|🍎|mus$,musy$,mus ow,tubk;Słoiczki|🫙|sloicz,obiadek;Karma dla kota|🐈|karma,karmy,karme,dla kota,saszetk;Karma dla psa|🐕|dla psa,karma dla p;Żwirek|🐾|zwir` },
  { id: 'inne', name: 'Inne', color: 'grey', icon: '🛒', items: '' },
];

// Lower case without Polish letters, punctuation as spaces.
export const norm = (s) => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9%]+/g, ' ').trim();

export const PRODUCTS = SHELVES.flatMap((shelf) => shelf.items.split(';').map((s) => s.trim()).filter(Boolean).map((line) => {
  const [name, icon, stems] = line.split('|');
  return { name, icon, shelf: shelf.id, key: norm(name), stems: stems.split(',') };
}));
export const shelfOf = (id) => SHELVES.find((s) => s.id === id) || SHELVES[SHELVES.length - 1];

// Pictures in the order they stand in the sheet (tools/shop-icons.mjs draws it the same way).
export const SHEET = [...new Set([...SHELVES.map((s) => s.icon), ...PRODUCTS.map((p) => p.icon)])];
export const SHEET_COLS = 12;

const BY_KEY = new Map(PRODUCTS.map((p) => [p.key, p]));
// The product a text is about: by its name, else by its stems.
export function recognise(text) {
  const key = norm(text);
  if (BY_KEY.has(key)) return BY_KEY.get(key);
  const padded = ` ${key} `;
  let best = null;
  let at = Infinity;
  let length = 0;
  for (const p of PRODUCTS) {
    for (const stem of p.stems) {
      const whole = stem.endsWith('$');
      const s = whole ? stem.slice(0, -1) : stem;
      const i = padded.indexOf(whole ? ` ${s} ` : ` ${s}`);
      if (i >= 0 && (i < at || (i === at && s.length > length))) { best = p; at = i; length = s.length; }
    }
  }
  return best;
}

// "2 mleka", "mleko x2", "Mleko ×2" → the name and how many. "Woda 1,5 l" and "10 dag szynki" stay whole: those are sizes.
export function parseItem(text) {
  const s = String(text || '').trim().replace(/\s+/g, ' ');
  const end = s.match(/^(.*\S)\s*[x×*]\s?(\d{1,2})$/i) || s.match(/^(.*\S)\s*\((\d{1,2})\)$/);
  if (end && Number(end[2]) > 0) return { name: end[1], qty: Number(end[2]) };
  const start = s.match(/^(\d{1,2})\s?[x×*]\s*(\D.*)$/i) || s.match(/^(\d{1,2})\s+(?!(?:k?g|dag|deka|m?l|litr\w*|szt\w*|op\w*|cm|m|%)\.?(?:\s|$))(\D.*)$/i);
  if (start && Number(start[1]) > 0) return { name: start[2], qty: Number(start[1]) };
  return { name: s, qty: 1 };
}
export const formatItem = (name, qty) => (qty > 1 ? `${name} ×${qty}` : name);
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Typed text → things to add: split at commas and new lines (not in 1,5), a counted product gets its shelf name ("2 mleka" → Mleko ×2).
export function parseInput(text) {
  return String(text || '').replace(/(\d),(?=\d)/g, '$1\u0001').split(/[\n;,]/).map((s) => s.replace(/\u0001/g, ',')).map((s) => s.trim()).filter(Boolean).map((s) => {
    const { name, qty } = parseItem(s);
    const p = qty > 1 && !name.includes(' ') ? recognise(name) : null;
    // … only when it is that very product: „2 ryby” are not two salmons.
    return { name: p && norm(name).startsWith(p.stems[0].replace('$', '')) ? p.name : capital(name), qty };
  });
}

// How dear a product is to this home: bought often and lately.
export const rank = (h, now) => (h ? Math.sqrt(h.n || 1) / (1 + Math.max(0, now - (h.t || 0)) / (14 * 86400000)) : 0);

// Suggestions for what is being typed: own products first, then the catalogue; a name that starts with the text before one that only contains it.
export function suggest(text, history = {}, now = Date.now(), limit = 12) {
  const q = norm(parseItem(text).name);
  if (!q) return [];
  const seen = new Map();
  for (const h of Object.values(history)) seen.set(norm(h.name), { name: h.name, h });
  for (const p of PRODUCTS) seen.set(p.key, { ...seen.get(p.key), name: (seen.get(p.key) || p).name, p });
  const out = [];
  for (const [key, c] of seen) {
    const at = key.startsWith(q) ? 3 : ` ${key}`.includes(` ${q}`) ? 2 : c.p && c.p.stems.some((s) => s.startsWith(q)) ? 1 : 0;
    if (at) out.push({ name: c.name, score: at + Math.min(1.5, rank(c.h, now)) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit).map((c) => c.name);
}

// The products shown before anything is typed: what this home buys, topped up with the basics.
const BASICS = ['Chleb', 'Mleko', 'Jajka', 'Masło', 'Pomidory', 'Banany', 'Ser żółty', 'Kurczak', 'Makaron', 'Woda', 'Papier toaletowy', 'Kawa'];
export function recent(history = {}, now = Date.now(), limit = 16) {
  const own = Object.values(history).sort((a, b) => rank(b, now) - rank(a, now)).map((h) => h.name);
  const keys = new Set(own.map(norm));
  return [...own, ...BASICS.filter((n) => !keys.has(norm(n)))].slice(0, Math.max(limit, 0));
}
