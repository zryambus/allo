# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Проект

«Алло!» — PWA-игра в виде телефона для ребёнка 3,5 лет: набор номера цифрами и обучение слиянию звуков в слоги. Всё, что видит ребёнок, — на русском, без текста-инструкций (только озвучка).

Перед работой над любым этапом прочитать:

- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) — игровой процесс, педагогика чтения, технические решения и почему.
- [docs/ROADMAP.md](docs/ROADMAP.md) — этапы 0–9, зависимости между ними, критерии готовности. Реализованы этапы 0–7. Жесты этапов 5 и 7 и синхронизацию озвучки этапа 6 ещё нужно проверить на телефонах. Игра опубликована на https://zryambus.github.io/allo/ (деплой при каждом пуше в `main`).

## Команды

```bash
npm run dev            # dev-сервер (с --host, чтобы открыть с телефона в той же сети)
npm run build          # tsc -b + vite build (генерирует service worker и манифест)
npm run lint           # oxlint + prettier --check
npm run format         # prettier --write
npm run typecheck      # tsc -b
npm test               # vitest (jsdom), unit-тесты src/**/*.test.ts(x)
npx vitest run src/app/App.test.tsx   # один файл; -t "имя теста" — один тест
npm run test:e2e       # Playwright против production-сборки, профили iphone (WebKit) и android (Chromium)
npx playwright test -g "касанием" --project android   # один e2e-тест в одном профиле
npx playwright test ui-kit --update-snapshots          # обновить эталонные скриншоты UI-кита после намеренных изменений вида
npm run icons          # перерисовать PNG-иконки PWA из public/favicon.svg
npm run audio:samples  # образцы голосов SpeechKit → audio-samples/ (нужен .env)
npm run audio:build    # озвучка контента → public/audio/*.mp3 (нужны .env и ffmpeg; -- --dry, --force, --only=<префикс id>)
npm run audio:script   # список ручных записей audio-overrides/README.md + audio-samples/listen.html для прослушивания
npm run content:check  # пак валиден и у каждого клипа есть mp3 (запускается в начале build)
```

Перед первым `test:e2e` нужно `npx playwright install chromium webkit`.

## Архитектура и неочевидное

