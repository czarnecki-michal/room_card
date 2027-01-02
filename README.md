# Floorplan Card dla Home Assistant

Interaktywny plan mieszkania z pliku Sweet Home 3D, w 2D albo jako model 3D.
Urządzenia z Home Assistanta są ikonami w miejscach, gdzie naprawdę stoją.
Klik w ikonę otwiera popup dopasowany do rodzaju urządzenia. Światła są
wyjątkiem: klik je włącza i wyłącza, a przytrzymanie otwiera popup. W 3D
urządzenia działają po wejściu do pokoju: w widoku całego mieszkania klik
w ikonę tylko otwiera jej pokój, więc nic nie włączysz przypadkiem.

## Co potrafi

- **Plan 2D i model 3D z jednego pliku `.sh3d`.** Plan pokazuje pokoje i
  meble z góry. Model 3D ma tekstury, meble, cienie i światło dzienne według
  słońca: po zmroku pokoje przygasają, a włączone lampy je oświetlają.
  Jak jasno ma być w nocy, ustawisz w edytorze suwakiem „Jasność w nocy”
  (`night_brightness`, domyślnie 35%).
- **Nawigacja w 3D.** Przy wczytaniu kamera nadlatuje nad mieszkanie po łuku i
  ustawia się tak, żeby mieszkanie było jak największe. Na telefonie karta 3D
  zajmuje całą wysokość ekranu, a na komputerze plan i model nie są wyższe
  niż ekran.
  Klik w pokój przybliża kamerę i pokazuje wszystkie jego
  urządzenia. W pozostałych miejscach widać tylko włączone urządzenia, jako
  małe ikony. Nad pokojami wiszą odczyty temperatury i wilgotności, a znak
  ostrzegawczy przy pokoju mówi, że któreś urządzenie nie odpowiada.
  Jeden palec (lewy przycisk myszy) przesuwa plan, dwa palce przybliżają
  i obracają (prawy przycisk obraca). „←” wraca do całego mieszkania,
  a pod „⋯” są ściany, obrót i zaznaczanie kilku świateł. Tło jest w kolorach
  motywu w dzień i ciemne w nocy.
- **Kliknięcie widać od razu.** Przycisk ugina się pod palcem, aplikacja
  Home Assistant na telefonie lekko wibruje, a karta od razu pokazuje nowy
  stan i trzyma go, aż urządzenie go potwierdzi (ikona w tym czasie pulsuje).
  Gdy urządzenie nie odpowie, wraca prawdziwy stan z komunikatem. Szybkie
  kliknięcia plus i minus sumują się i idą do urządzenia jednym poleceniem.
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
  - kamery: obraz na żywo (strumień MJPEG z Home Assistant, a gdy go nie ma,
    zdjęcie odświeżane co 2 s), przycisk do szczegółów i nagrań.

  Popup sam dokłada pozostałe encje tego samego urządzenia, np. czujniki czy
  przełączniki.
- **Własne obiekty 3D.** Możesz dodać model GLB, glTF, OBJ albo DAE, np.
  oczyszczacz, ustawić go w edytorze i połączyć z encją.
- **Pełny ekran, grupowanie bliskich ikon, edytor wizualny** z podglądem i
  przeciąganiem ikon. Encję dodajesz pod planem w edytorze: pojawia się na
  środku planu i od razu możesz ją przeciągnąć.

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
| `tilt` | kąt kamery 3D od pionu w stopniach (domyślnie 18: prawie z góry); ten sam na każdym urządzeniu |
| `rotation` | obrót widoku 3D w stopniach (0: góra planu u góry ekranu, jak w 2D) |
| `daylight` | `false`: 3D zawsze w świetle dziennym |
| `full_height` | `false`: na telefonie karta 3D nie zajmuje całej wysokości ekranu |
| `intro` | `false`: bez przelotu kamery przy pierwszym wczytaniu 3D |
| `twin_shadows` | `false`: bez cieni (słabsze tablety) |
| `furniture` | plan 2D: `false` ukrywa meble, `boxes` rysuje prostokąty |
| `group`, `group_distance` | łączenie bliskich ikon w 2D |
| `mini_player` | `false` ukrywa mini player |
| `debug` | pokazuje współrzędne kliknięcia |

