# Floorplan Card dla Home Assistant

Interaktywny plan mieszkania generowany z modelu Sweet Home 3D. Encje są
klikalnymi ikonami w miejscach, gdzie naprawdę stoją. Głośniki Music Assistant
otwierają popup z paskiem „teraz gra” i ostatnio odtwarzanymi playlistami.

- Klik w głośnik (`media_player`) otwiera popup z play/pauzą, następnym utworem,
  głośnością i siatką ostatnio odtwarzanych playlist. Klik w playlistę włącza ją
  na tym głośniku.
- Klik w światło, przełącznik, wiatrak, nawilżacz albo `input_boolean` włącza
  lub wyłącza encję.
- Klik w pozostałe encje oraz przytrzymanie (0,5 s) dowolnej ikony otwiera
  standardowe okno „więcej informacji”.

## Najprościej: edytor wizualny

1. Zainstaluj kartę (punkt 2 niżej).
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

## 2. Zainstaluj kartę w Home Assistant

1. Skopiuj cały folder `www/floorplan` do `/config/www/floorplan`.
   Musi w nim być też `plan.json`.
2. Wejdź w **Ustawienia → Pulpity → ⋮ → Zasoby → Dodaj zasób**:
   - URL: `/local/floorplan/floorplan-card.js?v=1`
   - Typ: **Moduł JavaScript**
3. Po każdej aktualizacji plików zwiększ `?v=` w adresie zasobu, żeby
   przeglądarka nie trzymała starej wersji. Karta składa się z kilku plików,
   a `?v=` odświeża tylko główny. Jeśli nadal widzisz starą wersję, wyczyść
   pamięć podręczną przeglądarki (w aplikacji mobilnej: Ustawienia aplikacji →
   Debugowanie → Wyczyść pamięć podręczną).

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
| `debug` | pokazuje współrzędne kliknięcia, przydatne do ustawiania ikon |

Popup głośnika używa usług `music_assistant.get_library` (playlisty posortowane
po `last_played_desc`) i `music_assistant.play_media`. Potrzebna jest więc
integracja **Music Assistant** w Home Assistant. Odtwarzacze muszą być encjami
tej integracji.

## Rozwój

```bash
npm test                                  # testy jednostkowe JS (node --test)
python3 -m pytest -q                      # testy konwertera
npm run e2e                               # demo karty i edytora w Chromium
python3 -m http.server                    # potem http://localhost:8000/demo/ i /demo/editor.html
```

Strona `demo/` działa bez Home Assistanta, na udawanym obiekcie `hass`.

Struktura: `tools/` to konwerter, `www/floorplan/` to karta (ES moduły, bez
budowania), `www/floorplan/modules/` to moduły typów encji. Kolejne typy
(światło z podświetlaniem pokoju, odkurzacz, …) dodaje się przez
`registerModule()`.
