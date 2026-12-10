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
- **Widok 3D = bliźniak mieszkania:** przycisk **3D** w lewym górnym rogu
  buduje mieszkanie w WebGL (three.js) prosto z pliku Sweet Home 3D. Są
  podłogi z teksturami, ściany w kolorach z modelu z otworami drzwi i okien,
  wszystkie meble, lampy, drzwi i okna jako modele 3D z materiałami oraz
  cienie. Wysokość ścian: **Wysokie**, **Średnie** albo **Niskie**. Meble
  zostają w pełnej wysokości. Obracasz przeciąganiem albo przyciskami ⟲ ⟳,
  przybliżasz kółkiem albo szczypnięciem, przesuwasz dwoma palcami. Pierwszy
  kadr jest ustawiony jak widok z lotu ptaka zapisany w Sweet Home.
  **Światło dzienne:** widok 3D jest jasny w dzień i ciemny w nocy, według
  `sun.sun` z Home Assistant (płynny zmierzch). Słońce świeci z kierunku, w
  którym naprawdę jest (północ z kompasu w Sweet Home). Po zmroku pokoje są
  ciemne, a światła włączone w HA oświetlają swoje pokoje, w swoim kolorze.
  Ściany zatrzymują światło, nawet przycięte. Suwak ☀ obok przycisków ścian
  ustawia jasność ręcznie (do testów), a **Auto** wraca do słońca.
  `daylight: false` wyłącza zmianę światła (zawsze dzień).
  Całe mieszkanie pokazuje sam model, bez nazw pokoi. Nad pokojami z
  czujnikami (`room_temperatures` / `room_humidities`) wiszą małe etykiety z
  samymi odczytami, np. `21,6° 41%`, także po wejściu do pokoju. Po wczytaniu na chwilę
  pojawia się podpowiedź
  „Dotknij pokoju, żeby zobaczyć urządzenia”. **Klik w pokój**
  (w podłogę albo w nazwę) płynnie podlatuje kamerą do pokoju. Dopiero wtedy
  widać wszystkie jego urządzenia, a ikony działają jak w 2D. W całym
  mieszkaniu i w pozostałych pokojach widać tylko włączone urządzenia, jako
  małe ikony bez podpisów (klik też otwiera popup). **← Mieszkanie** albo klik
  poza mieszkaniem wraca do całości. Włączone światła z HA świecą w scenie w
  swoim kolorze. Bez pliku `.sh3d` (stary `plan_data` / `plan.json`) karta ma
  tylko widok 2D.
  three.js jest w osobnym pliku `floorplan-twin.js` (~600 kB, HACS pobiera go
  razem z kartą). Wczytuje się dopiero po kliknięciu **3D**, więc plan 2D się
  nie spowalnia.
- **Obiekty 3D (sekcja 5 w edytorze):** własne modele, których nie ma w pliku
  Sweet Home, np. oczyszczacz. Wrzuć plik modelu (najlepiej **GLB**, też glTF,
  OBJ, DAE) do `homeassistant/www/`, kliknij **+ Dodaj obiekt** i wpisz jego
  ścieżkę. Na podglądzie przeciągasz żółty prostokąt, przyciskami ⟲ ⟳ obracasz
  co 15°. Wymiary podajesz w cm: jeden wymiar skaluje model w proporcji, trzy
  go rozciągają. Obiekt jest w widoku 3D (z cieniem), a na planie 2D jako
  prostokąt. Modele znajdziesz np. na Sketchfab albo w 3D Warehouse.
  W polu **Urządzenie** możesz połączyć obiekt z encją, np. model oczyszczacza
  z `fan.klarta`. Ikona tej encji stoi wtedy na obiekcie (w 3D trochę nad nim)
  i przesuwa się razem z nim. Nie trzeba jej dodawać osobno w Urządzeniach.
- **Pełny ekran:** przycisk ⛶ w prawym górnym rogu powiększa kartę na cały
  ekran (w 2D i 3D), nad nagłówkiem i menu Home Assistant. Popupy urządzeń
  działają normalnie. Esc zamyka najpierw popup, potem pełny ekran (albo ✕).
  Encja bez własnego popupu otwiera okno Home Assistant: wtedy karta wychodzi
  z pełnego ekranu.