## Media Hub – karta odtwarzacza

Ta sama paczka zawiera też osobną kartę `custom:media-hub-card`: odtwarzacz
dla całego domu. Nie trzeba dodawać nowego zasobu, karta jest w
`floorplan-card.js`.

- **Teraz gra:** okładka, rozmyte tło w kolorach okładki, tytuł, wykonawca,
  album, pasek postępu z przewijaniem (albo „NA ŻYWO” dla radia).
- **Sterowanie:** losowo, wstecz, pauza, stop, dalej, powtarzanie, głośność i
  wyciszenie. Przyciski, których odtwarzacz nie obsługuje, znikają.
- **Układ:** na szerokiej karcie (od 500 px, np. `column_span: 2` w widoku
  sekcji) okładka i tytuł są po lewej, a postęp, przyciski i głośność po
  prawej; zakładki i stacje mieszczą się w jednym wierszu pod spodem. Na
  wąskiej karcie wszystko stoi jedno pod drugim.
- **Głośniki:** przycisk z nazwą głośnika rozwija listę. Klik wybiera
  głośnik, „Dołącz” gra razem z nim (grupa), każdy ma własny suwak głośności.
- **Co zagrać:** zakładki Radio, Playlisty, Albumy, Wykonawcy i wyszukiwarka.
  Stacje radiowe podajesz w konfiguracji. Reszta pochodzi z Music Assistant;
  bez niego zostaje samo radio.

```yaml
type: custom:media-hub-card
name: Muzyka
entities:
  - entity: media_player.salon
    name: Salon
    icon: mdi:sofa
  - media_player.kuchnia
stations:
  - name: TOK FM
    url: https://radiostream.pl/tuba10-1.mp3   # media_player.play_media
    icon: mdi:microphone-variant
  - name: Radio Szczecin
    search: true                               # Music Assistant szuka stacji po nazwie
  - name: Moje radio
    script: script.moje_radio                  # skrypt dostaje zmienną entity_id
  - name: Radio Paradise
    uri: library://radio/1                     # pozycja z Music Assistant
    image: /local/radio/paradise.png
```

| Opcja | Opis |
|---|---|
| `entities` | głośniki (`media_player`): tekst albo `entity`, `name`, `icon` |
| `stations` | stacje: `name` oraz `url`, `uri`, `search`, `script` albo `service` z `data`; opcjonalnie `icon`, `image`, `color`, `match` (tekst, po którym karta pozna, że stacja gra) |
| `tabs` | kolejność zakładek: `radio`, `playlists`, `albums`, `artists`, `tracks` (ulubione utwory), `search` |
| `default` | głośnik wybrany na start, gdy nic nie gra |
| `name` | podpis w rogu karty |
| `limit`, `search_limit` | ile pozycji pobierać z biblioteki i wyszukiwarki |
| `ma_radio` | `false` ukrywa stacje radiowe z Music Assistant |
| `single_stream` | domyślnie w domu gra jedna muzyka: dotknięcie głośnika przenosi ją tam, „Dołącz” gra na kilku naraz, główny suwak zmienia głośność wszystkich połączonych, a start czegoś nowego zatrzymuje resztę. `false`: każdy głośnik to osobny odtwarzacz |
| `stop_also` | dodatkowe odtwarzacze do zatrzymania przy starcie (np. ten sam głośnik spoza Music Assistant) |
| `music_assistant` | `false`: karta nie szuka Music Assistant |
| `ma_url` | adres strony Music Assistant dla przycisku w rogu (domyślnie panel MA z menu bocznego HA) |