- **Стек:** Vite 8 + React 19 + TypeScript 7 (strict, `noUncheckedIndexedAccess`), `vite-plugin-pwa` (Workbox, `generateSW`). Rust/WASM сознательно не используется (см. дизайн).
- **Папки по этапам** (чтобы параллельные агенты не пересекались): `src/audio` — аудиодвижок, `src/content` — модель контента, `src/ui` — UI-кит телефона, `src/app` — экраны и режимы, `src/platform` — особенности мобильных браузеров.
- **Звук (`src/audio`, импорт из `src/audio/index.ts`).** Один `AudioEngine` на приложение (`getAudioEngine()` / хук `useAudio()`), один `AudioContext`. Всё проигрывается по id клипа: файлы `public/audio/<id>.mp3` либо синтезированные (`dtmf:0…9`, `fx:wrong`, `fx:chime`, `loop:ringback`, `loop:ringtone` — `synth.ts`). Каналы: `voice` — одна фраза за раз, новая прерывает старую; `fx` — короткие звуки, накладываются; `loop` — гудки/рингтон до `stop('loop')`. `play`/`playSequence`/`loop` возвращают промис `'ended' | 'interrupted' | 'missing'` — на это опираются автоматы режимов. Последовательности планируются по часам `AudioContext` (без зазоров), `onStep` даёт момент начала каждого клипа (караоке-подсветка). Отсутствующий клип не ломает игру (`missing`, в последовательности пропускается); без Web Audio движок молча работает в состоянии `unavailable`.
- **Разблокировка звука.** `installAudioUnlock()` (в точках входа) возобновляет `AudioContext` при любом касании — iOS приостанавливает его при сворачивании и звонках — и включает `navigator.audioSession.type = 'playback'`, иначе на iPhone Web Audio молчит при беззвучном режиме. В unit-тестах Web Audio подменён `src/test/fakeAudio.ts` (время и окончание источников двигает тест).
- **WebKit от Playwright под Windows не имеет Web Audio** — аудио-e2e там пропускаются (`test.skip`), в CI на Linux и в Safari на iPhone звук есть.
- **Детские жесты.** Зум, контекстное меню, выделение и pull-to-refresh отключены одновременно в `index.html` (viewport), `src/styles/global.css` и `src/platform/touchGuards.ts` (iOS игнорирует `user-scalable=no`). Реагировать на `pointerdown`, а не `click`; цели касания не меньше `--touch-min` (72px).
- **UI-кит (`src/ui`, импорт из `src/ui/index.ts`)** — только презентационные компоненты: состояние, логика режимов и звук живут в `src/app` / `src/audio`. Все кнопки нажимаются через `usePress` (срабатывает на `pointerdown`, держит своё состояние `pressed` вместо `:active`, клик с клавиатуры тоже работает). Состояния выражаются атрибутами `data-*` (`data-state`, `data-pressed`), стили — CSS-модули рядом с компонентом, общие токены — `src/ui/tokens.css`. Шрифт — Nunito (кириллица), подключается в точке входа.
- **Жест «провода»** (`src/ui/blend/useWireDrag.ts`): pointer events с `setPointerCapture`, у тянущейся буквы и провода `touch-action: none`; касание без сдвига (< 8px) — звук буквы, протягивание ≥ 85% — слияние. Длина провода зависит от числа букв (`data-letters` у `BlendWord`).
- **Невысокие экраны.** Главный экран (6 контактов + номер + клавиатура) должен помещаться на iPhone SE (375×667): размер клавиш учитывает `vh` (`--key-size`), в `@media (max-height: 720px)` уменьшаются аватары и отступы; e2e `call.spec.ts` это проверяет.
- **Галерея UI-кита** — вторая точка входа `ui.html` → `src/gallery` (в офлайн-кэш PWA не попадает). Новый компонент или состояние — добавить в галерею: по ней идут скриншот-тесты `e2e/ui-kit.spec.ts` и проверка «все кнопки ≥ 72px».
- **Скриншот-эталоны** (`e2e/ui-kit.spec.ts-snapshots/*-win32.png`) сняты на Windows и сравниваются только локально: в CI `ignoreSnapshots` включён, потому что на Linux шрифты рисуются иначе.
- **SVG в WebKit:** CSS `filter` на элементах внутри SVG в Safari не работает — использовать SVG-фильтры (`<filter>`), как силуэт в `Character`.
- **Бесконечные CSS-анимации** обязательно отключать в `@media (prefers-reduced-motion: reduce)`: Playwright запускается с `reducedMotion: 'reduce'`, иначе не может дождаться «стабильного» элемента и тест виснет.
- **Офлайн.** Workbox precache включает `mp3`/`png`/`svg`; новые ассеты класть в `public/`, тогда они автоматически попадают в кэш.
- **Деплой.** `.github/workflows/ci.yml`: lint → typecheck → unit → e2e, затем деплой `dist/` на GitHub Pages с ветки `main`/`master`. Сайт живёт в подпапке `/<repo>/`, поэтому сборка берёт `BASE_PATH` из окружения. Пути к ассетам в коде строить от `import.meta.env.BASE_URL`, не от `/`.
- **Режимы (`src/app`).** Логика режима — чистый автомат `reduce(state, event, env) → { state, effects }` (`src/app/call/machine.ts`), тестируется без React. Хук `useCallFlow` исполняет эффекты синхронно в обработчике касания (иначе iOS не даст звук) и держит таймеры (подсказка после паузы, гудки, ожидание действия; длительности — `Timing`, в тестах короче). Реплики разговора двигают сценарий по окончании клипа (`lineEnded` с `seq`, устаревшие игнорируются); отсутствующий клип «длится» `silentLine`, поэтому без звука сценарий тоже доходит до конца. Режим «Буквы» устроен так же: `src/app/reading/machine.ts` + `useReadingFlow` (реплики — `playSequence`, пустая реплика = пауза на анимацию). `PhoneScreen` держит оба режима и звонок: в режиме «Буквы» экран режима остаётся смонтированным (скрыт) во время звонка, чтобы не потерять задание. Прогресс обеих лестниц и выбранный режим — `localStorage` `allo.progress.v1` (`src/app/progress.ts`).
- **Контент (`src/content`).** Всё, что говорится и показывается, — в JSON-паке `packs/ru.json`, проверяемом zod-схемой и `parsePack` (связи: слова из известных слогов, контакты → персонажи, разные первые цифры номеров). id клипов выводятся из контента (`clipId.*`: `digit-5`, `sound-m`, `blend-ma`, `syl-ma`, `word-mama`, `phrase-<ключ>`, `line-<контакт>-<вид>-<n>`), `buildManifest` даёт список клипов с голосом и способом получения. `schema.ts`/`clips.ts` не зависят от браузера и импортируются Node-скриптами напрямую (Node 24 исполняет TS), поэтому импорты в них — с расширением `.ts`. Изменил пак → `npm run audio:build` → закоммитить mp3 и `audio.lock.json`; тест `content.node.test.ts` и `content:check` падают, если озвучка отстала.
- **Входящие звонки (`src/app/incoming`).** Планировщик запускается на свободном экране «Номер» или на границе упражнений режима «Буквы». Входящий использует знакомые имена контактов из пакета. `Word.incomingMs` задаёт длительности подсветки для случая без аудио, при воспроизведении подсветка следует за началом клипов. Ответ передаёт управление существующему сценарию разговора, отдельная лестница входящих хранится в `allo.progress.v1`.
- **Взрослая зона (`src/app/parent`).** Два пальца удерживают противоположные углы три секунды. Настройки хранятся в `localStorage` под ключом `allo.settings.v1`, начало сессии — в `sessionStorage` под ключом `allo.session.v1`. Статистика по слогам входит в `allo.progress.v1`; автомат чтения сообщает о слияниях и подсказках отдельными эффектами. Зафиксированная ступень не меняет сохранённую автоматическую лестницу.
- **TS-конфиги:** `tsconfig.app.json` — `src`, `tsconfig.node.json` — конфиги Vite/Playwright, `tsconfig.e2e.json` — `e2e/` (нужен DOM для `page.evaluate`), `tsconfig.scripts.json` — `scripts/*.ts` и `src/**/*.node.test.ts` (типы Node).

