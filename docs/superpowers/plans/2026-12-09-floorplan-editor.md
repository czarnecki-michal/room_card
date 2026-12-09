# Floorplan Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wizualny edytor karty w HA: wczytanie `.sh3d` w przeglądarce, nazwy pokoi, dodawanie encji i przeciąganie ich na planie; zapis do konfiguracji karty.

**Architecture:** Parser `.sh3d` w JS (`sh3d.js`, czysty, testowany w node) daje plan identyczny jak skrypt Pythona. Karta czyta plan z `plan_data` (inline) albo `plan` (URL) i udostępnia `getConfigElement()` → `floorplan-card-editor` (osobny plik), który emituje `config-changed`.

**Tech Stack:** vanilla JS (ES modules, `DecompressionStream`), `node --test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-floorplan-editor-design.md` (+ bazowy `2026-12-09-floorplan-card-design.md`)

## Global Constraints

- Bez zależności zewnętrznych. Teksty UI po polsku.
- Plan w konfiguracji: klucz `plan_data` (obiekt w formacie `plan.json`); `plan_data` ma pierwszeństwo przed `plan`.
- Pozycje encji w cm, liczby całkowite.
- Każda zmiana w edytorze → `config-changed` (`bubbles`, `composed`, `detail: { config }`), konfiguracja nigdy nie jest mutowana w miejscu (nowy obiekt).
- Wynik `sh3dToPlan` równy wynikowi `tools/sh3d_to_plan.py` (liczby z tolerancją 0.11 — różnice zaokrągleń).

## Review Focus

1. Plik, który nie jest `.sh3d` / ZIP bez `Home.xml` → komunikat „To nie jest plik Sweet Home 3D (brak Home.xml)”, konfiguracja bez zmian (test Task 1 + e2e Task 3).
2. Ponowne wczytanie innego `.sh3d` przy istniejących encjach → encje i ich pozycje zostają, nazwy pokoi zachowane dla pokoi o tym samym `id` (test Task 3).
3. Przeciągnięcie poza plan → pozycja przycięta do `bounds` planu (test Task 3).
4. Karta bez `plan` i `plan_data` (świeżo dodana) → zachęta zamiast wyjątku (test Task 2).
5. Edytor otwarty przed nadejściem `hass` / `ha-form` niezdefiniowany → zapasowy selektor `<input list>` działa (e2e Task 3 — demo nie definiuje `ha-form`).

---

### Task 1: Parser `.sh3d` w JS

**Files:** Create `www/floorplan/sh3d.js`, `tests/js/sh3d.test.mjs`

**Interfaces — Produces:**
- `readZipEntry(buffer: ArrayBuffer, name: string) -> Promise<Uint8Array|null>` — central directory (EOCD sygnatura `0x06054b50`), metoda 0 (stored) i 8 (`DecompressionStream('deflate-raw')`).
- `extractPlan(xml: string, names = {}) -> plan` — regexowy parser tagów (`room`, `point`, `wall`, `doorOrWindow`, `pieceOfFurniture`, `home`), atrybuty w `'` i `"`, dekodowanie encji XML; logika 1:1 z `extract_plan` w Pythonie (indeksy pokoi, `names` po id lub indeksie, `arc`, okno/drzwi regexem `/okno|window/i`, pomijanie `visible='false'`, `bounds` z połową grubości ściany, zaokrąglenie do 0.1).
- `sh3dToPlan(buffer, names = {}) -> Promise<plan>` — rzuca `Error('To nie jest plik Sweet Home 3D (brak Home.xml)')`.

- [ ] **Step 1: Testy (fail):** fixture ZIP tworzony w teście przez `spawnSync('python3', ['-c', ...zipfile...])` (deflate) z XML-em jak w `tests/test_sh3d_to_plan.py` (2 pokoje, ściany z/bez `arcExtent`, okno, drzwi, ukryty mebel). Asercje: te same wartości co testy Pythona (nazwy `Salon`/`Kuchnia`, `arc` 0.5 / `null`, `kind` window/door, 1 mebel, `bounds.minY == -5` dla ściany grubości 10); ZIP bez `Home.xml` → rejects z komunikatem; nie-ZIP (losowe bajty) → ten sam komunikat; `test real model parity` (skip bez `SH3D_MODEL`): porównanie z JSON-em z `python3 tools/sh3d_to_plan.py` — te same długości list i liczby w tolerancji 0.11.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implementacja. **Step 4:** `SH3D_MODEL=… npm test` → PASS.
- [ ] **Step 5:** Commit `feat: in-browser sh3d parser`.