Demo bez Home Assistanta: `demo/player.html`.

## Karty „Home” i motyw „Mgła”

Do nowoczesnego dashboardu paczka zawiera też karty w jednym stylu:
półprzezroczyste kafelki i jeden akcent (kolor motywu) dla tego, co działa.

| Karta | Co pokazuje |
|---|---|
| `custom:home-weather-card` | pogoda teraz, najbliższe godziny i dni z paskami temperatur (`entity: weather.*`; `days: 0` = tylko dziś) |
| `custom:home-room-card` | cały pokój w jednej karcie: temperatura z wykresem 24 h, kafelki świateł, grzejniki z +/−, urządzenia, odkurzacz; `camera` (encja albo `entity` i `name`): podgląd kamery, który rusza dopiero po dotknięciu i wyłącza się, gdy zniknie z ekranu |
| `custom:home-rooms-card` | lista pokoi: co działa, temperatura, przycisk świateł, odkurzacz; klik otwiera stronę pokoju |
| `custom:home-climate-card` | małe kafelki termostatów: plus i minus, pasek do przeciągania z kreską, ile jest teraz, włącznik pod ikoną; jeden (`entity`) albo kilka (`entities`), są też w karcie pokoju |
| `custom:home-lights-card` | kafelki świateł: klik włącza, przeciągnięcie paska ściemnia, przytrzymanie otwiera szczegóły |
| `custom:home-device-card` | pełne sterowanie urządzeniem (zmywarka, odkurzacz, grzejnik, klima, oczyszczacz, nawilżacz) |
| `custom:home-header-card` | powitanie, zegar i chipy wszystkiego, co teraz działa |
| `custom:home-dock-card` | pływający pasek na dole ekranu: `items` z `name`, `icon`, `path` (ścieżka widoku); `more`: widoki w menu „Więcej”; `hide_header: true` ukrywa górny pasek zakładek HA (wraca w trybie edycji; edycja i menu HA są w „Więcej”); `room_pages: true`: na telefonie każda karta pokoju zajmuje cały ekran, a przewijanie zatrzymuje się na kolejnych pokojach; kafelki same się ścieśniają, żeby pokój zmieścił się na ekranie, zaczynając od termostatów (stuknięcie małego pokazuje plus i minus) ; pierwszy ekran (rower, skróty, pogoda, odtwarzacz) ścieśnia się tak samo, gdy coś na nim przybędzie (na komputerze układ się nie zmienia) |
| `custom:home-printer-card` | drukarka 3D Bambu Lab (A1 mini, A1, P1, X1) z integracji ha-bambulab: rysunek A1 mini od przodu, na którym rośnie wydruk w kolorze filamentu, procent i czas do końca, warstwy, dysza i stół, filament (jedna szpula na drukarce albo szpule AMS), pauza/wznów, stop (z potwierdzeniem), prędkość, światło i kamera (przykład niżej) |
| `custom:home-proxmox-card` | serwer Proxmox VE: procesor i pamięć z wykresem ostatniej doby, dysk, maszyny, kontenery i magazyny. Bez konfiguracji: znajduje wszystko z integracji Proxmox VE (wbudowanej lub z HACS). Opcje: `hide` (lista nazw), `storage: false`, `hours_to_show` |
| `custom:home-commute-card` | czy jechać rowerem do pracy: werdykt z prognozy godzinowej dla obu przejazdów, pogoda w tych godzinach oraz mapa z radarem i prognozą opadów (przykład niżej) |
| `custom:home-alerts-card` | pasek „co wymaga uwagi”: chip dla każdego alertu, którego warunek jest spełniony; gdy żaden nie jest, karta znika (przykład niżej) |
| `custom:home-shortcuts-card` | małe przyciski do pokoi na pierwszy ekran telefonu: same znajdują karty pokoi z widoku i przewijają do wybranej; kropka = świeci się światło. Na komputerze ukryte (`always: true` zostawia) |
| `custom:home-shopping-card` | lista zakupów jak mały sklep (`entity: todo.*`): działy po lewej, po prawej produkty z obrazkami (prawie 500), ostatnio kupowane, podpowiedzi w trakcie pisania („2 mleka, chleb”). Lista, podzielona na działy, z koszykiem, to osobna strona pod przyciskiem „Lista” (adres widoku z `#lista` otwiera ją od razu); na szerokim ekranie widać oba naraz. Ilość jest częścią nazwy („Mleko ×2”), więc lista działa też w aplikacji i w Assist. Historia zapisuje się na koncie użytkownika HA |
| `custom:home-tabs-card` | przełącznik na górze i wybrana karta pod nim, np. jeden pilot dla kilku TV: `tabs` z `name`, `icon`, `card` |

