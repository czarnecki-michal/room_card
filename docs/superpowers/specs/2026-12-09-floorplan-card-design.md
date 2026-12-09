# Floorplan Card dla Home Assistant — projekt

Data: 2026-12-09

## Po co

Chcę mieć w Home Assistant ładny, interaktywny plan mojego mieszkania, na którym
encje są narysowane w miejscach, gdzie naprawdę stoją, i dają się kliknąć.
Najważniejsze na start są głośniki: klik w głośnik → popup z ostatnio
odtwarzanymi playlistami z Music Assistant, które można od razu włączyć na tym
głośniku. Docelowo na planie pojawią się też światła, odkurzacz, oczyszczacz,
nawilżacz i wiatrak, a plan dostanie lekki widok 3D.

## Stan wyjściowy

- Repozytorium jest puste.
- Mieszkanie jest zamodelowane w Sweet Home 3D (`model.sh3d`, zip z `Home.xml`):
  8 pokoi (wielokąty, jednostka: cm), 29 ścian (z grubością i wysokością
  250 cm), 10 drzwi/okien, 45 mebli (w tym robot odkurzający).
  Pokoje w pliku **nie mają nazw** — trzeba je nadać (patrz konwerter).
  Pokoje na rzucie: Sypialnia, Pokoik, Łazienka, Korytarz, Salon z aneksem,
  Przedpokój, Łazienka mała, Balkon.
- Muzyka: Music Assistant (integracja w HA). Głośniki DIY po Wi‑Fi:
  Satellite1 oraz RPi Zero 2W (Sendspin). Oba są encjami `media_player` z MA.

## Cele (v1)

1. **Konwerter** `tools/sh3d_to_plan.py`: czyta `.sh3d`, zapisuje `plan.json`
   z pokojami (id, wielokąt, środek), ścianami (odcinki, grubość, wysokość),
   drzwiami/oknami (pozycja, szerokość, kąt) i meblami (prostokąt: x, y,
   szerokość, głębokość, kąt, nazwa). Opcjonalny plik nazw pokoi
   (`rooms.yaml`/argument) przypisuje nazwy do id. Konwerter generuje też
   `preview.svg` z numerami/id pokoi, żeby łatwo było je nazwać.
   Zachowuje wysokości (pod przyszłe 3D).
2. **Karta** `floorplan-card` (custom Lovelace card, jeden plik JS, bez kroku
   budowania, bez zewnętrznych zależności): rysuje plan jako SVG w ciemnym
   stylu jak eksport ze Sweet Home (ciemne pokoje, jasne ściany, delikatne
   obrysy mebli, nazwy pokoi), skaluje się do szerokości karty.
3. **Encje na planie** jako okrągłe „plakietki” z ikoną (`ha-icon`), pozycja
   w cm we współrzędnych modelu. Stan widoczny wizualnie (aktywne = podświetlone
   kolorem; grający głośnik delikatnie pulsuje).
4. **Moduł głośnika** (`media_player` z Music Assistant) — popup:
   - pasek „teraz gra”: okładka, tytuł/artysta, play/pauza, następny, głośność;
   - lista ostatnio odtwarzanych playlist (okładka + nazwa), pobierana przez
     `music_assistant.get_library` (`media_type: playlist`,
     `order_by: last_played_desc`, `limit` ~12) z `return_response`;
   - klik w playlistę → `music_assistant.play_media`
     (`entity_id` głośnika, `media_id` = uri playlisty, `media_type: playlist`,
     `enqueue: replace`);
   - `config_entry_id` MA wykrywany automatycznie (WS `config_entries/get`,
     domena `music_assistant`), z możliwością podania w konfiguracji.
5. **Moduł domyślny** dla pozostałych encji: klik = `homeassistant.toggle`
   dla domen on/off (light, switch, fan, humidifier, …); przytrzymanie /
   encje bez toggle = standardowe okno „więcej informacji” HA.
6. **Architektura modułowa**: rejestr „typów encji” (domena lub jawne `type`
   w konfiguracji → moduł, który rysuje plakietkę i popup). Nowe typy
   (światło z podświetlaniem pokoju, odkurzacz, oczyszczacz…) dochodzą jako
   kolejne moduły bez zmian w rdzeniu.
7. **Tryb edycji pozycji**: opcja `debug: true` — klik w plan pokazuje
   współrzędne (cm) do wklejenia w konfigurację.

## Konfiguracja (szkic)

```yaml
type: custom:floorplan-card
plan: /local/floorplan/plan.json
entities:
  - entity: media_player.satellite1
    x: 1450
    y: 600
  - entity: media_player.salon_sendspin
    x: 1400
    y: 1300
    name: Salon
  - entity: light.salon
    x: 1500
    y: 1200
```

## Poza zakresem v1 (non-goals)

- Bogate popupy dla świateł, odkurzacza, oczyszczacza, nawilżacza, wiatraka
  (w v1 tylko toggle / more-info).
- Podświetlanie pokoju przez światło, odkurzacz „w trasie” na mapie.
- Lekkie 3D (widok izometryczny z wyciągniętymi ścianami) — **cel docelowy**;
  v1 tylko zachowuje dane (wysokości ścian) i nie zamyka drogi
  (rysowanie oparte o geometrię modelu, nie o obrazek).
- Graficzny edytor karty w UI HA, publikacja w HACS.

## Anty-cele

- Ciężka, wolna karta na telefonie (rendery, duże obrazki, biblioteki 3D w v1).
- Plan, który rozjeżdża się z modelem przy zmianach — źródłem prawdy jest
  `.sh3d`, plan zawsze generowany konwerterem.
- Popup głośnika, który wymaga automatyzacji/helperów po stronie HA.

## Podejścia rozważone

- **A. Plan rysowany przez kartę z geometrii modelu (wybrane).** Pokoje jako
  osobne kształty (podświetlanie, klik w pokój), ostre w każdej skali,
  naturalna ścieżka do 3D. Koszt: napisanie konwertera.
- B. PNG z Sweet Home jako tło + ikony w %. Najszybsze, ale bez
  podświetlania pokoi i z ręczną synchronizacją po zmianach.
- C. Warstwy renderów 3D. Efektowne, ale ciężkie, każda zmiana = nowy render,
  nic nie daje głośnikom.

Wybrane przez użytkownika: A, z lekkim 3D jako celem docelowym.

## Decyzje podjęte przeze mnie (do sprawdzenia)

- Vanilla Web Component (bez Lit/bundlera) — jeden plik do wrzucenia do
  `/config/www`, zero kroku budowania.
- Format planu: JSON w jednostkach modelu (cm), układ współrzędnych jak w
  Sweet Home (y w dół), `viewBox` liczony z obrysu wszystkiego.
- Pozycje encji podawane ręcznie w cm (+ tryb `debug` do ich odczytu),
  zamiast automatycznego mapowania mebli na encje.
- Popup jako własny dialog karty (overlay w karcie / pełny ekran na telefonie),
  nie `browser_mod`.
- Lista playlist cache’owana na czas otwarcia popupu; odświeżana przy każdym
  otwarciu.

## Co zostaje budującemu

- Dokładny wygląd (kolory, cienie, animacja pulsu) w ramach ciemnego stylu.
- Rysowanie drzwi (łuk otwarcia) i okien (jasnoniebieska linia jak na rzucie).
- Testy: konwerter testowany na dołączonym `model.sh3d`; karta sprawdzona w
  przeglądarce na stronie demo z atrapą obiektu `hass` (bez prawdziwego HA).
- Do zweryfikowania w dokumentacji MA: dokładne nazwy wartości `order_by`
  i kształt odpowiedzi `get_library`.