## Голос (TTS)

- Голос синтезируется **при разработке** скриптами в `scripts/` через Yandex SpeechKit API v3; ключ — `YANDEX_SPEECH_KIT_API_KEY` в `.env` (не коммитится, шаблон — `.env.example`). Готовые mp3 должны коммититься, чтобы сборке и CI ключ был не нужен.
- Ведущий голос — `masha`, роль `friendly`.
- SpeechKit читает отдельные буквы как их названия («м» → «эм»), поэтому отдельные звуки и слияния вырезаются из слов-носителей, синтезированных на скорости 0.5, и растягиваются `rubberband` в ffmpeg (`scripts/audio-build.ts`, разбивка по спектру — `scripts/lib/segment.mjs`). Если разбивка неправдоподобна, сборка падает с подсказкой — тогда границы задаются в паке полем `cut` (секунды в носителе: `consonant`, `vowel` на скорости 0.5, `syllable` на скорости 1). Сырые ответы SpeechKit кэшируются в `.tts-cache/`. Это временно: позже эти клипы будут записаны вручную и положены в `audio-overrides/`, ручные записи всегда важнее синтеза.
- Озвучивать **звуки** букв, а не их названия, — главное педагогическое правило (подробно в дизайне).
- Скриптам нужны Node 24 (`--env-file`) и ffmpeg с `rubberband` в PATH.
