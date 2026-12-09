# Floorplan Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Konwerter `.sh3d → plan.json` oraz custom card Lovelace `floorplan-card`, która rysuje plan mieszkania jako SVG, pokazuje encje jako klikalne plakietki, a dla głośników Music Assistant otwiera popup z „teraz gra” i ostatnio odtwarzanymi playlistami.

**Architecture:** Konwerter w Pythonie (stdlib) wyciąga geometrię z `Home.xml` w pliku `.sh3d`. Karta to zestaw ES modułów bez kroku budowania w `www/floorplan/` (użytkownik kopiuje folder do `/config/www/floorplan/` i dodaje `floorplan-card.js` jako zasób typu *module*). Funkcje czyste (render SVG, API MA, rejestr modułów) są testowane `node --test`; element karty sprawdzany Playwrightem na stronie demo z atrapą `hass`.

**Tech Stack:** Python 3 stdlib + pytest; vanilla JS (Web Components, ES modules), `node --test`; Playwright (preinstalowany) do weryfikacji demo.

**Spec:** `docs/superpowers/specs/2026-12-09-floorplan-card-design.md`

## Global Constraints

- Brak zależności runtime: karta bez Lit/bundlera/bibliotek; konwerter tylko stdlib.
- Jednostki planu: cm, współrzędne jak w Sweet Home 3D (y w dół).
- Wysokości ścian zachowane w `plan.json` (pod przyszłe 3D).
- MA: `music_assistant.get_library` z `media_type: playlist`, `order_by: last_played_desc`, `limit: 12` (pola płaskie, nie zagnieżdżone w `pagination`), `config_entry_id` wykrywany przez WS `config_entries/get` (domena `music_assistant`) lub z configu (`ma_config_entry_id`). Odpowiedź: `result.response.items[]` z polami `uri`, `name`, `image` (może być `null`).
- Odtwarzanie: `music_assistant.play_media` z `media_id: <uri>`, `media_type: playlist`, `enqueue: replace`, target `entity_id`.
- Plik `.sh3d` nie jest commitowany (`.gitignore`); commitowany jest wygenerowany `www/floorplan/plan.json`.
- Teksty UI po polsku.
- Odchylenie od specu (świadome): karta to kilka plików ES module w jednym folderze zamiast jednego pliku — nadal bez budowania, jeden folder do skopiowania.

## Review Focus

1. Music Assistant niedostępny / `get_library` rzuca błąd → popup pokazuje komunikat „Nie udało się pobrać playlist”, sterowanie „teraz gra” nadal działa (test w Task 3).
2. Playlista bez okładki (`image: null`) albo pusta lista → ikona zastępcza / tekst „Brak ostatnio odtwarzanych playlist” (test w Task 3 i Task 5).
3. Encja z configu nie istnieje w `hass.states` (literówka) → plakietka szara z ikoną `mdi:help`, bez wyjątku (test w Task 4).
4. `plan.json` nie da się pobrać → karta pokazuje komunikat błędu zamiast pustego miejsca (weryfikacja w Task 6).
5. Częste aktualizacje `hass` przy otwartym popupie → lista playlist nie jest pobierana ponownie ani przerysowywana, suwak głośności nie skacze w trakcie przeciągania (test w Task 5).

---

## File Structure

| Plik | Odpowiedzialność |
|---|---|
| `tools/sh3d_to_plan.py` | konwerter `.sh3d` → `plan.json` + `preview.svg` |
| `tests/test_sh3d_to_plan.py` | testy konwertera (syntetyczny `.sh3d` budowany w teście) |
| `www/floorplan/plan-render.js` | czyste funkcje: viewBox, SVG planu, przeliczenia współrzędnych |
| `www/floorplan/ma-api.js` | wywołania Music Assistant przez `hass` |
| `www/floorplan/modules/registry.js` | rejestr modułów typów encji |
| `www/floorplan/modules/default.js` | moduł domyślny (toggle / more-info) |
| `www/floorplan/modules/speaker.js` | moduł głośnika + element popupu |
| `www/floorplan/floorplan-card.js` | element `floorplan-card` (config, plan, plakietki, popup, debug) |
| `www/floorplan/plan.json` | wygenerowany plan mieszkania |
| `tests/js/*.test.mjs` | testy `node --test` |
| `demo/index.html`, `demo/fake-hass.js` | strona demo z atrapą `hass` |
| `README.md` | instalacja i konfiguracja (PL) |