Rowerem do pracy (`home-commute-card`):

```yaml
type: custom:home-commute-card
entity: weather.forecast_dom     # musi mieć prognozę godzinową
leave: "8:00"                    # wyjazd z domu
return: "15:30"                  # wyjazd z pracy
minutes: 30                      # ile trwa przejazd
max_rain: 1                      # mm na godzinę, które jeszcze znosisz
max_snow: 0.5                    # to samo dla śniegu
days: [1, 2, 3, 4, 5]            # 1 = poniedziałek … 0 = niedziela
compact: true                    # sam pasek; klik rozwija szczegóły i radar
```

Po porannym przejeździe karta mówi tylko o powrocie, a po powrocie o następnym dniu pracy.
Mapa pokazuje radar z ostatniej godziny (RainViewer), a dalej prognozę opadów godzina po godzinie (Open-Meteo):
suwak, odtwarzanie dnia i skróty do godzin przejazdów. Obie usługi są bez klucza, do użytku prywatnego;
widzą przybliżoną okolicę domu z ustawień HA. Mapa pod spodem (Europa Środkowa, granice z Natural Earth) jest wbudowana w kartę.
Prognoza na mapie to inny model niż w encji pogody, więc liczby mogą się trochę różnić. `radar: false` wyłącza mapę, `latitude` i `longitude` ustawiają inny środek.

Pokój w `home-room-card` (te same pola przyjmuje lista `rooms` w `home-rooms-card`):

```yaml
- name: Salon
  icon: mdi:sofa
  color: teal                    # kolor pokoju: delikatny odcień karty i ikony
  temperature: sensor.salon_temperatura
  humidity: sensor.salon_wilgotnosc   # widać tylko poza normą („31% · sucho”)
  humidity_range: [35, 60]       # norma wilgotności; humidity_always: true pokazuje zawsze
  lights: [light.salon, light.kanapa]
  media: [media_player.salon]
  climate: [climate.grzejnik_salon]   # wiersz z +/−; klik w ikonę włącza/wyłącza
  devices: [fan.oczyszczacz]          # chipy: klik włącza, przytrzymanie = szczegóły
  vacuum: vacuum.roborock        # 1. klik pyta, 2. sprząta tylko ten pokój
  vacuum_segment: 16             # opcjonalnie, gdy nazwy pokoi w Roborock są inne; nieznany pokój = błąd,
                                 # nigdy sprzątanie całości (całe mieszkanie: vacuum_room: false)
  navigation_path: salon
```

Drukarka w `home-printer-card`: wystarczy jej czujnik stanu druku, resztę
encji karta znajduje sama po tym samym przedrostku (także szpulę i kamerę),
również gdy Home Assistant nadał im polskie nazwy. Bez AMS karta pokazuje jedną
szpulę i zużycie na bieżący wydruk; `ams: false` ukrywa szpule AMS.
Encję o innej nazwie wskażesz w `entities`:

```yaml
type: custom:home-printer-card
entity: sensor.a1mini_0309ca_print_status
name: A1 mini
# entities:
#   camera: camera.a1mini_kamera
#   light: light.a1mini_swiatlo
```

