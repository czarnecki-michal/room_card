# Floorplan Card dla Home Assistant

Interaktywny plan mieszkania generowany z modelu Sweet Home 3D. Encje są
klikalnymi ikonami w miejscach, gdzie naprawdę stoją. Głośniki Music Assistant
otwierają popup z paskiem „teraz gra” i ostatnio odtwarzanymi playlistami.

- Klik w głośnik (`media_player`) otwiera mały popup obok ikony (na telefonie
  panel od dołu ekranu) z play/pauzą, następnym utworem,
  głośnością i rzędem ostatnio odtwarzanych playlist. Klik w playlistę włącza ją
  na tym głośniku.
- Sekcja **„Graj też na”** w popupie łączy inne głośniki z karty w grupę
  (`media_player.join` / `unjoin`), żeby grały to samo.
- Gdy włączasz muzykę na głośniku, a inny głośnik z karty już gra, popup
  najpierw pyta, co zrobić. Spotify pozwala na jeden strumień naraz. Możesz
  **zatrzymać tamten głośnik i grać tutaj**, **przenieść** muzykę
  (`music_assistant.transfer_queue`), **dołączyć** do grupy albo **grać mimo to**
  (np. radio spoza Spotify). Błędy pokazują się w popupie, a nie jako ogólne
  powiadomienie HA.
- **Mini player** pod planem pokazuje, co gra albo jest wstrzymane: okładkę,
  tytuł i głośniki (grupa w jednym wierszu). Ma przyciski play/pauza i
  następny utwór, a klik w wiersz otwiera popup głośnika.
- Klik w światło z regulacją jasności otwiera popup z włącznikiem, jasnością,
  barwą bieli i kolorami (gotowe próbki i własny kolor). Popup pokazuje tylko
  to, co dana lampa obsługuje. Włączone światło **rozświetla swój pokój na
  planie** delikatną poświatą w swoim kolorze, z siłą zależną od jasności, a
  ikona przyjmuje jego kolor.
- **Wiele świateł naraz:** gdy na planie są co najmniej 2 światła, pojawia się
  przycisk zaznaczania. Klikasz kolejne lampy, a pasek na dole pozwala je
  włączyć, wyłączyć albo otworzyć wspólny popup jasności i koloru.
- **Odkurzacz (np. Roborock):** ikona pokazuje poziom baterii i „sprząta”
  (animacja) podczas pracy. Popup ma status, baterię, przyciski start/pauza,
  stop, powrót do stacji i lokalizuj oraz wybór mocy ssania.
- **Termostaty / głowice (`climate`):** ikona pokazuje aktualną temperaturę.
  Gdy grzejnik grzeje (`hvac_action: heating`), ikona robi się pomarańczowa i
  unosi się nad nią ciepło (bez poświaty na planie). Popup ma przełącznik
  wł./wył., temperaturę zadaną −/+, tryby (wył./grzanie/auto) i presety.
- Klik w zwykłe światło wł./wył., przełącznik, wiatrak, nawilżacz albo
  `input_boolean` włącza lub wyłącza encję.
- Popup głośnika: u góry nazwa, stan i przełącznik wł./wył. (jeśli odtwarzacz
  go obsługuje), pod spodem karta „teraz gra” z play/pauza i następnym, jeden
  suwak głośności (w grupie zmienia wszystkie proporcjonalnie), playlisty i
  zwijana sekcja **Graj też na** – tam dołączasz inne głośniki i ustawiasz
  głośność każdego z nich osobno.
- Klik w pozostałe encje oraz przytrzymanie (0,5 s) dowolnej ikony otwiera
  standardowe okno „więcej informacji”.

## Instalacja przez HACS (zalecana)

1. **HACS → ⋮ → Custom repositories** → `https://github.com/czarnecki-michal/room_card`, typ **Dashboard**.
2. Znajdź **Floorplan Card** w HACS i kliknij **Download**. HACS sam doda zasób
   `/hacsfiles/room_card/floorplan-card.js`.
3. Odśwież przeglądarkę.

## Najprościej: edytor wizualny