- **Dwie karty do wyboru:** w **Dodaj kartę** są *Floorplan Card – plan 2D* i
  *Floorplan Card – model 3D*. Rodzaj można też zmienić w edytorze (Plan 2D /
  Model 3D / 2D + 3D z przełącznikiem). Karty skonfigurowane wcześniej mają
  przełącznik 2D/3D jak dotąd.
- **Temperatura i wilgotność pokoju (`room_temperatures`, `room_humidities`,
  albo pola 🌡 i 💧 przy pokoju w edytorze):** do każdego pokoju możesz przypiąć
  czujnik temperatury (`sensor.*` albo termostat `climate.*`) i czujnik
  wilgotności (`sensor.*` albo nawilżacz `humidifier.*`). Wartości z jednostką,
  np. `21,6 °C · 41 %`, pokazują się pod nazwą pokoju w 2D i w 3D.
- **Meble z Sweet Home 3D:** plan 2D pokazuje meble i lampy z modelu
  widziane z góry. Kształt każdego mebla jest liczony z jego modelu 3D (OBJ i
  Collada z pliku), więc krzesła, fotele, stoły czy telewizory mają swój
  prawdziwy obrys. Meble bez modelu dostają symbol: łóżko z poduszkami, wanna,
  WC, umywalka, płyta grzewcza. Szafki wiszące i lampy pod sufitem są
  przerywane. `furniture: boxes` rysuje same prostokąty, `furniture: false`
  ukrywa meble.
- **Grupowanie ikon (`group: true`, albo „Opcje” w edytorze):** ikony leżące
  blisko siebie zlewają się w jedną kroplę z licznikiem i ikoną włączonego
  urządzenia. Klik „rozlewa” ją: ikony wypływają jak gęsty płyn, rozciągają
  szyjki i odrywają się na okręgu wokół kropli. Klik obok (albo ✕ w środku)
  wciąga je z powrotem. Grupowanie działa w 2D i liczy się na nowo po zmianie
  szerokości karty, więc na telefonie łączy więcej ikon niż na monitorze.
- **Zmywarka, pralka, suszarka (Home Connect: Bosch, Siemens…):** dodaj
  encję stanu pracy urządzenia, np. `sensor.zmywarka_operation_state`. Karta
  sama znajdzie resztę encji urządzenia: postęp, godzinę końca, drzwi,
  program, przyciski pauzy, wznowienia i stopu, zasilanie oraz sól i
  nabłyszczacz. Ikona pokazuje postęp (np. `62%`), a po skończeniu świeci na
  zielono z napisem „Gotowe”. Popup ma pierścień postępu z czasem do końca,
  program, drzwi i ostrzeżenia, a do tego pauzę, wznowienie i stop. Bez
  uruchomionego programu daje wybór programu do startu, jeśli na urządzeniu
  włączony jest „Start zdalny”.
- **Wygląd popupów:** tło z rozmytego, półprzezroczystego szkła. Na górze
  animowany pierścień z najważniejszym odczytem: PM2.5 w kolorze jakości
  powietrza (oczyszczacz), wilgotność z falą wody w zbiorniku (nawilżacz),
  bateria z krążącą kometą podczas sprzątania (odkurzacz), postęp programu z
  bąbelkami (zmywarka). Obok są kluczowe dane, np. tryb, filtr czy moc ssania.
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
edytorze karty, w prawym górnym rogu (np. `v0.12.3`), albo w konsoli
przeglądarki (napis `FLOORPLAN-CARD 0.12.3`). Jeśli jest starsza:
HACS → Floorplan Card → ⋮ → **Redownload**. Potem zrób twarde odświeżenie
(Ctrl+Shift+R). W aplikacji mobilnej: Ustawienia → Companion app →
Debugowanie → **Wyczyść pamięć podręczną ramek**.

## Najprościej: plik z Sweet Home + edytor wizualny

1. Zainstaluj kartę (HACS albo ręcznie, punkt 2 niżej).
2. Wrzuć plik `.sh3d` z Sweet Home 3D do folderu **www** w konfiguracji Home
   Assistant. W dodatku **File editor** to folder `homeassistant/www/`: kliknij
   ikonę folderu, wejdź do `www` (jeśli go nie ma, utwórz go i uruchom Home
   Assistant ponownie) i użyj **Upload file**. Samba albo SSH też działają,
   ważne, żeby plik był w `config/www/`.
3. Na dashboardzie wybierz **Dodaj kartę → Floorplan Card**.
4. W polu **Plik Sweet Home 3D** wpisz ścieżkę tak, jak widzisz ją w File
   editorze, np. `homeassistant/www/mieszkanie.sh3d`. Wystarczy też sama nazwa
   `mieszkanie.sh3d` albo adres `/local/mieszkanie.sh3d`.