Alert o niedostępnym urządzeniu: `state: unavailable` (bez tego brak odczytu nie jest
alertem). Alerty w `home-alerts-card`: każdy ma `entity` i warunek (`state`, `state_not`,
`above`, `below`, opcjonalnie `attribute`). `text` może zawierać `{name}`, `{state}`
i `{attr.nazwa}`. Klik przenosi do `path` (widok), a bez niego otwiera
szczegóły encji. `level: warn` lub `bad` barwi ikonę na pomarańczowo lub czerwono.
Rośliny (`plant.*`) i baterie (ikona `mdi:battery…`) mają malutkie chipy z samą nazwą;
`small: true` albo `false` zmienia to dla dowolnego alertu.

```yaml
type: custom:home-alerts-card
alerts:
  - entity: sensor.zmywarka_operation_state
    state: finished
    icon: mdi:dishwasher
    text: Zmywarka skończyła
  - entity: plant.monstera
    state: problem
    icon: mdi:flower-outline
    text: "{name} potrzebuje uwagi"
    level: warn
    path: roslinki
  - entity: todo.lista_zakupow
    above: 0
    icon: mdi:cart-outline
    text: "Zakupy: {state}"
```

**Motyw:** skopiuj [`themes/mgla.yaml`](themes/mgla.yaml) do
`/config/themes/`, a obrazy tła [`tlo-mgla-jasne.jpg`](themes/tlo-mgla-jasne.jpg) i
[`tlo-mgla-ciemne.jpg`](themes/tlo-mgla-ciemne.jpg) do `/config/www/`. Dodaj do `configuration.yaml`:

```yaml
frontend:
  themes: !include_dir_merge_named themes
```

i zrestartuj HA. W widoku dashboardu ustaw `theme: Mgła`. Motyw ma
wersję jasną i ciemną: HA wybiera ją sam według ustawienia systemu (w profilu
ustaw tryb „Automatyczny”).

**Motyw „Pigment”:** ciemny i matowy. Każdy pokój ma swój kolor (z `color` karty
pokoju), a to, co działa, robi się jasne. Skopiuj
[`themes/pigment.yaml`](themes/pigment.yaml) do `/config/themes/`, przeładuj motywy
(Narzędzia deweloperskie → Akcje → `frontend.reload_themes`) i ustaw w widoku
`theme: Pigment`. Obrazów tła nie potrzebuje, a krój pisma (Bricolage Grotesque,
licencja OFL) jest we wtyczce: przy instalacji ręcznej skopiuj też
`dist/pigment-latin.woff2` i `dist/pigment-latin-ext.woff2`. Własny motyw włączy ten
sam wygląd kart zmienną `home-look: pigment`.

Demo motywu: `demo/home.html?theme=pigment`. Demo: `demo/home.html` (strona główna), `demo/home.html?all=1` (wszystkie karty).

## Wskazówki

**Głośnik, który ma milczeć w nocy.** Ustaw przy głośniku `power_entity`, czyli
`input_boolean` albo gniazdko `switch`. Gdy jest wyłączone, karta nie zagra.
Blueprint [`speaker_guard.yaml`](blueprints/automation/speaker_guard.yaml)
zatrzymuje też odtwarzanie uruchomione spoza karty.

**Pokoje odkurzacza Roborock.** Pokoje muszą być nazwane w aplikacji Roborock.
Karta łączy je z pokojami planu po nazwie. Inne połączysz w edytorze: przy
odkurzaczu rozwiń „Pokoje do sprzątania”. Listę numerów pokoi pokazuje akcja
`roborock.get_maps`.

**Edycja karty.** Podgląd w oknie edycji pokazuje sam plan 2D, a model 3D
zostaje na pulpicie: dwie sceny 3D naraz to za dużo dla telefonu. Dotknięcie
ikony na planie w edytorze przewija do jej ustawień, a przeciąganie ją
przesuwa.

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
