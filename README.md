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
- **Sprzątanie wybranych pokoi (Roborock):** w popupie odkurzacza zaznaczasz
  pokoje (kafelki albo klik w pokój na planie – podświetla się na niebiesko),
  opcjonalnie „2×”, i klikasz „Sprzątaj zaznaczone”. Karta pobiera pokoje z
  odkurzacza (`roborock.get_maps`) i sama łączy je z pokojami planu po nazwie
  („Salon” ↔ „Salon z aneksem”). Gdy nazwy się różnią, połącz je w edytorze:
  wiersz odkurzacza → „Pokoje do sprzątania”. Sprzątanie wysyła
  `vacuum.send_command` z `app_segment_clean` – tak samo jak integracja Roborock.
- **Termostaty / głowice (`climate`):** temperatury nie ma przy ikonie
  grzejnika. Pokazuje ją pokój (patrz „Temperatura pokoju” niżej).
  Gdy grzejnik grzeje (`hvac_action: heating`), ikona robi się pomarańczowa
  (bez animacji i poświaty). Popup ma przełącznik
  wł./wył., temperaturę zadaną −/+, tryby (wył./grzanie/auto) i presety.
- **Widok 3D (jak w Simsach):** przycisk **3D** w lewym górnym rogu stawia
  ściany z modelu Sweet Home 3D (z otworami drzwi i szybami okien). Wysokość
  ścian: **Wysokie** (pełne), **Średnie** (~95 cm, widać wnętrza) albo
  **Niskie** (~30 cm). Obracasz przyciskami ⟲ ⟳ albo przeciągając po planie
  (w poziomie obrót, w pionie pochylenie). Ikony zawsze patrzą w stronę
  kamery. Wybór widoku zapamiętuje przeglądarka.
  Całe mieszkanie w 3D pokazuje same pokoje: nazwę i temperaturę, bez ikon
  urządzeń. **Klik w pokój** (albo w jego nazwę) płynnie przybliża kamerę do
  pokoju. Dopiero wtedy widać jego urządzenia, a ikony działają jak w 2D.
  **← Mieszkanie** albo klik poza mieszkaniem wraca do całości. **Kółko myszy
  albo szczypnięcie** przybliża widok w miejscu kursora, a dwoma palcami można
  też przesuwać. Bliźniak działa tak samo: klik w pokój podlatuje do niego
  kamerą.
- **Temperatura pokoju (`room_temperatures`, albo pole 🌡 przy pokoju w
  edytorze):** do każdego pokoju możesz przypiąć czujnik temperatury
  (`sensor.*`) albo termostat (`climate.*`, liczy się jego aktualna
  temperatura). Temperatura pojawia się pod nazwą pokoju w 2D i obok nazwy
  w 3D i w bliźniaku.
- **Meble z Sweet Home 3D:** plan pokazuje meble i lampy z modelu jako
  proste symbole widziane z góry: łóżko z poduszkami, kanapa z oparciem,
  wanna, WC, umywalka, płyta grzewcza, krzesła, szafy. Szafki wiszące i lampy
  pod sufitem są przerywane. W 3D meble są bryłami w swoich kolorach z modelu,
  przyciętymi do wybranej wysokości ścian.
- **Kształty mebli z modeli 3D:** przy wczytywaniu `.sh3d` edytor czyta też
  modele mebli (OBJ i Collada z pliku) i wylicza ich obrys z góry oraz w trzech
  warstwach wysokości. W 2D krzesła, fotele, stoły czy telewizory mają swój
  prawdziwy kształt. W 3D kanapa ma niskie siedzisko i wyższe oparcie, krzesło
  siedzisko i oparcie, stół blat. Meble, które z góry są zwykłym prostokątem,
  zostają prostymi bryłami. Wczytanie dużego modelu trwa kilka sekund (postęp
  widać w edytorze). Plan wczytany starszą wersją karty: wczytaj plik `.sh3d`
  ponownie, żeby dostać wysokości, lampy i kształty. `furniture: boxes` używa
  samych prostych brył (lżejsze 3D), `furniture: false` ukrywa meble.
  Skrypt `tools/sh3d_to_plan.py` kształtów nie liczy, robi to tylko edytor.