### Task 2: Karta — `plan_data`, stub, pusty stan, hak edytora

**Files:** Modify `www/floorplan/floorplan-card.js`; Modify `tests/e2e/demo.spec.mjs`, `demo/index.html` (wariant `?inline=1`, `?empty=1`)

**Interfaces — Produces:**
- `setConfig`: `plan` i `plan_data` opcjonalne; `entities` domyślnie `[]`; walidacja encji bez zmian.
- Brak obu → `<div class="empty">Wczytaj plan w edytorze karty (plik .sh3d z Sweet Home 3D).</div>`.
- `static getConfigElement()` → `await import('./floorplan-card-editor.js')`, zwraca `document.createElement('floorplan-card-editor')`.
- `static getStubConfig() -> { entities: [] }`.
- Ponowny `setConfig` z tym samym `plan_data`/`plan` nie pobiera planu ponownie (porównanie referencji/URL), tylko przerysowuje plakietki.

- [ ] **Step 1: e2e (fail):** `?inline=1` (plan wczytany fetch-em w demo i podany jako `plan_data`) → 8 pokoi; `?empty=1` → widoczny `.empty`, brak błędów strony.
- [ ] **Step 2–4:** FAIL → implementacja → PASS (cały e2e).
- [ ] **Step 5:** Commit `feat: inline plan_data and editor hooks`.

### Task 3: Edytor `floorplan-card-editor`

**Files:** Create `www/floorplan/floorplan-card-editor.js`, `demo/editor.html`, `tests/e2e/editor.spec.mjs`; Modify `package.json` (`e2e` uruchamia oba speci)

**Interfaces:**
- Consumes: `sh3dToPlan` (Task 1), `renderPlanSvg`, `viewBox`, `toPercent` (plan-render).
- Element: `setConfig(config)`, `set hass`. Emituje `config-changed`.
- Czyste funkcje eksportowane (testowane w node, `tests/js/editor.test.mjs`):
  - `applyPlan(config, plan) -> config` — ustawia `plan_data`, usuwa `plan`; nazwy pokoi: zachowuje `name` z poprzedniego `plan_data` dla tego samego `id`; encje bez zmian.
  - `renameRoom(config, roomId, name) -> config`
  - `addEntity(config, entityId) -> config` — pozycja = środek `bounds`, zaokrąglona; duplikat → bez zmian.
  - `moveEntity(config, index, x, y) -> config` — przycięcie do `bounds`, zaokrąglenie.
  - `updateEntity(config, index, patch) -> config` — puste stringi usuwają klucz (`name`, `icon`).
  - `removeEntity(config, index) -> config`
- UI (shadow DOM): przycisk „Wczytaj plik .sh3d” (`<input type=file accept=".sh3d">`), status (`8 pokoi · 45 mebli` lub błąd w `.error`), podgląd planu z plakietkami `.drag-badge` (pointer capture, pozycja na żywo, `config-changed` na `pointerup`), lista pokoi (`input.room-name[data-room-id]`, klik w `path.room` → klasa `selected` + fokus), lista encji (wiersz: ikona, id, `input.ent-name`, `input.ent-icon`, `button.remove`), dodawanie: `ha-form` z `selector: { entity: {} }`, gdy `customElements.get('ha-form')`; inaczej `<input list>` z `hass.states` + przycisk „Dodaj”.
- [ ] **Step 1: Testy (fail):** node — każda czysta funkcja: niemutowanie wejścia, `applyPlan` zachowuje nazwę dla tego samego id, `moveEntity(…, 99999, -5)` → przycięte do `maxX`/`minY`, `addEntity` duplikat bez zmian, `updateEntity` z `''` usuwa `name`. e2e (`demo/editor.html` z fake hass, bez `ha-form`): `setInputFiles` z buforem ZIP (tworzony przez python w teście) → status „2 pokoje”; wpisanie nazwy pokoju → ostatni `config-changed` ma nazwę; dodanie `light.salon` przez fallback → plakietka; przeciągnięcie plakietki o 100 px → `x` się zmienia; `remove` → encji brak; plik nie-ZIP → `.error` z komunikatem z Review Focus #1 i brak `config-changed`.
- [ ] **Step 2–4:** FAIL → implementacja → PASS; zrzut ekranu edytora (desktop i 390px) obejrzany.
- [ ] **Step 5:** README: sekcja „Edytor wizualny”; commit `feat: visual card editor`; push.
