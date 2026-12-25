# Analiza partii szachowych

Darmowy program do analizy partii i treningu z własnych błędów. Silnik Stockfish działa na Twoim komputerze, bez konta i bez serwera.

![Analiza partii: szachownica, lepszy ruch i komentarz trenera](docs/analiza.png)

## Pobieranie (Windows 10/11, 64-bit)

1. Na stronie projektu otwórz **Releases** (po prawej) i pobierz `Analiza-partii-instalator.exe`.
2. Uruchom plik. Program się zainstaluje, doda skrót na pulpicie i otworzy.
3. Jeśli Windows ostrzeże przed nieznanym wydawcą, kliknij **Więcej informacji → Uruchom mimo to**. Instalator nie ma płatnego podpisu cyfrowego.

Partie i postępy zostają na Twoim komputerze. Program łączy się z Lichess i Chess.com, gdy pobierasz partie,
oraz z API Anthropic, jeśli podasz własny klucz do opisów ruchów.

Program nie jest powiązany z Chess.com ani Lichess.

## Na telefonie

Otwórz https://augustyniakwiktor309-byte.github.io/analiza-partii/ w przeglądarce telefonu.
Żeby mieć ikonę na ekranie, wybierz w menu przeglądarki **Dodaj do ekranu głównego** (iPhone: Safari → Udostępnij).
Postępy zapisują się osobno na każdym urządzeniu.

## Uruchomienie z kodu