5. Nadaj nazwy pokojom i przypnij im czujniki temperatury. Kliknięcie pokoju
   na podglądzie przenosi do jego pola.
6. Dodaj encje i przeciągnij ich ikony w miejsca, gdzie stoją. Opcjonalnie
   ustaw nazwę i ikonę.
7. Zapisz kartę.

**Plik nie chce się wrzucić?** Home Assistant przyjmuje w jednym uploadzie
pliki do ok. 16 MB. Sweet Home zapisuje modele bez kompresji, więc plik z
kilkoma dokładnymi meblami łatwo ma 25–30 MB. Masz dwa wyjścia:
- w edytorze karty kliknij **🗜 Zmniejsz plik .sh3d** i wskaż plik. Karta
  skompresuje go w przeglądarce (z 28 MB zrobiło się 9 MB) i zapisze w
  pobranych plikach pod tą samą nazwą. Treść się nie zmienia, Sweet Home
  otwiera go jak wcześniej;
- albo wrzuć plik inaczej: dodatek **Samba share** (folder `config\www` w
  Eksploratorze) albo **Studio Code Server** (przeciągnij plik do `www`).

Z tego jednego pliku karta rysuje plan 2D i buduje widok 3D. Po zmianie
mieszkania w Sweet Home wystarczy podmienić plik w `www`. Encje, nazwy pokoi i
temperatury zostają. Plan 2D (kształty mebli) liczy się przy pierwszym
otwarciu i potem jest pamiętany w przeglądarce, aż plik się zmieni.

Karta skonfigurowana starszą wersją (plan wczytany przyciskiem do
konfiguracji, `plan_data`) dalej działa, ale tylko w 2D. Wpisanie ścieżki do
pliku w edytorze przenosi nazwy pokoi i usuwa zapisany plan z konfiguracji.

## 1. (Alternatywa, tylko 2D) Wygeneruj plan skryptem

```bash
python3 tools/sh3d_to_plan.py ~/model.sh3d -o www/floorplan/plan.json \
  --names tools/rooms.json --preview preview.svg
```

- `preview.svg` pokazuje numer każdego pokoju. W `tools/rooms.json` przypisz
  numer (albo id pokoju) do nazwy, np. `{"1": "Salon z aneksem"}`.
- Po każdej zmianie w Sweet Home uruchom komendę jeszcze raz.
- Wymaga tylko Pythona 3, bez dodatkowych pakietów.

## 2. Instalacja ręczna (bez HACS)

1. Skopiuj `dist/floorplan-card.js` i `dist/floorplan-twin.js` (widok 3D) do
   `/config/www/floorplan/`.
2. Wejdź w **Ustawienia → Pulpity → ⋮ → Zasoby → Dodaj zasób**:
   - URL: `/local/floorplan/floorplan-card.js?v=1`
   - Typ: **Moduł JavaScript**
3. Po każdej aktualizacji plików zwiększ `?v=` w adresie zasobu, żeby
   przeglądarka nie trzymała starej wersji.

## 3. Konfiguracja karty