## plan.json (kontrakt między Task 1 a resztą)

```json
{
  "version": 1, "unit": "cm", "wallHeight": 250,
  "bounds": {"minX": 0, "minY": 0, "maxX": 0, "maxY": 0},
  "rooms": [{"id": "room-…", "index": 1, "name": "Salon", "points": [[x, y]], "center": [x, y]}],
  "walls": [{"x1": 0, "y1": 0, "x2": 0, "y2": 0, "thickness": 7.5, "height": 250, "arc": null}],
  "openings": [{"kind": "window", "name": "Okno", "x": 0, "y": 0, "width": 0, "depth": 0, "angle": 0}],
  "furniture": [{"name": "Łóżko", "x": 0, "y": 0, "width": 0, "depth": 0, "angle": 0}]
}
```
`x, y` mebli i otworów to środek; `angle` w radianach (jak w SH3D); `arc` = `arcExtent` ściany w radianach lub `null`; `bounds` obejmuje pokoje i ściany (z połową grubości). `index` 1-based w kolejności z `Home.xml`. `name` = nazwa z pliku nazw, potem atrybut `name` pokoju, inaczej `null`.

---

### Task 1: Konwerter sh3d → plan.json

**Files:**
- Create: `tools/sh3d_to_plan.py`, `tests/test_sh3d_to_plan.py`, `tools/rooms.json`
- Generate: `www/floorplan/plan.json`

**Interfaces:**
- Produces: `plan.json` wg kontraktu powyżej; CLI `python3 tools/sh3d_to_plan.py MODEL.sh3d -o www/floorplan/plan.json [--names tools/rooms.json] [--preview preview.svg]`.
- Funkcje: `read_home_xml(path: str) -> ET.Element`, `polygon_centroid(points: list[tuple[float,float]]) -> tuple[float,float]`, `extract_plan(root: ET.Element, names: dict[str,str]) -> dict`, `render_preview_svg(plan: dict) -> str`, `main(argv: list[str] | None = None) -> int`.
- `names`: klucze to id pokoju albo `index` jako string (`"3"`).

- [ ] **Step 1: Testy (failing).** Helper `make_sh3d(tmp_path, xml) -> Path` pakuje `Home.xml` do zipa. Testy:
  - `test_centroid_square`: `polygon_centroid([(0,0),(10,0),(10,10),(0,10)]) == (5,5)`.
  - `test_centroid_l_shape`: L z `[(0,0),(20,0),(20,10),(10,10),(10,20),(0,20)]` → ≈ `(8.333, 8.333)` (abs 0.01).
  - `test_extract_rooms_names`: 2 pokoje, `names={"1": "Salon", "room-b": "Kuchnia"}` → nazwy `Salon`, `Kuchnia`, `index` 1 i 2, `points` jako listy floatów.
  - `test_extract_walls_openings_furniture`: ściana z `arcExtent='0.5'` → `arc == 0.5`; ściana bez → `None`; `doorOrWindow` z `name='Okno balkonowe'` → `kind == "window"`, z `name='Drzwi'` → `"door"`; `pieceOfFurniture visible='false'` pominięty; brak `angle` → `0`.
  - `test_bounds_include_wall_thickness`: ściana `0,0 → 100,0` grubości 10 → `bounds.minY == -5`.
  - `test_cli_writes_json_and_preview`: `main([...])` zwraca 0, plik JSON ma `version == 1`, preview zawiera `<svg` i tekst `1`.
  - `test_real_model` (skip, jeśli brak pliku z env `SH3D_MODEL`): 8 pokoi, 29 ścian, 10 otworów.
