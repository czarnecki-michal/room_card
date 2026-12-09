# Floorplan Card — wizualny edytor (kreator) — projekt

Data: 2026-12-09 · rozszerza `2026-12-09-floorplan-card-design.md`

## Po co
Konfiguracja bez YAML i bez odczytywania współrzędnych: wrzucam plik z
Sweet Home, wybieram encje, ustawiam je przeciągając.

## Zatwierdzone podejście
A — edytor karty w dashboardzie HA (`getConfigElement`), nie osobna strona.
(B: osobna strona z tokenem i YAML do wklejenia — odrzucone: więcej kroków, token.)

## Zakres
- Wczytanie `.sh3d` w przeglądarce (ZIP przez `DecompressionStream('deflate-raw')`,
  bez bibliotek), konwersja do planu identycznego jak `tools/sh3d_to_plan.py`
  (port JS, test zgodności na prawdziwym modelu).
- Plan zapisywany w konfiguracji karty jako `plan_data` (obiekt). `plan: URL`
  dalej działa; gdy oba — wygrywa `plan_data`.
- Nazwy pokoi edytowane w edytorze (pole na pokój, klik w pokój na podglądzie
  podświetla i ustawia fokus na jego polu).
- Encje: dodawanie selektorem encji HA (`ha-form` + `selector: entity`, z
  zapasowym `<input list>` z `hass.states`, gdy `ha-form` niedostępny),
  nowa ikona na środku planu; przeciąganie ikon (pointer events, mysz i dotyk),
  zapis `x`,`y` w cm (zaokrąglone); usuwanie; pola `name` i `icon`.
- Każda zmiana → zdarzenie `config-changed` z nową konfiguracją.
- `getStubConfig` → `{ entities: [] }`; karta bez planu pokazuje zachętę
  „Wczytaj plan w edytorze karty”.

## Poza zakresem
Wielopiętrowość, edycja geometrii, wybór `type` modułu w UI, kreator krok po kroku.

## Anty-cele
Edytor, który gubi zmiany (każda zmiana musi trafić do `config-changed`);
zależności zewnętrzne; konieczność kopiowania `plan.json` na serwer.

## Decyzje moje
- Edytor w osobnym pliku `floorplan-card-editor.js`, ładowany dynamicznie z `getConfigElement`.
- Wspólny parser w `www/floorplan/sh3d.js`; skrypt Pythona zostaje.
- Przeciąganie aktualizuje pozycję na żywo, `config-changed` wysyłany na puszczenie.