Potrzebny jest [Node.js](https://nodejs.org) (sprawdzone na wersji 24).

```powershell
npm install
npm run dev        # http://localhost:5173
npm test           # testy jednostkowe (Vitest)
npm run build      # sprawdzenie typów + build produkcyjny do dist/
```

## Program na Windows

```powershell
npm run desktop:installer   # release/Analiza-partii-instalator.exe
npm run desktop             # samo okno programu, bez instalowania
```

Program (Electron, `desktop/main.cjs`) pokazuje zbudowaną aplikację z `dist/` pod stałym adresem `app://chess`, bez serwera i przeglądarki.
Ma własne dane: postępy zapisane w przeglądarce nie przechodzą do niego automatycznie.
Instalator nie jest podpisany cyfrowo, więc Windows może ostrzec przy pierwszym uruchomieniu.
Jeśli budowanie instalatora kończy się błędem `!include: could not open file`, ścieżka do projektu jest za długa: przenieś go do krótszej, np. `C:\szachy`.

## Status

- [x] (a) szachownica, import PGN/FEN/plik, nawigacja, otwarcia (ECO), tryb swobodny (własne warianty)
- [x] (b) Stockfish 19 WASM w Web Workerze, pasek oceny, 3 warianty, strzałka, analiza całej partii, cache (IndexedDB)
- [x] (c) klasyfikacja ruchów (progi w `src/analysis/config.ts`) + celność (formuła Lichess)
- [x] (d) wykres oceny (klik/przeciągnięcie = skok do ruchu), podsumowanie, kluczowe momenty (`src/analysis/keyMoments.ts`)
- [x] (e) import ostatnich partii po nicku z Lichess / Chess.com (publiczne API, bez tokenów)
- [x] (f) „Wyjaśnij ruch”: opis ruchu słowami przez Claude (opcjonalnie, własny klucz API)
- [x] (g) trener głosowy: komentuje ruch, podaje lepszy i mówi dlaczego (`src/coach/`)
- [x] (h) trening z własnych błędów, powtórki i postępy (`src/training/`, `src/components/training/`)

## Trening i postępy

1. Wczytaj partię i zaznacz, którą stroną grasz. Albo wyszukaj swój nick i dodaj ostatnie 10 partii naraz (analiza w tle).
2. Każdy błąd i poważny błąd staje się zadaniem w zakładce **Trening**: znajdź lepszy ruch. Inny dobry ruch też jest zaliczany.
3. Rozwiązane za pierwszym razem wracają po 3, 7, 16, 35 i 90 dniach, nierozwiązane następnego dnia (`src/training/schedule.ts`).
4. **Postępy** pokazują celność, rodzaje błędów, etapy partii i otwarcia.

Dane są w `localStorage` tej przeglądarki; wyczyszczenie danych strony je usuwa.

## Trener głosowy

Czyta komentarze polskim głosem systemowym (Web Speech API), bez internetu i klucza. Zdania powstają z danych Stockfisha,
nie z modelu językowego. „Głos starego mędrca” to męski głos systemowy z obniżonym tonem i wolniejszym tempem
(`SAGE` w `src/coach/voice.ts`). Głos, tempo i tryb „tylko przy błędach” są w ustawieniach. Gdy brakuje polskiego głosu,
w Windows dodasz go w: Ustawienia → Czas i język → Mowa.

## Opisy ruchów (Claude)

Opcjonalne. W ustawieniach (ikona suwaków) wklej własny klucz API Anthropic (z Claude Console → API Keys)
i wybierz model (domyślnie Claude Opus 5.5). Przy ruchu pojawi się przycisk **Wyjaśnij ruch**.

- Bez backendu: przeglądarka wysyła zapytanie prosto do API Anthropic, a koszt idzie na Twoje konto.
- Model dostaje pozycję (diagram + FEN), ruch, klasyfikację, win% przed i po, najlepszy ruch i linie Stockfisha.
  Ma się opierać tylko na danych silnika (`src/llm/prompt.ts`).
- Opisy są zapisywane (IndexedDB, osobna baza `chess-review-llm`), więc ten sam ruch nie jest opłacany drugi raz.
- Klucz bez „Zapamiętaj” jest tylko w pamięci karty. Zapamiętany leży w `localStorage`, więc zapamiętuj go tylko na własnym komputerze
  i nie wdrażaj takiej wersji publicznie z cudzym kluczem.

## Wygląd

Kolory i czcionka są w `src/index.css` (`@theme`), kolory szachownicy w `src/components/board/Board.tsx`.
Figury są narysowane dla tej aplikacji (`src/components/board/pieces.tsx`).

## Licencje

Program jest na licencji [GNU GPL v3 lub nowszej](LICENSE), bez żadnej gwarancji. Zawiera:

- silnik [Stockfish](https://stockfishchess.org) w wersji WASM z pakietu [stockfish.js](https://github.com/nmrugg/stockfish.js) (GPLv3),
- bazę otwarć [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0),
- czcionkę Nunito (SIL OFL 1.1).

Licencje wszystkich pakietów zbiera `scripts/licenses.mjs` do pliku `licencje.txt`, który jest dołączony do programu.

## Skróty klawiszowe

| Klawisz | Akcja |
|---|---|
| ← / → | ruch wstecz / dalej |
| ↑ / Home | początek partii |
| ↓ / End | koniec partii |
| F | obróć szachownicę |
| Esc | wyjdź z własnego wariantu |

## Struktura

```
src/
  engine/       Stockfish: EngineService (kolejka UCI, priorytety), parser UCI, cache
  analysis/     config.ts (progi), win%, klasyfikacja, poświęcenia, celność, przegląd partii
  chess/        parsowanie PGN/FEN (chess.js), baza otwarć, typy
  import/       klienci API: Lichess (NDJSON), Chess.com (archiwa miesięczne)
  coach/        komentarze trenera, SAN -> słowa, synteza mowy
  training/     zadania z błędów, powtórki, statystyki postępów
  llm/          opisy ruchów: prompt z danych silnika, klient Anthropic SDK (ładowany leniwie), cache opisów
  state/        stan aplikacji (Zustand): partia, kursor, wariant
  hooks/        nawigacja klawiaturą
  components/   UI: board/, moves/, import/
scripts/
  copy-engine.mjs      kopiuje Stockfish (lite, 1 wątek) z node_modules do public/stockfish/ (uruchamiany automatycznie)
  build-openings.mjs   generuje src/chess/openings.json z lichess-org/chess-openings (CC0)
```