- [ ] **Step 2:** `python3 -m pytest tests/test_sh3d_to_plan.py -q` → FAIL (brak modułu).
- [ ] **Step 3: Implementacja.** Okno vs drzwi: regex `okno|window` (case-insensitive) na `name` lub `catalogId`. Centroid: wzór polowy (shoelace), dla pola ≈0 średnia punktów. Preview: pokoje + ściany + numer `index` (lub nazwa) w `center`. Liczby zaokrąglane do 0.1 (`plan.json` mały).
- [ ] **Step 4:** testy → PASS; `SH3D_MODEL=<ścieżka> python3 -m pytest -q` → PASS z real model.
- [ ] **Step 5:** Wygeneruj preview z prawdziwego modelu, obejrzyj, uzupełnij `tools/rooms.json` (8 nazw wg rzutu: Sypialnia, Pokoik, Łazienka, Korytarz, Salon z aneksem, Przedpokój, Łazienka mała, Balkon), wygeneruj `www/floorplan/plan.json`. Sprawdź: wszystkie pokoje mają nazwy.
- [ ] **Step 6:** Commit `feat: sh3d to plan.json converter`.

### Task 2: Render planu (czyste funkcje)

**Files:** Create `www/floorplan/plan-render.js`, `tests/js/plan-render.test.mjs`

**Interfaces:**
- Consumes: `plan.json`.
- Produces:
  - `viewBox(plan, padding = 30) -> {x, y, w, h}`
  - `toPercent(vb, x, y) -> {left, top}` (procenty 0–100)
  - `wallPath(wall) -> string` (atrybut `d`; dla `arc` łuk `A` z promieniem `chord / (2*sin(|arc|/2))`, flaga sweep wg znaku `arc`)
  - `renderPlanSvg(plan, {padding} = {}) -> string` — `<svg viewBox=… class="plan">` z grupami `g.rooms` (`<path class="room" data-room-id=…>`), `g.furniture` (`<rect class="furniture" transform="rotate(deg x y)">`), `g.walls` (`<path class="wall" stroke-width=thickness>`), `g.openings` (`<line class="window|door">`), `g.labels` (`<text class="room-label">` w `center`). Nazwy escapowane HTML.

- [ ] **Step 1: Testy:** viewBox z bounds `{0,0,100,50}` i padding 10 → `{x:-10,y:-10,w:120,h:70}`; `toPercent({x:0,y:0,w:200,h:100},50,50)` → `{left:25, top:50}`; `wallPath` prostej → `"M0 0 L100 0"`; łuk zawiera ` A`; `renderPlanSvg` zawiera `data-room-id="room-1"`, `class="room-label"` z nazwą, nazwa `<b>` escapowana do `&lt;b&gt;`; pokój bez nazwy → brak etykiety.
- [ ] **Step 2:** `node --test tests/js/` → FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** `node --test tests/js/` → PASS.
- [ ] **Step 5:** Commit `feat: plan SVG renderer`.

### Task 3: Music Assistant API

**Files:** Create `www/floorplan/ma-api.js`, `tests/js/ma-api.test.mjs`

**Interfaces:**
- Produces:
  - `findMaEntryId(hass) -> Promise<string|null>` — `hass.callWS({type:'config_entries/get', domain:'music_assistant'})`, pierwszy wpis ze `state === 'loaded'`, inaczej `null`.
  - `recentPlaylists(hass, entryId, limit = 12) -> Promise<Array<{uri, name, image}>>` — `hass.callWS({type:'call_service', domain:'music_assistant', service:'get_library', service_data:{config_entry_id, media_type:'playlist', order_by:'last_played_desc', limit}, return_response:true})` → `res.response.items` zmapowane do `{uri, name, image: image || null}`; brak `items` → `[]`. Błędy propagowane (obsługa w popupie).
  - `playPlaylist(hass, entityId, uri) -> Promise` — `hass.callService('music_assistant','play_media',{media_id:uri, media_type:'playlist', enqueue:'replace'},{entity_id: entityId})`.