```yaml
type: custom:floorplan-card
model: homeassistant/www/mieszkanie.sh3d   # albo /local/mieszkanie.sh3d
room_names:
  room-5022d2c1-0bc4-42df-8b38-fb1e71981745: Salon z aneksem
room_temperatures:
  room-5022d2c1-0bc4-42df-8b38-fb1e71981745: sensor.temperatura_salon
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
| `model` | plik Sweet Home 3D w folderze www: `homeassistant/www/x.sh3d`, `x.sh3d` albo `/local/x.sh3d`. Z niego jest plan 2D i widok 3D |
| `room_names` | `{ id_pokoju: nazwa }`: nazwy pokoi (ustawia je edytor; wygrywają z nazwami z Sweet Home) |
| `plan_data` | starszy sposób: plan zapisany w konfiguracji (tylko 2D) |
| `plan` | starszy sposób: URL do `plan.json` (tylko 2D) |
| `entities[].entity` | id encji (wymagane) |
| `entities[].x`, `y` | pozycja w cm, w układzie modelu Sweet Home (wymagane) |
| `entities[].name` | nazwa w popupie (domyślnie `friendly_name`) |
| `entities[].icon` | własna ikona, np. `mdi:speaker-wireless` |
| `entities[].type` | wymuszenie modułu: `speaker` albo `default` |
| `entities[].power_entity` | głośniki: `input_boolean` lub `switch` blokady albo zasilania (patrz „Przełącznik głośnika i blokada na noc”) |
| `entities[].rooms` | odkurzacz: `{ id_pokoju_planu: id_segmentu }`, nadpisuje łączenie po nazwie |
| `mode` | `2d`: tylko plan, `3d`: tylko model 3D (karta `custom:floorplan-3d-card` ma to domyślnie); bez tej opcji plan z przełącznikiem na 3D |
| `view` | przy przełączniku: widok na start, `2d` (domyślnie) albo `3d` |
| `room_temperatures` | `{ id_pokoju: sensor.… / climate.… }`: temperatura pod nazwą pokoju (ustawia ją edytor) |
| `room_humidities` | `{ id_pokoju: sensor.… / humidifier.… }`: wilgotność pod nazwą pokoju (ustawia ją edytor) |
| `entities[].room` | id pokoju, do którego należy ikona w 3D (domyślnie pokój, w którym stoi) |
| `daylight` | `false`: widok 3D zawsze w świetle dziennym (domyślnie według `sun.sun`) |
| `objects` | obiekty 3D dodane w karcie: `[{ name, model, x, y, angle, width, depth, height, elevation, entity }]` (ustawia je edytor; wymiary w cm, kąt w stopniach; `entity`: ikona tej encji stoi na obiekcie) |
| `twin_shadows` | `false` wyłącza cienie w 3D (szybciej na słabych tabletach) |
| `twin_script` | własny adres `floorplan-twin.js`, gdy nie leży obok pliku karty |
| `entities[].z` | wysokość ikony nad podłogą w 3D, w cm (domyślnie `110`) |
| `walls` | domyślna wysokość ścian w 3D: `high`, `medium` (domyślnie) albo `low` |
| `group` | `true` łączy ikony leżące blisko siebie w jedną „kroplę” z licznikiem; klik rozlewa ją na pojedyncze ikony (widok 2D) |
| `furniture` | plan 2D: `false` ukrywa meble, `boxes` rysuje same prostokąty (domyślnie kształty z modeli 3D) |
| `group_distance` | odległość w pikselach ekranu, poniżej której ikony się łączą (domyślnie `44`) |
| `entities[].related` | oczyszczacz/nawilżacz: dodatkowe encje do pokazania w popupie |
| `ma_config_entry_id` | id wpisu Music Assistant (domyślnie wykrywany automatycznie) |
| `mini_player` | `false` ukrywa mini player pod planem (domyślnie włączony) |
| `debug` | pokazuje współrzędne kliknięcia, przydatne do ustawiania ikon |

Okładki z serwera Music Assistant w sieci domowej karta pokazuje przez Home
Assistant (proxy odtwarzacza) albo wcale. Gdy otwierasz HA z zewnątrz, Chrome
i Edge nie pytają więc o „dostęp do urządzeń w sieci lokalnej”.

Popup głośnika używa usług `music_assistant.get_library` (playlisty posortowane
po `last_played_desc`) i `music_assistant.play_media`. Potrzebna jest więc
integracja **Music Assistant** w Home Assistant. Odtwarzacze muszą być encjami
tej integracji.

## Odkurzacz: pokoje do sprzątania

Popup odkurzacza pozwala wybrać pokoje i sprząta tylko je. Karta pobiera listę
pokoi z odkurzacza usługą `roborock.get_maps` (integracja Roborock) i łączy je
z pokojami planu po nazwie. Jeśli lista jest pusta:

1. W aplikacji Roborock otwórz mapę → **Edytuj mapę** → podziel mieszkanie na
   pokoje i **nadaj im nazwy**. Odkurzacz musi mieć zapisaną mapę.
2. W Home Assistant sprawdź: Narzędzia deweloperskie → Akcje →
   `roborock.get_maps`, cel: Twój odkurzacz → **Wykonaj akcję**. W odpowiedzi
   powinny być pokoje z numerami (`rooms: {16: Salon, …}`).
3. W edytorze karty, przy odkurzaczu, rozwiń **Pokoje do sprzątania**. Pokoje
   o takich samych nazwach połączą się same. Inne wybierzesz z listy albo
   wpiszesz numer pokoju (segmentu) z odpowiedzi z kroku 2.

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