1. Zainstaluj kartę (HACS albo ręcznie, punkt 2 niżej).
2. Na dashboardzie wybierz **Dodaj kartę → Floorplan Card**.
3. W edytorze kliknij **Wczytaj plik .sh3d** i wskaż swój model z Sweet Home 3D.
   Plik jest przetwarzany w przeglądarce, a plan zapisuje się w konfiguracji
   karty (`plan_data`). Nie trzeba niczego kopiować na serwer.
4. Nadaj nazwy pokojom. Kliknięcie pokoju na podglądzie przenosi do jego pola.
5. Dodaj encje i przeciągnij ich ikony w miejsca, gdzie stoją. Opcjonalnie
   ustaw nazwę i ikonę.
6. Zapisz kartę.

Ponowne wczytanie zmienionego modelu zachowuje encje oraz nazwy pokoi.

## 1. (Alternatywa) Wygeneruj plan skryptem

```bash
python3 tools/sh3d_to_plan.py ~/model.sh3d -o www/floorplan/plan.json \
  --names tools/rooms.json --preview preview.svg
```

- `preview.svg` pokazuje numer każdego pokoju. W `tools/rooms.json` przypisz
  numer (albo id pokoju) do nazwy, np. `{"1": "Salon z aneksem"}`.
- Po każdej zmianie w Sweet Home uruchom komendę jeszcze raz.
- Wymaga tylko Pythona 3, bez dodatkowych pakietów.

## 2. Instalacja ręczna (bez HACS)

1. Skopiuj `dist/floorplan-card.js` do `/config/www/floorplan/`. Jeśli
   używasz `plan: URL` zamiast edytora, skopiuj tam też `plan.json`.
2. Wejdź w **Ustawienia → Pulpity → ⋮ → Zasoby → Dodaj zasób**:
   - URL: `/local/floorplan/floorplan-card.js?v=1`
   - Typ: **Moduł JavaScript**
3. Po każdej aktualizacji plików zwiększ `?v=` w adresie zasobu, żeby
   przeglądarka nie trzymała starej wersji.

## 3. Konfiguracja karty

```yaml
type: custom:floorplan-card
plan: /local/floorplan/plan.json
debug: true            # klik w plan pokazuje współrzędne x/y – wyłącz po ustawieniu ikon
entities:
  - entity: media_player.satellite1
    x: 1455
    y: 560
    name: Pokoik
  - entity: media_player.sendspin_salon
    x: 1420
    y: 1380
    name: Salon
  - entity: light.salon
    x: 1560
    y: 1150
```

| Opcja | Opis |
|---|---|
| `plan_data` | plan zapisany w konfiguracji (ustawia go edytor) |
| `plan` | URL do `plan.json`, gdy nie ma `plan_data` |
| `entities[].entity` | id encji (wymagane) |
| `entities[].x`, `y` | pozycja w cm, w układzie modelu Sweet Home (wymagane) |
| `entities[].name` | nazwa w popupie (domyślnie `friendly_name`) |
| `entities[].icon` | własna ikona, np. `mdi:speaker-wireless` |
| `entities[].type` | wymuszenie modułu: `speaker` albo `default` |
| `ma_config_entry_id` | id wpisu Music Assistant (domyślnie wykrywany automatycznie) |
| `mini_player` | `false` ukrywa mini player pod planem (domyślnie włączony) |
| `debug` | pokazuje współrzędne kliknięcia, przydatne do ustawiania ikon |

Popup głośnika używa usług `music_assistant.get_library` (playlisty posortowane
po `last_played_desc`) i `music_assistant.play_media`. Potrzebna jest więc
integracja **Music Assistant** w Home Assistant. Odtwarzacze muszą być encjami
tej integracji.

## Rozwój

```bash
npm install && npm run build              # składa dist/floorplan-card.js (commitowany)
npm test                                  # testy jednostkowe JS (+ czy dist jest aktualny)
python3 -m pytest -q                      # testy konwertera
npm run e2e && npm run e2e:dist          # demo karty i edytora w Chromium (źródła / dist)
python3 -m http.server                    # potem http://localhost:8000/demo/ i /demo/editor.html
```

Strona `demo/` działa bez Home Assistanta, na udawanym obiekcie `hass`.

Struktura: `tools/` to konwerter, `www/floorplan/` to karta (ES moduły, bez
budowania), `www/floorplan/modules/` to moduły typów encji. Kolejne typy
(światło z podświetlaniem pokoju, odkurzacz, …) dodaje się przez
`registerModule()`.