- [ ] **Step 1: Testy** z atrapą `hass` zapisującą wywołania: dokładny payload WS dla `recentPlaylists` (wartości z Global Constraints); mapowanie `image: undefined → null`; `findMaEntryId` pomija `not_loaded`, zwraca `null` dla pustej listy; `playPlaylist` — dokładne argumenty `callService`; `recentPlaylists` odrzuca promise, gdy `callWS` rzuci.
- [ ] **Step 2:** FAIL. **Step 3:** implementacja. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: music assistant api helpers`.

### Task 4: Rejestr modułów + moduł domyślny

**Files:** Create `www/floorplan/modules/registry.js`, `www/floorplan/modules/default.js`, `tests/js/modules.test.mjs`

**Interfaces:**
- Moduł: `{ badge(stateObj, conf) -> {icon, active, pulse, unavailable}, tap(ctx) -> void, popup?: (ctx) -> HTMLElement }`, gdzie `ctx = {hass, conf, stateObj, card}`; `card.fireMoreInfo(entityId)` i `card.openPopup(el)` dostarcza Task 6.
- `registerModule(name, mod)`, `moduleFor(conf, stateObj) -> mod`: najpierw `conf.type`, potem domena encji `media_player` → `'speaker'` (jeśli zarejestrowany), inaczej `'default'`.
- `default.js`: `TOGGLE_DOMAINS = ['light','switch','fan','humidifier','input_boolean']`. `badge`: `icon = conf.icon || stateObj.attributes.icon || DOMAIN_ICONS[domain] || 'mdi:circle'` (`DOMAIN_ICONS`: light `mdi:lightbulb`, fan `mdi:fan`, humidifier `mdi:air-humidifier`, vacuum `mdi:robot-vacuum`, switch `mdi:power-plug`), `active = state === 'on' || state === 'cleaning'`, `unavailable` gdy brak stateObj lub `state === 'unavailable'` (wtedy `icon = 'mdi:help'` przy braku encji). `tap`: domena w `TOGGLE_DOMAINS` → `hass.callService('homeassistant','toggle',{entity_id})`, inaczej `card.fireMoreInfo`.

- [ ] **Step 1: Testy:** `moduleFor({entity:'media_player.x'})` zwraca speaker po rejestracji, `{type:'default', entity:'media_player.x'}` → default; badge światła on → `active:true`, ikona `mdi:lightbulb`; brak stateObj → `{icon:'mdi:help', unavailable:true}`; tap światła → `homeassistant.toggle`; tap `vacuum.x` → `fireMoreInfo('vacuum.x')`.
- [ ] **Step 2–4:** FAIL → implementacja → PASS.
- [ ] **Step 5:** Commit `feat: entity module registry and default module`.

### Task 5: Moduł głośnika i popup

**Files:** Create `www/floorplan/modules/speaker.js`, `tests/js/speaker.test.mjs`

**Interfaces:**
- Consumes: `recentPlaylists`, `playPlaylist`, `findMaEntryId` (Task 3); interfejs modułu (Task 4).
- Produces: `speakerModule` zarejestrowany jako `'speaker'`; custom element `floorplan-speaker-popup` z właściwościami `hass` (setter), `conf`, `entryId`; metoda `load() -> Promise` pobiera playlisty raz.
- `badge`: ikona `conf.icon || 'mdi:speaker'`, `active = state === 'playing'`, `pulse = state === 'playing'`. `tap` → `card.openPopup(popupEl)`.
- Popup: nagłówek (nazwa: `conf.name || friendly_name`), sekcja „teraz gra” (okładka `entity_picture`, `media_title`, `media_artist`, przyciski `media_player.media_play_pause`, `media_player.media_next_track`, suwak `volume_set` 0–1 z `change`, nie `input`), lista playlist (siatka kafelków: okładka lub `mdi:playlist-music`, nazwa), stany: „Ładowanie…”, „Brak ostatnio odtwarzanych playlist”, „Nie udało się pobrać playlist”. Kafelek → `playPlaylist`, kafelek dostaje klasę `starting` do czasu następnej zmiany `media_title`.
- Setter `hass` aktualizuje tylko sekcję „teraz gra” (teksty, ikonę play/pauza) i nie nadpisuje wartości suwaka, gdy ma fokus; nie wywołuje ponownie `get_library`.

- [ ] **Step 1: Testy** (logika wydzielona do czystych funkcji w `speaker.js`, testowana bez DOM): `nowPlaying(stateObj) -> {title, artist, picture, playing, volume}` (brak atrybutów → `title: 'Nic nie gra'`); `playlistViewState({loading, error, items}) -> 'loading'|'error'|'empty'|'list'`; badge playing → `pulse:true`.
- [ ] **Step 2–4:** FAIL → implementacja → PASS.
- [ ] **Step 5:** Commit `feat: speaker module with recent playlists popup`.

### Task 6: Element karty + demo

**Files:** Create `www/floorplan/floorplan-card.js`, `demo/index.html`, `demo/fake-hass.js`, `tests/e2e/demo.spec.mjs` (skrypt Playwright uruchamiany `node`)

**Interfaces:**
- Consumes: wszystko powyżej.
- Config: `plan` (wymagane, URL), `entities[]` (`entity`, `x`, `y` wymagane; `name`, `icon`, `type` opcjonalne), `ma_config_entry_id` (opcjonalne), `debug` (bool). `setConfig` rzuca `Error` po polsku przy braku `plan` lub `entity/x/y`.
- Element `floorplan-card`: shadow DOM; `fetch(plan)` raz (błąd → `<div class="error">Nie udało się wczytać planu: …</div>`); kontener `position:relative` z SVG z `renderPlanSvg` i warstwą plakietek (`button.badge` z `ha-icon`, pozycja z `toPercent`, klasy `active`, `pulse`, `unavailable`); `set hass` aktualizuje tylko klasy/ikony plakietek i `hass` otwartego popupu; tap/hold: klik → `module.tap(ctx)`, przytrzymanie ≥500 ms → `fireMoreInfo`; `fireMoreInfo` emituje `hass-more-info` (`bubbles`, `composed`, `detail:{entityId}`); `openPopup(el)` → overlay (`position:fixed`, tło, zamykanie klikiem w tło / `Escape` / przyciskiem ✕, na szerokości <600px pełny ekran); `debug` → klik w plan pokazuje pasek `x: 1234, y: 567` (przeliczenie przez `svg.getScreenCTM().inverse()`). `getCardSize() -> 6`; `window.customCards.push({type:'floorplan-card', name:'Floorplan Card', description:…})`.
- Styl: tło karty `#1b2027`, pokoje `#232a33` z obrysem `#2c343f`, ściany `#c9d1d9`, meble obrys `rgba(255,255,255,.12)`, okna `#7fb2e5`, etykiety `rgba(255,255,255,.55)`; plakietka 36px koło, aktywna z akcentem `var(--primary-color)`, puls przez `@keyframes` (box-shadow), szara przy `unavailable`.
- `demo/fake-hass.js`: `hass` ze `states` (2 głośniki, jeden `playing`, światło, odkurzacz, jedna encja brakująca w configu), `callWS` zwracający 6 playlist (jedna bez `image`), `callService` logujący i przełączający stan + wywołujący ponowne `card.hass = …`. Shim `ha-icon` w demo: prosty element pokazujący nazwę ikony (bez sieci).