- **Grupowanie ikon (`group: true`, albo „Opcje” w edytorze):** ikony leżące
  blisko siebie zlewają się w jedną kroplę z licznikiem i ikoną włączonego
  urządzenia. Klik „rozlewa” ją: ikony wypływają jak gęsty płyn, rozciągają
  szyjki i odrywają się na okręgu wokół kropli. Klik obok (albo ✕ w środku)
  wciąga je z powrotem. Grupowanie działa w 2D i 3D (w 3D liczy się na nowo po
  obróceniu widoku) oraz po zmianie szerokości karty, więc na telefonie łączy
  więcej ikon niż na monitorze.
- **Bliźniak 3D (`twin: /local/mieszkanie.sh3d`):** przycisk **Bliźniak** buduje
  mieszkanie w WebGL (three.js) prosto z pliku Sweet Home 3D. Nie trzeba niczego
  eksportować. Bliźniak ma podłogi z teksturami (parkiet, płytki), ściany w
  kolorach z modelu z prawdziwymi otworami drzwi i okien oraz wszystkie meble,
  lampy, drzwi i okna jako modele 3D z materiałami. Ma też cienie. Ikony encji
  stoją w scenie i działają jak zwykle. Włączone światła z HA świecą w swoim
  kolorze. Widok obraca się przeciąganiem, przybliża kółkiem lub szczypnięciem,
  a dwoma palcami się przesuwa. Przyciski Wysokie/Średnie/Niskie przycinają
  ściany, a z nimi drzwi i okna. Pierwszy kadr jest ustawiony jak widok z
  lotu ptaka zapisany w Sweet Home.
  Plik `.sh3d` wrzuć do `/config/www/` (np. przez File editor albo Samba) i
  wpisz `/local/nazwa.sh3d` w „Opcjach” edytora. three.js jest w osobnym pliku
  `floorplan-twin.js` (~600 kB, HACS pobiera go razem z kartą). Wczytuje się
  dopiero po kliknięciu **Bliźniak**, więc zwykły plan się nie spowalnia.
- **Oczyszczacz powietrza / wiatrak (`fan.*`, np. Klarta przez Tuya):** ikona
  pokazuje PM2.5, gdy urządzenie ma taki czujnik (zwykły wiatrak się kręci).
  Popup: wł./wył., tryby (Auto, Sen, Ręczny…), prędkość, oscylacja.
- **Nawilżacz (`humidifier.*`, np. Smartmi przez Xiaomi Miio):** ikona pokazuje
  aktualną wilgotność. Popup: wł./wył., wilgotność teraz i docelowa −/+, tryby.
- W obu popupach karta sama dokłada **pozostałe encje tego samego urządzenia**
  (z rejestru urządzeń HA): czujniki jako kafelki (PM2.5, filtr, poziom wody,
  temperatura…), przełączniki (blokada rodzicielska, dźwięk, podświetlenie) i
  listy wyboru (np. jasność LED). Brakujące encje z innego urządzenia możesz
  dopisać w YAML: `related: [sensor.…, switch.…]`.
- Klik w zwykłe światło wł./wył., przełącznik albo
  `input_boolean` włącza lub wyłącza encję.
- Popup głośnika: u góry nazwa, stan i przełącznik wł./wył., pod spodem karta „teraz gra” z play/pauza i następnym, jeden
  suwak głośności (zawsze tylko dla klikniętego głośnika, także w grupie),
  playlisty i **Graj też na**: kafelki innych głośników, klik dołącza albo
  odłącza (✓ = gra razem, „fala” = ten głośnik gra teraz coś innego).

### Przełącznik głośnika i blokada na noc

Przełącznik w popupie działa w jednym z trzech trybów, zależnie od tego, co
jest dostępne:

1. **Blokada (`power_entity`)** – najpewniejsza. Ustaw przy głośniku encję
   `input_boolean.…` albo `switch.…` (pole „Blokada / zasilanie” w edytorze).
   Wyłączenie zatrzymuje muzykę i wyłącza tę encję, a ikona na planie robi się
   przekreślona. Próba grania z karty pyta „Włącz i graj?”.
2. **Wł./wył. odtwarzacza** – gdy odtwarzacz obsługuje `media_player.turn_off`.
3. **Graj / stop** – gdy nie ma żadnej z powyższych opcji.

Sama karta nie powstrzyma głośnika, który uruchomi coś innego (automatyzacja,
Spotify Connect, telefon). Do tego jest blueprint
[`blueprints/automation/speaker_guard.yaml`](blueprints/automation/speaker_guard.yaml):
gdy blokada jest wyłączona, każde rozpoczęcie odtwarzania jest od razu
zatrzymywane (opcjonalnie także wyciszane do 0).

