# Floorplan Card dla Home Assistant

Interaktywny plan mieszkania z pliku Sweet Home 3D, w 2D albo jako model 3D.
Urządzenia z Home Assistanta są ikonami w miejscach, gdzie naprawdę stoją.
Klik w ikonę otwiera popup dopasowany do rodzaju urządzenia. Światła są
wyjątkiem: klik je włącza i wyłącza, a przytrzymanie otwiera popup.

## Co potrafi

- **Plan 2D i model 3D z jednego pliku `.sh3d`.** Plan pokazuje pokoje i
  meble z góry. Model 3D ma tekstury, meble, cienie i światło dzienne według
  słońca: po zmroku pokoje ciemnieją, a włączone lampy je oświetlają.
- **Nawigacja w 3D.** Klik w pokój przybliża kamerę i pokazuje wszystkie jego
  urządzenia. W pozostałych miejscach widać tylko włączone urządzenia, jako
  małe ikony. Nad pokojami wiszą odczyty temperatury i wilgotności.
- **Popupy urządzeń:**
  - światła (po przytrzymaniu): jasność, barwa i kolor, sterowanie kilkoma
    naraz;
  - głośniki (Music Assistant): teraz gra, głośność, playlisty, grupowanie;
    do tego mini player pod planem;
  - odkurzacz (Roborock): sterowanie i sprzątanie wybranych pokoi;
  - klimatyzacja (np. Tuya): tryby, temperatura, nawiew i swing, a ikona
    „dmucha” powietrzem w kolorze trybu, gdy klimatyzacja pracuje;
  - termostaty, oczyszczacze, nawilżacze;
  - AGD Home Connect (zmywarka, pralka): postęp programu i start zdalny.

  Popup sam dokłada pozostałe encje tego samego urządzenia, np. czujniki czy
  przełączniki.
- **Własne obiekty 3D.** Możesz dodać model GLB, glTF, OBJ albo DAE, np.
  oczyszczacz, ustawić go w edytorze i połączyć z encją.
- **Pełny ekran, grupowanie bliskich ikon, edytor wizualny** z podglądem i
  przeciąganiem ikon.

## Instalacja

**HACS (zalecana):**
1. Otwórz HACS → ⋮ → **Custom repositories**.
2. Dodaj `https://github.com/czarnecki-michal/room_card` z typem
   **Dashboard**.
3. Pobierz **Floorplan Card** i odśwież przeglądarkę.

**Ręcznie:**
1. Skopiuj `dist/floorplan-card.js` i `dist/floorplan-twin.js` do
   `/config/www/floorplan/`.
2. Dodaj zasób `/local/floorplan/floorplan-card.js?v=1` (moduł JavaScript).
3. Po każdej aktualizacji zwiększ `?v=` w adresie zasobu.

**Nie widać nowej wersji?** Wersja jest w prawym górnym rogu edytora karty.
Jeśli jest stara:
1. W HACS wybierz **Redownload**.
2. Zrób twarde odświeżenie (Ctrl+Shift+R).
3. W aplikacji mobilnej wyczyść pamięć podręczną ramek: Ustawienia →
   Companion app → Debugowanie.

## Pierwsze kroki

1. Wrzuć plik `.sh3d` do folderu `www` w konfiguracji HA. W dodatku File
   editor jest to `homeassistant/www/`.
2. Dodaj kartę *Floorplan Card – plan 2D* albo *Floorplan Card – model 3D*.
3. W edytorze wpisz ścieżkę pliku, np. `homeassistant/www/mieszkanie.sh3d`.
4. Nazwij pokoje i przypnij im czujniki temperatury i wilgotności.
5. Dodaj urządzenia i przeciągnij ich ikony na miejsca. Zapisz kartę.

Po zmianach w Sweet Home wystarczy podmienić plik. Ustawienia karty zostają.

**Plik za duży?** Home Assistant przyjmuje do ok. 16 MB. Możesz go zmniejszyć
przyciskiem **🗜 Zmniejsz plik .sh3d** w edytorze: kompresja nie zmienia
treści pliku. Możesz też wrzucić plik przez Samba share.

## Konfiguracja

Większość opcji ustawia edytor wizualny. Przykład w YAML:

```yaml
type: custom:floorplan-card
model: homeassistant/www/mieszkanie.sh3d
room_temperatures:
  room-5022d2c1-…: sensor.temperatura_salon
entities:
  - entity: light.salon
    x: 1560
    y: 1150
  - entity: media_player.salon
    x: 1420
    y: 1380
    name: Salon
```

| Opcja | Opis |
|---|---|
| `model` | plik `.sh3d` w folderze www (`homeassistant/www/x.sh3d`, `x.sh3d` albo `/local/x.sh3d`) |
| `mode` | `2d`, `3d` albo brak (plan z przełącznikiem 3D) |
| `view` | widok startowy przy przełączniku: `2d` albo `3d` |
| `room_names` | `{ id_pokoju: nazwa }` |
| `room_temperatures`, `room_humidities` | `{ id_pokoju: encja }`: odczyty przy pokojach |
| `entities` | urządzenia: `entity`, `x`, `y` (cm, układ Sweet Home); opcjonalnie `name`, `icon`, `z`, `room`, `related`, `power_entity`, `rooms` |
| `objects` | własne obiekty 3D (ustawia je edytor) |
| `walls` | domyślna wysokość ścian w 3D: `high`, `medium`, `low` |
| `daylight` | `false`: 3D zawsze w świetle dziennym |
| `twin_shadows` | `false`: bez cieni (słabsze tablety) |
| `furniture` | plan 2D: `false` ukrywa meble, `boxes` rysuje prostokąty |
| `group`, `group_distance` | łączenie bliskich ikon w 2D |
| `mini_player` | `false` ukrywa mini player |
| `debug` | pokazuje współrzędne kliknięcia |

## Wskazówki

**Głośnik, który ma milczeć w nocy.** Ustaw przy głośniku `power_entity`, czyli
`input_boolean` albo gniazdko `switch`. Gdy jest wyłączone, karta nie zagra.
Blueprint [`speaker_guard.yaml`](blueprints/automation/speaker_guard.yaml)
zatrzymuje też odtwarzanie uruchomione spoza karty.

**Pokoje odkurzacza Roborock.** Pokoje muszą być nazwane w aplikacji Roborock.
Karta łączy je z pokojami planu po nazwie. Inne połączysz w edytorze: przy
odkurzaczu rozwiń „Pokoje do sprzątania”. Listę numerów pokoi pokazuje akcja
`roborock.get_maps`.

**Music Assistant** jest potrzebny do playlist i grupowania głośników.

## Rozwój

```bash
npm install && npm run build   # buduje dist/
npm test                       # testy jednostkowe
npm run e2e && npm run e2e:dist
python3 -m http.server         # demo: http://localhost:8000/demo/
```

Demo działa bez Home Assistanta. Kod karty jest w `www/floorplan/`, moduły
urządzeń w `www/floorplan/modules/`, a konwerter Pythona w `tools/`.