- [ ] **Step 1: Skrypt e2e (failing):** uruchamia `python3 -m http.server` z korzenia repo, otwiera `demo/index.html`, sprawdza: SVG ma 8 `path.room`; jest 5 `button.badge`; jedna ma klasę `pulse`, jedna `unavailable`; klik w głośnik → popup z 6 kafelkami; klik w kafelek → w logu `callService` jest `music_assistant.play_media` z uri; `Escape` zamyka popup; klik w światło → stan przełączony (klasa `active` zmienia się); wariant `?broken=plan` → widoczny `.error`; wariant `?broken=ma` → tekst „Nie udało się pobrać playlist”. Zrzut ekranu planu i popupu do scratchpadu.
- [ ] **Step 2:** `node tests/e2e/demo.spec.mjs` → FAIL.
- [ ] **Step 3:** Implementacja karty i demo.
- [ ] **Step 4:** e2e → PASS; obejrzyj zrzuty ekranu (plan czytelny, plakietki w pokojach, popup estetyczny na 390px i 1280px).
- [ ] **Step 5:** Commit `feat: floorplan card element and demo`.

### Task 7: README

**Files:** Create `README.md`

- [ ] **Step 1:** Instrukcja PL: generowanie planu (komenda konwertera, `rooms.json`, preview), instalacja (kopiowanie `www/floorplan` do `/config/www/floorplan`, zasób `/local/floorplan/floorplan-card.js` typu *JavaScript module*), przykład YAML z dwoma głośnikami, `debug: true` do odczytu współrzędnych, wymaganie integracji Music Assistant, odświeżanie cache przeglądarki (`?v=` w URL zasobu).
- [ ] **Step 2:** Wszystkie testy: `python3 -m pytest -q && node --test tests/js/ && node tests/e2e/demo.spec.mjs` → PASS.
- [ ] **Step 3:** Commit `docs: README` i push.