Zalecana konfiguracja:

1. **Pomocnicy → Utwórz → Przełącznik** (`input_boolean`), np.
   „Głośnik sypialnia może grać”.
2. Zaimportuj blueprint (Ustawienia → Automatyzacje → Blueprinty → Importuj,
   link do pliku z GitHuba) i utwórz automatyzację: głośnik + ten przełącznik.
3. W karcie ustaw ten przełącznik jako `power_entity` głośnika.
4. Opcjonalnie: automatyzacja, która wyłącza przełącznik o 23:00, i (jeśli
   chcesz) włącza o 7:00.

Jeśli wzmacniacz głośnika ma osobne zasilanie na inteligentnym gniazdku, możesz
podać to gniazdko (`switch.…`) jako `power_entity` – to fizyczne odcięcie
dźwięku. Nie odcinaj w ten sposób zasilania Raspberry Pi (ryzyko uszkodzenia
karty SD) – dla RPi używaj przełącznika pomocnika i blueprintu.
- Klik w pozostałe encje oraz przytrzymanie (0,5 s) dowolnej ikony otwiera
  standardowe okno „więcej informacji”.

## Instalacja przez HACS (zalecana)

1. **HACS → ⋮ → Custom repositories** → `https://github.com/czarnecki-michal/room_card`, typ **Dashboard**.
2. Znajdź **Floorplan Card** w HACS i kliknij **Download**. HACS sam doda zasób
   `/hacsfiles/room_card/floorplan-card.js`.
3. Odśwież przeglądarkę.

**Nie widzisz nowych funkcji po aktualizacji?** Przeglądarka i aplikacja HA
mocno trzymają stary plik karty w pamięci podręcznej. Sprawdź wersję: w
edytorze karty, w prawym górnym rogu (np. `v0.5.0`), albo w konsoli
przeglądarki (napis `FLOORPLAN-CARD 0.5.0`). Jeśli jest starsza:
HACS → Floorplan Card → ⋮ → **Redownload**. Potem zrób twarde odświeżenie
(Ctrl+Shift+R). W aplikacji mobilnej: Ustawienia → Companion app →
Debugowanie → **Wyczyść pamięć podręczną ramek**.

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

1. Skopiuj `dist/floorplan-card.js` (i `dist/floorplan-twin.js`, jeśli chcesz
   bliźniaka) do `/config/www/floorplan/`. Jeśli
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
| `entities[].power_entity` | głośniki: `input_boolean` lub `switch` blokady albo zasilania (patrz „Przełącznik głośnika i blokada na noc”) |
| `entities[].rooms` | odkurzacz: `{ id_pokoju_planu: id_segmentu }`, nadpisuje łączenie po nazwie |
| `view` | domyślny widok: `2d` (domyślnie), `3d` albo `twin` |
| `room_temperatures` | `{ id_pokoju: sensor.… / climate.… }`: temperatura pokazywana przy nazwie pokoju (ustawia ją edytor) |
| `entities[].room` | id pokoju, do którego należy ikona w 3D (domyślnie pokój, w którym stoi) |
| `twin` | URL pliku `.sh3d` dla bliźniaka 3D, np. `/local/mieszkanie.sh3d` |
| `twin_shadows` | `false` wyłącza cienie w bliźniaku (szybciej na słabych tabletach) |
| `twin_script` | własny adres `floorplan-twin.js`, gdy nie leży obok pliku karty |
| `entities[].z` | wysokość ikony nad podłogą w bliźniaku, w cm (domyślnie `110`) |
| `walls` | domyślna wysokość ścian w 3D: `high`, `medium` (domyślnie) albo `low` |
| `group` | `true` łączy ikony leżące blisko siebie w jedną „kroplę” z licznikiem; klik rozlewa ją na pojedyncze ikony (tylko widok 2D) |
| `furniture` | `false` ukrywa meble z modelu, `boxes` rysuje je jako proste bryły bez kształtów z modeli 3D (domyślnie pokazane z kształtami) |
| `group_distance` | odległość w pikselach ekranu, poniżej której ikony się łączą (domyślnie `44`) |
| `entities[].related` | oczyszczacz/nawilżacz: dodatkowe encje do pokazania w popupie |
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
