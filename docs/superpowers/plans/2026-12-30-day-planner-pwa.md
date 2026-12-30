# Day Planner PWA — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Создать установливаемую PWA «ДЕНЬ» на русском языке для задач и целей с прогрессом на день, с локальным офлайн-хранилищем, синхронизацией между ПК и телефоном через Яндекс.Диск и отображением карточки тренировки из `workout-facts.json`.

**Architecture:** Одно SPA (React + TypeScript + Vite) со светлым техно-минимализмом по утверждённому макету. Вся доменная логика — чистые функции без зависимости от DOM/React. Локальное состояние хранится в `localStorage` через изолированный адаптер, синхронизация — цикл read-merge-write с детерминированным LWW-слиянием и подтверждением записи на Яндекс.Диск через REST API напрямую из браузера. Никакого собственного сервера; публично размещается только статический код.

**Tech Stack:** Node.js LTS (20+), Vite 5, React 18, TypeScript 5 (strict), `vite-plugin-pwa` (Workbox), `@fontsource/inter`, `@fontsource/jetbrains-mono`, Vitest + jsdom + `@testing-library/react` + `@testing-library/user-event`.

**Спецификация (обязательна к сверке):** `docs/superpowers/specs/2026-12-30-day-planner-design.md` (разделы 5, 6, 8, 9, 10, 11, 15). Макет визуального стиля: `docs/design/mockup-light-tech.html`.

## Global Constraints

- Рабочая папка проекта: `C:\Users\feoni\ClaudeBest\DayPlanner` (все относительные пути в плане — от неё). Не путать с рабочей папкой чата (`...\Desktop\Propro`, там чужая задача по СОПД — её файлы не трогать).
- Среда исполнения команд — Git Bash на Windows. Если `node` в Git Bash не находится, выполнять каждую команду с префиксом `export PATH="/c/Program Files/nodejs:$PATH" &&` (именно так написаны команды в плане; если winget установил Node в другое место — найти путь через `cmd //c "where node"` и подставить его вместо `/c/Program Files/nodejs`).
- **Git-коммиты и push запрещены без явной просьбы пользователя** (глобальный `AGENTS.md`, приоритет над шаблонами скилла). В задачах НЕТ шагов `git commit`. В конце задачи проверяем тесты/сборку и записываем в отчёте задачи предлагаемое сообщение коммита текстом. `git init` в `DayPlanner` выполняется только в Task 13 при явном согласии пользователя на GitHub Pages.
- TDD: перед кодом реализации пишется тест, запускается и подтверждается его падение; затем реализация до зелёного прогона.
- Язык интерфейса и всех текстов пользователю — русский.
- Права OAuth — только `cloud_api:disk.app_folder`. Пути в API Яндекс.Диска — только `app:/planner-data.json` и `app:/workout-facts.json` (URL-кодированные). Запрещено подменять их `disk:/Приложения/...`. Заголовок `Authorization` отправляется только на `https://cloud-api.yandex.net`; при запросах по `href` скачивания/загрузки он не передаётся.
- Токен Яндекса никогда не логируется, не включается в `planner-data.json`, бэкапы или тесты с реальными значениями. Токен пользователя пользователь вводит сам в поле приложения в браузере — **не просить присылать токен в чат**.
- `workout-facts.json` в PWA только читается и никогда не записывается PWA на Диск.
- Сборка PWA должна работать из подпапки вида `https://<user>.github.io/<repo>/` — `base: './'` в Vite и относительные пути манифеста/иконок.
- Чистые модули `src/domain/*` и `src/sync/*` не импортируют React и не обращаются к `window.localStorage` напрямую (получают зависимости параметрами для тестируемости).

## Карта файлов проекта (кто за что отвечает)

| Файл | Ответственность |
|---|---|
| `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/test/setup.ts`, `src/vite-env.d.ts` | Сборка, тестовый раннер, PWA-плагин, типы |
| `src/theme.css` | Полная визуальная система по макету (токены цветов, сетка, карточки, кнопки, адаптив, тосты, модалки) |
| `src/domain/model.ts` | Типы `PlannerData`, `GoalDef`, `GoalProgress`, `Task`, `WorkoutFacts`; валидация `parsePlannerData`, `parseWorkoutFacts` |
| `src/domain/clock.ts` | Монотонные метки `nowStamp()` с защитой от расхождения часов |
| `src/domain/dateUtils.ts` | Локальные даты `YYYY-MM-DD` (`formatLocalDate`, `addDays`, `dayOfWeekISO`, `mondayOfWeek`, `dayStartMs`, `isValidDateStr`, `formatTimeHM`) |
| `src/domain/dayLogic.ts` | Видимость задач/целей на дату, прогресс целей, upsert записей прогресса, пункт тренировки и формула `percent`, перенос остатка с дублями |
| `src/domain/merge.ts` | `canonicalJson`, `mergePlannerData`, `pruneTombstones`, `isMergedInto`, `canonicalDataJson` |
| `src/domain/stats.ts` | Полоса недели, серия дней (порог 70%), тепловая карта 4×7, ряд прогресса цели за 28 дней |
| `src/domain/backup.ts` | Режимы восстановления из бэкапа (`merge` и `replace` через tombstones) |
| `src/storage/localStore.ts` | Адаптер `localStorage` (ключи данных, syncMeta, auth, кэш сводки, `deviceId`, резервные копии) |
| `src/sync/tokenParser.ts` | `extractAccessToken`, `buildAuthUrl` |
| `src/sync/yandexDisk.ts` | `DiskApiError`, `createDiskClient`: `verifyToken`, `getMetadata`, `readFileJson`, `writeFileJson` (асинхронные операции, перечитывание и подтверждение, ретраи, опциональный `relayUrl`) |
| `src/sync/syncEngine.ts` | Цикл синхронизации с очередью (мьютекс), статусы, debounce/опрос/visibility/online, первый контакт «merge/keepDevice», `forceUploadLocal`, кэш сводки тренировок |
| `src/state/store.ts`, `src/state/context.tsx`, `src/state/runtime.ts` | Стор состояния UI и действия планировщика, тост «Отменить» удаления, импорт бэкапа, таймер смены дня, React-провайдер `usePlanner()`, сборка боевого стора |
| `src/ui/*` | `SyncIndicator`, `ProgressRing`, `Heatmap`, `WeekStrip`, `GoalCard`, `GoalForm`, `TaskList`, `WorkoutCard`, `DayView`, `WeekView`, `GoalsView`, `SettingsView`, `RestoreDialog` |
| `App.tsx`, `main.tsx` | Навигация «День / Неделя / Цели / Настройки», регистрация провайдера |
| `scripts/make-icons.mjs` | Генерация PNG-иконок 192 и 512 без внешних библиотек (через `zlib`) + `favicon.svg` |
| `workers/yandex-put-relay.js` | Опциональный страховочный Cloudflare Worker записи (создаётся и публикуется только при провале стоп-теста записи) |

---

### Task 1: Проверка среды, установка Node (с согласия) и каркас Vite + React + PWA + Vitest

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `public/favicon.svg`, `src/main.tsx`, `src/App.tsx`, `src/vite-env.d.ts`, `src/test/setup.ts`, `src/App.test.tsx`, `src/theme.css`

**Interfaces:**
- Consumes: ничего (первая задача).
- Produces: рабочие команды `npm run dev`, `npm run build` (`tsc --noEmit && vite build`), `npm run preview`, `npm run test` (`vitest run`); глобальные CSS-переменные и базовые классы из `src/theme.css`.

- [ ] **Step 1: Проверить наличие Node.js**

Run:
```bash
node --version 2>/dev/null || ls "/c/Program Files/nodejs/node.exe" 2>/dev/null || echo "NODE_MISSING"
```
Expected: версия `v20...`/`v22...` или строка `NODE_MISSING`.

Если `NODE_MISSING` — **сначала получить в чате явное согласие пользователя** на установку Node.js через winget (если согласие уже дано в текущей сессии — сразу ставить). Команда установки:
```bash
cmd //c "winget install --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements --silent"
```
Expected: `Successfully installed` или сообщение, что пакет уже установлен. После установки проверить `ls "/c/Program Files/nodejs/node.exe"` и `"/c/Program Files/nodejs/node.exe" --version` (версия ≥ v20; если папка другая — найти через `cmd //c "where node"`).

- [ ] **Step 2: Написать `package.json` и установить зависимости**

Создать `package.json`:
```json
{
  "name": "day-planner",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@fontsource/inter": "^5.1.0",
    "@fontsource/jetbrains-mono": "^5.1.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.1.0",
    "@testing-library/user-event": "^14.5.2",
    "@types/react": "^18.3.12",
    "@types/react-dom": "^18.3.1",
    "@vitejs/plugin-react": "^4.3.4",
    "jsdom": "^25.0.1",
    "typescript": "~5.6.2",
    "vite": "^5.4.11",
    "vite-plugin-pwa": "^0.21.1",
    "vitest": "^2.1.8"
  }
}
```
Создать `.gitignore`:
```
node_modules
dist
dev-dist
*.local
.env*
```
Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm install`
Expected: `added ... packages` без ошибок (exit code 0).

- [ ] **Step 3: Создать конфиги (`tsconfig.json`, `vite.config.ts`, `index.html`, `src/vite-env.d.ts`, `src/test/setup.ts`)**

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "Bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": false,
    "noUnusedParameters": false,
    "noFallthroughCasesInSwitch": true,
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src"]
}
```

`vite.config.ts`:
```ts
/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'ДЕНЬ — план целей',
        short_name: 'ДЕНЬ',
        description: 'Планирование и отслеживание целей на день',
        lang: 'ru',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F3F5F8',
        theme_color: '#F3F5F8',
        icons: [
          { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}']
      }
    })
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: false
  }
});
```

`index.html`:
```html
<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#F3F5F8" />
    <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
    <title>ДЕНЬ — план целей</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`src/vite-env.d.ts`:
```ts
/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
```

`src/test/setup.ts`:
```ts
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
```

- [ ] **Step 4: Написать падающий sanity-тест**

`src/App.test.tsx`:
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App';

describe('App shell', () => {
  it('рендерит бренд ДЕНЬ и русскую навигацию', () => {
    render(<App />);
    expect(screen.getByText('ДЕНЬ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'День' })).toBeInTheDocument();
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/App.test.tsx`
Expected: FAIL (не найден модуль `./App`).

- [ ] **Step 5: Реализовать `src/theme.css`, временный `src/App.tsx`, `src/main.tsx` и `public/favicon.svg`**

Полная дизайн-система в `src/theme.css` (используется во всех следующих задачах):
```css
:root {
  --bg: #F3F5F8;
  --card: #FFFFFF;
  --line: #E1E6EE;
  --line-strong: #C9D2DF;
  --ink: #0F172A;
  --muted: #64748B;
  --accent: #1D4ED8;
  --accent-soft: #EFF4FF;
  --cyan: #0891B2;
  --ok: #16A34A;
  --err: #DC2626;
  font-family: 'Inter', system-ui, sans-serif;
  color: var(--ink);
  background: var(--bg);
}
* { box-sizing: border-box; }
html, body, #root { margin: 0; min-height: 100%; }
body {
  background-color: var(--bg);
  background-image:
    linear-gradient(#E9EDF3 1px, transparent 1px),
    linear-gradient(90deg, #E9EDF3 1px, transparent 1px);
  background-size: 24px 24px;
}
button, input, select { font: inherit; }
.mono { font-family: 'JetBrains Mono', monospace; }
.muted { color: var(--muted); }

.app-shell { max-width: 1180px; margin: 0 auto; border-left: 1px solid var(--line-strong); border-right: 1px solid var(--line-strong); min-height: 100vh; background: var(--bg); }
.topbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 16px 24px; background: var(--card); border-bottom: 1px solid var(--line); }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 20px; letter-spacing: -0.02em; }
.brand-mark { width: 14px; height: 14px; background: var(--accent); border-radius: 3px; box-shadow: 3px 3px 0 #93C5FD; }
.brand small { font-family: 'JetBrains Mono', monospace; font-weight: 500; font-size: 11px; color: var(--muted); margin-left: 6px; }
.top-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

.top-tabs { display: flex; gap: 6px; padding: 10px 24px; background: var(--card); border-bottom: 1px solid var(--line); }
.top-tabs button { border: 1px solid transparent; background: transparent; color: var(--muted); padding: 8px 14px; border-radius: 6px; font-weight: 600; font-size: 14px; cursor: pointer; }
.top-tabs button.active { color: var(--accent); background: var(--accent-soft); border-color: #BFDBFE; }

.datebar { display: flex; justify-content: space-between; align-items: center; padding: 20px 24px 16px; flex-wrap: wrap; gap: 12px; }
.d-label { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: var(--accent); font-weight: 600; letter-spacing: 0.08em; }
.d-big { font-size: 28px; font-weight: 700; letter-spacing: -0.03em; margin-top: 4px; }
.date-controls { display: flex; gap: 8px; align-items: center; }

.days-strip { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; padding: 0 24px 20px; }
.d-chip { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 9px 6px; text-align: center; cursor: pointer; color: inherit; }
.d-chip.today { border-color: var(--accent); background: var(--accent-soft); }
.d-chip .dn { font-size: 11px; color: var(--muted); }
.d-chip .dp { font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 600; margin-top: 4px; }

.grid-day { display: grid; grid-template-columns: 296px 1fr; gap: 20px; padding: 0 24px 88px; align-items: start; }
.page-pad { padding: 20px 24px 88px; display: flex; flex-direction: column; gap: 16px; }
.col { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
.card-h { display: flex; justify-content: space-between; align-items: center; padding: 13px 16px; border-bottom: 1px solid var(--line); font-size: 13px; font-weight: 600; }
.card-h .mono { font-size: 11px; color: var(--muted); font-weight: 500; }
.card-body { padding: 16px; }

.pill { display: inline-flex; align-items: center; gap: 7px; font-family: 'JetBrains Mono', monospace; font-size: 11px; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--line-strong); background: #F8FAFC; color: var(--muted); cursor: pointer; }
.pill.ok { color: #15803D; background: #F0FDF4; border-color: #BBF7D0; }
.pill.warn { color: #A16207; background: #FEFCE8; border-color: #FDE68A; }
.pill.err { color: var(--err); background: #FEF2F2; border-color: #FECACA; }
.pill i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

.btn { min-height: 38px; padding: 0 14px; border-radius: 6px; font-size: 13px; font-weight: 600; border: 1px solid var(--line-strong); background: #fff; color: var(--ink); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none; }
.btn:hover:not(:disabled) { background: #F8FAFC; }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn.primary:hover:not(:disabled) { background: #1E40AF; }
.btn.danger { color: var(--err); border-color: #FECACA; }
.btn.sm { min-height: 32px; padding: 0 10px; font-size: 12px; }
.btn.sm.mono { font-size: 12px; }

.workout { background-color: var(--card); background-image: linear-gradient(90deg, #F5F9FF, #FFFFFF 40%); border: 1px solid #BFDBFE; border-left: 3px solid var(--accent); border-radius: 10px; padding: 16px 18px; }
.workout.done { background-image: none; border-color: #BBF7D0; border-left-color: var(--ok); }
.w-tag { font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 600; color: var(--accent); letter-spacing: 0.08em; text-transform: uppercase; }
.w-title { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; margin: 6px 0 4px; }
.w-sub { color: var(--muted); font-size: 13px; margin-bottom: 12px; }
.w-metrics { display: flex; gap: 24px; flex-wrap: wrap; margin: 10px 0 12px; }
.w-metrics b { display: block; font-family: 'JetBrains Mono', monospace; font-size: 20px; font-weight: 600; }
.w-metrics span { font-size: 11px; color: var(--muted); }
.chip-ok { display: inline-block; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 600; color: var(--ok); background: #ECFDF5; border: 1px solid #A7F3D0; padding: 4px 9px; border-radius: 999px; }
.chip-plan { display: inline-block; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 600; color: var(--accent); background: var(--accent-soft); border: 1px solid #BFDBFE; padding: 4px 9px; border-radius: 999px; }

.goal { padding: 14px 16px; border-bottom: 1px solid var(--line); }
.goal-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 9px; gap: 8px; }
.g-name { font-weight: 600; font-size: 14px; display: flex; align-items: center; gap: 9px; }
.g-dot { width: 8px; height: 8px; border-radius: 2px; background: var(--accent); flex-shrink: 0; }
.g-val { font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 600; background: none; border: none; padding: 4px 6px; cursor: text; border-radius: 4px; color: var(--ink); }
.g-val:hover { background: var(--accent-soft); }
.g-val span { color: var(--muted); font-weight: 400; }
.bar { height: 5px; background: #EDF1F7; border-radius: 3px; overflow: hidden; margin-bottom: 10px; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, #1D4ED8, #38BDF8); border-radius: 3px; transition: width 0.2s; }
.g-actions { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.add-row { padding: 10px 16px; background: #FAFBFD; }

.task { display: flex; align-items: center; gap: 11px; padding: 11px 16px; border-bottom: 1px solid var(--line); font-size: 14px; }
.cb { width: 20px; height: 20px; border: 1.5px solid var(--line-strong); border-radius: 4px; flex-shrink: 0; cursor: pointer; background: #fff; padding: 0; display: inline-flex; align-items: center; justify-content: center; color: #fff; }
.task.done .cb { background: var(--accent); border-color: var(--accent); }
.task.done .t-name { color: var(--muted); text-decoration: line-through; }
.t-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.t-tag { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: var(--muted); background: #F1F5F9; padding: 3px 7px; border-radius: 4px; }
.inline-actions { display: flex; gap: 4px; }

.input, input[type="text"], input[type="password"], input[type="number"] {
  width: 100%; min-height: 38px; padding: 8px 10px; border: 1px solid var(--line-strong); border-radius: 6px; background: #fff; color: var(--ink); font-size: 14px;
}
.field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
.field label { font-size: 12px; font-weight: 600; color: var(--muted); }
.form-row { display: flex; gap: 8px; align-items: center; }
.form-row > * { flex: 1; }
.form-row .fit { flex: 0 0 auto; }

.wd-row { display: flex; gap: 4px; flex-wrap: wrap; }
.wd-btn { min-width: 40px; min-height: 38px; border: 1px solid var(--line-strong); background: #fff; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600; }
.wd-btn.on { background: var(--accent); color: #fff; border-color: var(--accent); }

.ring-box { display: flex; align-items: center; gap: 16px; padding: 16px 16px 8px; }
.ring-pct { font-family: 'JetBrains Mono', monospace; font-size: 22px; font-weight: 700; fill: var(--ink); }
.metrics { padding: 6px 16px 12px; }
.m-row { display: flex; justify-content: space-between; font-size: 13px; padding: 9px 0; border-top: 1px solid var(--line); color: var(--muted); }
.m-row b { color: var(--ink); font-family: 'JetBrains Mono', monospace; font-size: 12px; }

.hm { display: grid; grid-template-rows: repeat(7, 14px); grid-auto-columns: 14px; justify-content: space-between; grid-auto-flow: column; gap: 5px; padding: 14px 16px 8px; }
.hm i { width: 14px; height: 14px; border-radius: 3px; display: block; }

.modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.35); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 50; }
.modal { background: #fff; border-radius: 12px; border: 1px solid var(--line-strong); max-width: 480px; width: 100%; max-height: 90vh; overflow: auto; box-shadow: 0 20px 50px rgba(15,23,42,0.2); }
.toast { position: fixed; bottom: 76px; left: 50%; transform: translateX(-50%); background: #0F172A; color: #fff; padding: 10px 16px; border-radius: 8px; font-size: 13px; z-index: 60; display: flex; gap: 12px; align-items: center; box-shadow: 0 8px 24px rgba(15,23,42,0.25); }
.toast button { background: none; border: none; color: #93C5FD; font-weight: 700; cursor: pointer; }

.week-list { display: flex; flex-direction: column; }
.week-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--line); font-size: 14px; flex-wrap: wrap; }
.goal-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }

.bottom-nav { display: none; }

@media (max-width: 899px) {
  .app-shell { border-left: none; border-right: none; }
  .topbar { padding: 12px 14px; }
  .top-tabs { display: none; }
  .datebar { padding: 14px 14px 12px; }
  .d-big { font-size: 22px; }
  .days-strip { padding: 0 14px 14px; }
  .grid-day { grid-template-columns: 1fr; padding: 0 14px 84px; gap: 12px; }
  .page-pad { padding: 14px 14px 84px; gap: 12px; }
  .col { gap: 12px; }
  .desktop-only { display: none !important; }
  .bottom-nav { display: grid; grid-template-columns: repeat(4, 1fr); position: fixed; left: 0; right: 0; bottom: 0; border-top: 1px solid var(--line); background: #fff; z-index: 30; }
  .bn-item { min-height: 48px; padding: 12px 4px; background: none; border: none; text-align: center; font-size: 12px; color: var(--muted); font-weight: 500; position: relative; cursor: pointer; }
  .bn-item.active { color: var(--accent); font-weight: 600; }
  .bn-item.active::before { content: ''; position: absolute; top: 0; left: 30%; right: 30%; height: 2px; background: var(--accent); }
  .toast { bottom: 64px; width: calc(100% - 28px); justify-content: space-between; }
}
```

Временный `src/App.tsx` (в Task 10 будет заменён полным приложением с провайдером):
```tsx
export default function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark" />ДЕНЬ<small>DAY.OS / 1.0</small></div>
        <nav className="top-tabs" style={{ border: 'none', padding: 0, display: 'flex' }}>
          <button className="active" type="button">День</button>
        </nav>
      </header>
    </div>
  );
}
```

`src/main.tsx`:
```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './theme.css';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

`public/favicon.svg`:
```html
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#1D4ED8"/><rect x="16" y="28" width="32" height="8" fill="#fff"/></svg>
```

- [ ] **Step 6: Прогнать тесты и сборку**

Run:
```bash
export PATH="/c/Program Files/nodejs:$PATH" && npm run test && npm run build
```
Expected: 1 тест passed; `tsc --noEmit` и `vite build` проходят без ошибок. В отчёте задачи записать предлагаемое сообщение коммита (коммит не делать): `chore: scaffold Day Planner PWA with Vite, React, TS, PWA and Vitest`.

---

### Task 2: Доменная модель, часы и календарные утилиты

**Files:**
- Create: `src/domain/model.ts`, `src/domain/clock.ts`, `src/domain/dateUtils.ts`
- Test: `src/domain/model.test.ts`, `src/domain/dateUtils.test.ts`, `src/domain/clock.test.ts`

**Interfaces:**
- Consumes: `vitest` (глобалы из Task 1).
- Produces (используется во всех задачах ниже):
  - Типы из `src/domain/model.ts`:
    ```ts
    export type ColorTag = 'blue' | 'cyan' | 'green';
    export interface BaseRecord { id: string; createdAt: number; updatedAt: number; deletedAt: number | null; }
    export interface GoalDef extends BaseRecord { title: string; unit: string; target: number; step: number; activeWeekdays: number[]; colorTag: ColorTag; sortOrder: number; }
    export interface GoalProgress extends BaseRecord { goalId: string; date: string; value: number; }
    export interface Task extends BaseRecord { date: string; title: string; timeLabel: string; done: boolean; doneAt: number | null; }
    export interface PlannerData { schemaVersion: 1; exportedAt: number; originDeviceId: string; goalDefs: GoalDef[]; goalProgress: GoalProgress[]; tasks: Task[]; }
    export interface WorkoutReminder { dayOfWeek: number; hour: number; minute: number; enabled: boolean; }
    export interface WorkoutFactItem { id: number; title: string; templateName: string | null; date: string; startedAt: string | null; finishedAt: string | null; durationSec: number; tonnageKg: number; recordsCount: number; doneSets: number; exerciseCount: number; }
    export interface WorkoutFacts { format: 'WorkoutFacts'; version: number; exportedAt: string; reminders: WorkoutReminder[]; recentWorkouts: WorkoutFactItem[]; }
    ```
  - Функции:
    - `emptyPlannerData(): PlannerData`
    - `parsePlannerData(raw: unknown): PlannerData` — бросает `Error` при `raw` не объекте или `schemaVersion !== 1` или `goalDefs`/`goalProgress`/`tasks` не массивы; невалидные элементы внутри массивов отбрасываются, валидные проходят.
    - `isEmptyPlannerData(d: PlannerData): boolean` — `true`, если во всех трёх массивах нет ни одной записи (включая tombstones).
    - `parseWorkoutFacts(raw: unknown): WorkoutFacts | null` — `null`, если `raw` не объект или `raw.format !== 'WorkoutFacts'`; иначе нормализованный объект с валидными `reminders` и `recentWorkouts`.
    - `createClock(nowFn?: () => number, maxSkewMs?: number): { nowStamp(): number; observe(stamps: number[]): void }` — дефолты `nowFn = () => Date.now()`, `maxSkewMs = 300_000`. Формула новой метки: `s = Math.min(Math.max(now, lastStamp + 1), now + maxSkewMs)` (`lastStamp` изначально `0`, после расчёта `lastStamp = Math.max(lastStamp, s)`). `observe(stamps)` для каждого положительного конечного `st` ставит `lastStamp = Math.max(lastStamp, Math.min(st, nowFn() + maxSkewMs))`.
    - Даты (`src/domain/dateUtils.ts`): `formatLocalDate(ms: number): string`, `dayStartMs(date: string): number`, `addDays(date: string, days: number): string`, `dayOfWeekISO(date: string): number` (`1`=Пн..`7`=Вс), `mondayOfWeek(date: string): string`, `isValidDateStr(s: string): boolean`, `formatTimeHM(hour: number, minute: number): string` (`HH:MM` с ведущими нулями).

- [ ] **Step 1: Написать тесты `model.test.ts`, `dateUtils.test.ts`, `clock.test.ts`**

`src/domain/model.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { emptyPlannerData, parsePlannerData, parseWorkoutFacts, isEmptyPlannerData } from './model';

describe('model validation', () => {
  it('emptyPlannerData валиден и пуст', () => {
    const d = emptyPlannerData();
    expect(d.schemaVersion).toBe(1);
    expect(isEmptyPlannerData(d)).toBe(true);
    expect(() => parsePlannerData(JSON.parse(JSON.stringify(d)))).not.toThrow();
  });

  it('отклоняет чужую схему и не-объекты', () => {
    expect(() => parsePlannerData(null)).toThrow();
    expect(() => parsePlannerData({ schemaVersion: 2, goalDefs: [], goalProgress: [], tasks: [] })).toThrow();
    expect(() => parsePlannerData({ schemaVersion: 1, goalDefs: null })).toThrow();
  });

  it('пропускает невалидные элементы внутри массивов, сохраняя валидные', () => {
    const d = parsePlannerData({
      schemaVersion: 1,
      exportedAt: 10,
      originDeviceId: 'dev1',
      goalDefs: [{ id: 'g1', title: 'Чтение', unit: 'мин', target: 20, step: 5, activeWeekdays: [1, 2], colorTag: 'blue', sortOrder: 0, createdAt: 1, updatedAt: 2, deletedAt: null }, { bad: true }],
      goalProgress: [],
      tasks: [{ id: 't1', date: '2026-12-30', title: 'Купить воду', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 2, deletedAt: null }]
    });
    expect(d.goalDefs).toHaveLength(1);
    expect(d.tasks).toHaveLength(1);
    expect(isEmptyPlannerData(d)).toBe(false);
  });

  it('parseWorkoutFacts требует format WorkoutFacts и фильтрует записи', () => {
    expect(parseWorkoutFacts({ format: 'Other' })).toBeNull();
    const f = parseWorkoutFacts({
      format: 'WorkoutFacts', version: 1, exportedAt: '2026-12-30T19:05:00+07:00',
      reminders: [{ dayOfWeek: 3, hour: 18, minute: 0, enabled: true }, { dayOfWeek: 99 }],
      recentWorkouts: [{ id: 5, title: 'Верх', templateName: null, date: '2026-12-30', startedAt: null, finishedAt: '2026-12-30T18:56:00+07:00', durationSec: 3240, tonnageKg: 6240, recordsCount: 1, doneSets: 18, exerciseCount: 5 }]
    });
    expect(f).not.toBeNull();
    expect(f!.reminders).toHaveLength(1);
    expect(f!.recentWorkouts[0].title).toBe('Верх');
  });
});
```

`src/domain/dateUtils.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { formatLocalDate, addDays, dayOfWeekISO, mondayOfWeek, dayStartMs, isValidDateStr, formatTimeHM } from './dateUtils';

describe('dateUtils', () => {
  it('форматирует локальную дату без сдвига UTC', () => {
    const ms = new Date(2026, 11, 30, 0, 30).getTime();
    expect(formatLocalDate(ms)).toBe('2026-12-30');
    expect(dayStartMs('2026-12-30')).toBe(ms - 30 * 60 * 1000);
  });

  it('dayOfWeekISO: 1=Пн ... 7=Вс', () => {
    expect(dayOfWeekISO('2026-12-28')).toBe(1);
    expect(dayOfWeekISO('2026-12-30')).toBe(3);
    expect(dayOfWeekISO('2027-01-03')).toBe(7);
  });

  it('addDays и mondayOfWeek корректны через месяцы и новый год', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(mondayOfWeek('2026-12-30')).toBe('2026-12-28');
    expect(mondayOfWeek('2026-12-28')).toBe('2026-12-28');
  });

  it('isValidDateStr и formatTimeHM', () => {
    expect(isValidDateStr('2026-02-29')).toBe(false);
    expect(isValidDateStr('2024-02-29')).toBe(true);
    expect(isValidDateStr('30.12.2026')).toBe(false);
    expect(formatTimeHM(8, 5)).toBe('08:05');
    expect(formatTimeHM(18, 0)).toBe('18:00');
  });
});
```

`src/domain/clock.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { createClock } from './clock';

describe('createClock', () => {
  it('строго монотонен, даже когда системное время стоит или идёт назад', () => {
    let t = 1000;
    const clock = createClock(() => t, 300_000);
    expect(clock.nowStamp()).toBe(1000);
    expect(clock.nowStamp()).toBe(1001);
    t = 500;
    expect(clock.nowStamp()).toBe(1002);
  });

  it('не убегает в будущее дальше maxSkewMs и observe учитывает чужие метки с тем же ограничением', () => {
    let t = 10_000_000;
    const clock = createClock(() => t, 1000);
    clock.observe([t + 50_000, t + 200, 999]);
    expect(clock.nowStamp()).toBeLessThanOrEqual(t + 1001);
    const s1 = clock.nowStamp();
    expect(s1).toBeGreaterThan(t);
    t += 5000;
    expect(clock.nowStamp()).toBe(t);
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/domain`
Expected: FAIL — модули `./model`, `./dateUtils`, `./clock` не найдены.

- [ ] **Step 2: Реализовать `model.ts`, `clock.ts`, `dateUtils.ts`**

`src/domain/model.ts`:
```ts
export type ColorTag = 'blue' | 'cyan' | 'green';

export interface BaseRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}
export interface GoalDef extends BaseRecord {
  title: string;
  unit: string;
  target: number;
  step: number;
  activeWeekdays: number[];
  colorTag: ColorTag;
  sortOrder: number;
}
export interface GoalProgress extends BaseRecord {
  goalId: string;
  date: string;
  value: number;
}
export interface Task extends BaseRecord {
  date: string;
  title: string;
  timeLabel: string;
  done: boolean;
  doneAt: number | null;
}
export interface PlannerData {
  schemaVersion: 1;
  exportedAt: number;
  originDeviceId: string;
  goalDefs: GoalDef[];
  goalProgress: GoalProgress[];
  tasks: Task[];
}
export interface WorkoutReminder { dayOfWeek: number; hour: number; minute: number; enabled: boolean; }
export interface WorkoutFactItem {
  id: number; title: string; templateName: string | null; date: string;
  startedAt: string | null; finishedAt: string | null;
  durationSec: number; tonnageKg: number; recordsCount: number; doneSets: number; exerciseCount: number;
}
export interface WorkoutFacts {
  format: 'WorkoutFacts'; version: number; exportedAt: string;
  reminders: WorkoutReminder[]; recentWorkouts: WorkoutFactItem[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const numOrNull = (v: unknown): number | null => (isNum(v) ? v : null);

function isGoalDef(v: unknown): v is GoalDef {
  if (!isObj(v)) return false;
  return isStr(v.id) && isStr(v.title) && isStr(v.unit) && isNum(v.target) && isNum(v.step)
    && Array.isArray(v.activeWeekdays) && v.activeWeekdays.every((d) => isNum(d) && d >= 1 && d <= 7)
    && isStr(v.colorTag) && isNum(v.sortOrder) && isNum(v.createdAt) && isNum(v.updatedAt);
}
function isGoalProgress(v: unknown): v is GoalProgress {
  if (!isObj(v)) return false;
  return isStr(v.id) && isStr(v.goalId) && isStr(v.date) && isNum(v.value) && isNum(v.createdAt) && isNum(v.updatedAt);
}
function isTask(v: unknown): v is Task {
  if (!isObj(v)) return false;
  return isStr(v.id) && isStr(v.date) && isStr(v.title) && typeof v.done === 'boolean' && isNum(v.createdAt) && isNum(v.updatedAt);
}

export function emptyPlannerData(): PlannerData {
  return { schemaVersion: 1, exportedAt: 0, originDeviceId: '', goalDefs: [], goalProgress: [], tasks: [] };
}

export function isEmptyPlannerData(d: PlannerData): boolean {
  return d.goalDefs.length === 0 && d.goalProgress.length === 0 && d.tasks.length === 0;
}

export function parsePlannerData(raw: unknown): PlannerData {
  if (!isObj(raw) || raw.schemaVersion !== 1 || !Array.isArray(raw.goalDefs) || !Array.isArray(raw.goalProgress) || !Array.isArray(raw.tasks)) {
    throw new Error('Неверный формат данных планировщика (ожидается schemaVersion = 1 и три массива)');
  }
  const colorTag = (c: unknown): ColorTag => (c === 'cyan' || c === 'green' ? c : 'blue');
  return {
    schemaVersion: 1,
    exportedAt: isNum(raw.exportedAt) ? raw.exportedAt : 0,
    originDeviceId: isStr(raw.originDeviceId) ? raw.originDeviceId : '',
    goalDefs: raw.goalDefs.filter(isGoalDef).map((g) => ({ ...g, deletedAt: numOrNull(g.deletedAt), colorTag: colorTag(g.colorTag) })),
    goalProgress: raw.goalProgress.filter(isGoalProgress).map((g) => ({ ...g, deletedAt: numOrNull(g.deletedAt) })),
    tasks: raw.tasks.filter(isTask).map((t) => ({ ...t, deletedAt: numOrNull(t.deletedAt), timeLabel: isStr(t.timeLabel) ? t.timeLabel : '', doneAt: numOrNull(t.doneAt) }))
  };
}

export function parseWorkoutFacts(raw: unknown): WorkoutFacts | null {
  if (!isObj(raw) || raw.format !== 'WorkoutFacts') return null;
  const reminders: WorkoutReminder[] = (Array.isArray(raw.reminders) ? raw.reminders : []).filter((r: unknown): r is WorkoutReminder =>
    isObj(r) && isNum(r.dayOfWeek) && r.dayOfWeek >= 1 && r.dayOfWeek <= 7 && isNum(r.hour) && isNum(r.minute)
  ).map((r) => ({ dayOfWeek: r.dayOfWeek, hour: r.hour, minute: r.minute, enabled: Boolean(r.enabled) }));
  const recentWorkouts: WorkoutFactItem[] = (Array.isArray(raw.recentWorkouts) ? raw.recentWorkouts : []).filter((w: unknown): w is Record<string, unknown> =>
    isObj(w) && isNum(w.id) && isStr(w.title) && isStr(w.date)
  ).map((w) => ({
    id: w.id as number,
    title: w.title as string,
    templateName: isStr(w.templateName) ? w.templateName : null,
    date: w.date as string,
    startedAt: isStr(w.startedAt) ? w.startedAt : null,
    finishedAt: isStr(w.finishedAt) ? w.finishedAt : null,
    durationSec: isNum(w.durationSec) ? w.durationSec : 0,
    tonnageKg: isNum(w.tonnageKg) ? w.tonnageKg : 0,
    recordsCount: isNum(w.recordsCount) ? w.recordsCount : 0,
    doneSets: isNum(w.doneSets) ? w.doneSets : 0,
    exerciseCount: isNum(w.exerciseCount) ? w.exerciseCount : 0
  }));
  return {
    format: 'WorkoutFacts',
    version: isNum(raw.version) ? raw.version : 1,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    reminders,
    recentWorkouts
  };
}
```
*(Примечание для `parsePlannerData` при `strict` без `any`: после `filter(isGoalDef)` TypeScript знает тип `GoalDef`, у `GoalDef` есть `deletedAt: number | null`, поэтому `{ ...g, deletedAt: numOrNull(g.deletedAt), colorTag: ... }` типизируется как `GoalDef` без ошибок; аналогично для `goalProgress` и `tasks`.)*

`src/domain/clock.ts`:
```ts
export function createClock(nowFn: () => number = () => Date.now(), maxSkewMs = 300_000) {
  let lastStamp = 0;
  return {
    nowStamp(): number {
      const now = nowFn();
      const s = Math.min(Math.max(now, lastStamp + 1), now + maxSkewMs);
      lastStamp = Math.max(lastStamp, s);
      return s;
    },
    observe(stamps: number[]): void {
      const ceiling = nowFn() + maxSkewMs;
      for (const st of stamps) {
        if (Number.isFinite(st) && st > 0) {
          lastStamp = Math.max(lastStamp, Math.min(st, ceiling));
        }
      }
    }
  };
}
```

`src/domain/dateUtils.ts`:
```ts
const pad2 = (n: number) => String(n).padStart(2, '0');

export function formatLocalDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isValidDateStr(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

export function dayStartMs(date: string): number {
  const [y, m, d] = parts(date);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = parts(date);
  return formatLocalDate(new Date(y, m - 1, d + days, 12, 0, 0, 0).getTime());
}

export function dayOfWeekISO(date: string): number {
  const [y, m, d] = parts(date);
  return ((new Date(y, m - 1, d, 12).getDay() + 6) % 7) + 1;
}

export function mondayOfWeek(date: string): string {
  return addDays(date, -(dayOfWeekISO(date) - 1));
}

export function formatTimeHM(hour: number, minute: number): string {
  return `${pad2(hour)}:${pad2(minute)}`;
}
```

- [ ] **Step 3: Запустить тесты и typecheck**

Run:
```bash
export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/domain && npm run typecheck
```
Expected: 3 файла тестов (10 тестов) passed, `tsc --noEmit` без ошибок. Предлагаемый коммит-текст: `feat(domain): add data model validation, clock and local date utilities`.

---

### Task 3: Логика дня (`dayLogic.ts`)

**Files:**
- Create: `src/domain/dayLogic.ts`
- Test: `src/domain/dayLogic.test.ts`

**Interfaces:**
- Consumes: `model.ts` (`GoalDef`, `GoalProgress`, `Task`, `WorkoutFacts`, `WorkoutFactItem`, `WorkoutReminder`), `dateUtils.ts` (`addDays`, `dayOfWeekISO`, `formatLocalDate`, `formatTimeHM`).
- Produces (точные сигнатуры для стора и UI):
  - `round4(n: number): number` — `Math.round(n * 10000) / 10000`.
  - `visibleTasks(tasks: Task[], date: string): Task[]` — `deletedAt == null && t.date === date`, сортировка `createdAt` asc, затем `id` (кодовое сравнение).
  - `activeGoalsForDate(goalDefs: GoalDef[], date: string): GoalDef[]` — правило: `formatLocalDate(g.createdAt) <= date` И (`g.deletedAt == null` ИЛИ `formatLocalDate(g.deletedAt) > date`) И `g.activeWeekdays.includes(dayOfWeekISO(date))`; сортировка `sortOrder` asc, затем `createdAt` asc, затем `id`.
  - `goalRecordFor(progress: GoalProgress[], goalId: string, date: string): GoalProgress | undefined` — среди записей с парой `(goalId, date)` выбирает с максимальным `updatedAt` (при равенстве — с бОльшим `id` кодовым сравнением).
  - `getGoalValue(progress: GoalProgress[], goalId: string, date: string): number` — если `goalRecordFor` вернул запись с `deletedAt == null` — `entry.value`, иначе `0`.
  - `isGoalDone(def: GoalDef, value: number): boolean` — `value >= def.target - 1e-9`.
  - `upsertGoalProgress(progress: GoalProgress[], goalId: string, date: string, value: number, updatedAt: number, makeId: () => string): GoalProgress[]` — если `goalRecordFor` нашёл запись (даже tombstone), обновляет **её** `value`, `deletedAt: null`, `updatedAt`, остальные записи оставляет как есть (дедупликация по `(goalId, date)` произойдёт при merge); иначе добавляет новую `{ id: makeId(), goalId, date, value, createdAt: updatedAt, updatedAt, deletedAt: null }`.
  - `stepGoalProgress(progress: GoalProgress[], goalId: string, date: string, delta: number, updatedAt: number, makeId: () => string): GoalProgress[]` — вызывает `upsertGoalProgress` с `value = Math.max(0, round4(getGoalValue(progress, goalId, date) + delta))`.
  - `workoutsOnDate(facts: WorkoutFacts | null, date: string): WorkoutFactItem[]` — факты с `w.date === date`, сортировка по строке `finishedAt ?? ''` по возрастанию.
  - `workoutReminderForDate(facts: WorkoutFacts | null, date: string, nowMinutes?: number): WorkoutReminder | null` — активные (`enabled`) напоминания с `dayOfWeek === dayOfWeekISO(date)`; если таких нет — `null`; если `nowMinutes` задан и есть время `>= nowMinutes` — минимальное время среди будущих; иначе минимальное время (`sorted[0]`) из всех активных в этот день (дизайн 6.5: «иначе самое раннее»).
  - `hasWorkoutItem(facts: WorkoutFacts | null, date: string): boolean` — есть ли вообще включённое напоминание на этот день недели (`facts.reminders.some(r => r.enabled && r.dayOfWeek === dayOfWeekISO(date))`).
  - `dayProgress(goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], date: string, facts: WorkoutFacts | null): { total: number; done: number; percent: number }` — формула 5.3: `total = vTasks.length + vGoals.length + (hasWorkoutItem || factDone ? 1 : 0)`; `done = doneTasks + doneGoals + (factDone ? 1 : 0)`; `percent = total === 0 ? 0 : Math.round(100 * done / total)`.
  - `carryOverUnfinished(tasks: Task[], fromDate: string, nowStamp: number): { tasks: Task[]; moved: number; skippedDuplicates: number }` — перенос по правилам 5.4: невыполненные (`done === false`, `deletedAt == null`) на `fromDate` переносятся на `addDays(fromDate, 1)` (обновляются только `date` и `updatedAt = nowStamp`, `id` сохраняется). Дубль — совпадение нормализованного `title` (`s.trim().replace(/\s+/g, ' ').toLowerCase()`) среди неудалённых задач целевой даты (включая уже принятые к переносу в этом проходе — обход кандидатов в стабильном порядке `createdAt` asc, `id` asc). Пропущенный дубль остаётся без изменений на исходной дате. Если `moved === 0` — возвращает исходный массив `tasks` без пересоздания.

- [ ] **Step 1: Написать тесты `dayLogic.test.ts`**

`src/domain/dayLogic.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { GoalDef, GoalProgress, Task, WorkoutFacts } from './model';
import {
  activeGoalsForDate, visibleTasks, getGoalValue, isGoalDone, stepGoalProgress,
  dayProgress, carryOverUnfinished, workoutReminderForDate
} from './dayLogic';

const localMs = (date: string, hour = 9) => new Date(`${date}T00:00:00`).setHours(hour, 0, 0, 0);
let seq = 1;
const uid = () => `gen-${seq++}`;

function goal(p: Partial<GoalDef> = {}): GoalDef {
  return { id: 'g1', title: 'Чтение', unit: 'мин', target: 20, step: 5, activeWeekdays: [1, 2, 3, 4, 5, 6, 7], colorTag: 'blue', sortOrder: 0, createdAt: localMs('2026-12-01'), updatedAt: 100, deletedAt: null, ...p };
}
function task(p: Partial<Task> = {}): Task {
  return { id: 't1', date: '2026-12-30', title: 'Задача', timeLabel: '', done: false, doneAt: null, createdAt: localMs('2026-12-29'), updatedAt: 100, deletedAt: null, ...p };
}

describe('видимость целей и задач', () => {
  it('созданная сегодня цель не появляется во вчерашнем дне, но есть сегодня', () => {
    const g = goal({ createdAt: localMs('2026-12-30', 9) });
    expect(activeGoalsForDate([g], '2026-12-29')).toHaveLength(0);
    expect(activeGoalsForDate([g], '2026-12-30')).toHaveLength(1);
  });

  it('архивированная сегодня цель остаётся вчера, но отсутствует сегодня', () => {
    const g = goal({ deletedAt: localMs('2026-12-30', 15) });
    expect(activeGoalsForDate([g], '2026-12-29')).toHaveLength(1);
    expect(activeGoalsForDate([g], '2026-12-30')).toHaveLength(0);
  });

  it('activeWeekdays учитывается (понедельник = 1)', () => {
    const g = goal({ activeWeekdays: [1] });
    expect(activeGoalsForDate([g], '2026-12-28')).toHaveLength(1);
    expect(activeGoalsForDate([g], '2026-12-29')).toHaveLength(0);
  });

  it('видимые задачи исключают tombstone и сортируются стабильно', () => {
    const list = [task({ id: 'b', createdAt: 20 }), task({ id: 'a', createdAt: 10 }), task({ id: 'c', createdAt: 5, deletedAt: 50 }), task({ id: 'd', date: '2026-12-29', createdAt: 1 })];
    expect(visibleTasks(list, '2026-12-30').map((t) => t.id)).toEqual(['a', 'b']);
  });
});

describe('прогресс цели', () => {
  it('дробные шаги без ошибки плавающей точки и с нижним пределом 0', () => {
    let p: GoalProgress[] = [];
    p = stepGoalProgress(p, 'g1', '2026-12-30', 0.1, 100, uid);
    p = stepGoalProgress(p, 'g1', '2026-12-30', 0.2, 101, uid);
    expect(getGoalValue(p, 'g1', '2026-12-30')).toBe(0.3);
    p = stepGoalProgress(p, 'g1', '2026-12-30', -10, 102, uid);
    expect(getGoalValue(p, 'g1', '2026-12-30')).toBe(0);
  });

  it('upsert обновляет существующую запись, сохраняя id и снимая tombstone', () => {
    const old: GoalProgress = { id: 'keep-id', goalId: 'g1', date: '2026-12-30', value: 5, createdAt: 10, updatedAt: 20, deletedAt: 30 };
    const next = stepGoalProgress([old], 'g1', '2026-12-30', 5, 100, uid);
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe('keep-id');
    expect(next[0].deletedAt).toBeNull();
    expect(next[0].value).toBe(5);
  });

  it('порог выполнения с эпсилон-допуском', () => {
    const g = goal({ target: 0.3 });
    expect(isGoalDone(g, 0.2999999999)).toBe(true);
    expect(isGoalDone(g, 0.29)).toBe(false);
  });
});

describe('перенос остатка', () => {
  it('переносит только невыполненные на дату+1, пропускает дубли по названию и не трогает их', () => {
    const tasks: Task[] = [
      task({ id: 'done', title: 'Уже сделано', done: true }),
      task({ id: 'm1', title: '  Купить   воду ', timeLabel: 'Вечер' }),
      task({ id: 'm2', title: 'Позвонить' }),
      task({ id: 'dup', title: 'Купить воду', timeLabel: 'Другое' }),
      task({ id: 'targetExisting', date: '2026-12-31', title: 'купить воду' })
    ];
    const res = carryOverUnfinished(tasks, '2026-12-30', 500);
    expect(res.moved).toBe(1);
    expect(res.skippedDuplicates).toBe(1);
    const byId = Object.fromEntries(res.tasks.map((t) => [t.id, t]));
    expect(byId['m1'].date).toBe('2026-12-31');
    expect(byId['m1'].updatedAt).toBe(500);
    expect(byId['m1'].timeLabel).toBe('Вечер');
    expect(byId['m2'].date).toBe('2026-12-31');
    expect(byId['dup'].date).toBe('2026-12-30');
    expect(byId['done'].date).toBe('2026-12-30');
    expect(byId['targetExisting'].title).toBe('купить воду');
  });

  it('две одинаковые задачи на исходной дате не создают два дубля на завтра', () => {
    const tasks = [task({ id: 'a', title: 'Зарядка' }), task({ id: 'b', title: 'зарядка' })];
    const res = carryOverUnfinished(tasks, '2026-12-30', 600);
    expect(res.moved).toBe(1);
    expect(res.skippedDuplicates).toBe(1);
    expect(res.tasks.filter((t) => t.date === '2026-12-31')).toHaveLength(1);
  });
});

describe('тренировка и процент дня', () => {
  const facts: WorkoutFacts = {
    format: 'WorkoutFacts', version: 1, exportedAt: '2026-12-30T19:00:00+07:00',
    reminders: [{ dayOfWeek: 3, hour: 18, minute: 0, enabled: true }],
    recentWorkouts: []
  };

  it('выбор напоминания дня: ближайшее будущее, иначе последнее, и null для другого дня', () => {
    const multi: WorkoutFacts = { ...facts, reminders: [{ dayOfWeek: 3, hour: 7, minute: 0, enabled: true }, { dayOfWeek: 3, hour: 18, minute: 30, enabled: true }] };
    expect(workoutReminderForDate(multi, '2026-12-30', 9 * 60)?.hour).toBe(18);
    expect(workoutReminderForDate(multi, '2026-12-30', 20 * 60)?.hour).toBe(7);
    expect(workoutReminderForDate(multi, '2026-12-29', 9 * 60)).toBeNull();
  });

  it('формула 5.3: задачи + цели + пункт тренировки', () => {
    const tasks = [task({ done: true }), task({ id: 't2', done: false })];
    const gs = [goal(), goal({ id: 'g2', title: 'Вода' })];
    const gp = stepGoalProgress([], 'g1', '2026-12-30', 20, 100, uid);
    expect(dayProgress(gs, tasks, gp, '2026-12-30', facts)).toEqual({ total: 5, done: 2, percent: 40 });

    const factsTue: WorkoutFacts = { ...facts, recentWorkouts: [{ id: 1, title: 'Ноги', templateName: null, date: '2026-12-29', startedAt: null, finishedAt: null, durationSec: 100, tonnageKg: 10, recordsCount: 0, doneSets: 1, exerciseCount: 1 }] };
    expect(dayProgress([], [], [], '2026-12-29', factsTue)).toEqual({ total: 1, done: 1, percent: 100 });
    expect(dayProgress([], [], [], '2026-12-29', facts)).toEqual({ total: 0, done: 0, percent: 0 });
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/domain/dayLogic.test.ts`
Expected: FAIL — модуль `./dayLogic` не найден.

- [ ] **Step 2: Реализовать `src/domain/dayLogic.ts`**

```ts
import { GoalDef, GoalProgress, Task, WorkoutFacts, WorkoutFactItem, WorkoutReminder } from './model';
import { addDays, dayOfWeekISO, formatLocalDate } from './dateUtils';

export const round4 = (n: number): number => Math.round(n * 10000) / 10000;
const byIdCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const normTitle = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export function visibleTasks(tasks: Task[], date: string): Task[] {
  return tasks
    .filter((t) => t.deletedAt == null && t.date === date)
    .sort((a, b) => a.createdAt - b.createdAt || byIdCode(a.id, b.id));
}

export function activeGoalsForDate(goalDefs: GoalDef[], date: string): GoalDef[] {
  return goalDefs
    .filter((g) => {
      const from = formatLocalDate(g.createdAt) <= date;
      const alive = g.deletedAt == null || formatLocalDate(g.deletedAt) > date;
      return from && alive && g.activeWeekdays.includes(dayOfWeekISO(date));
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt || byIdCode(a.id, b.id));
}

export function goalRecordFor(progress: GoalProgress[], goalId: string, date: string): GoalProgress | undefined {
  let best: GoalProgress | undefined;
  for (const p of progress) {
    if (p.goalId !== goalId || p.date !== date) continue;
    if (!best || p.updatedAt > best.updatedAt || (p.updatedAt === best.updatedAt && byIdCode(p.id, best.id) > 0)) best = p;
  }
  return best;
}

export function getGoalValue(progress: GoalProgress[], goalId: string, date: string): number {
  const rec = goalRecordFor(progress, goalId, date);
  return rec && rec.deletedAt == null ? rec.value : 0;
}

export function isGoalDone(def: GoalDef, value: number): boolean {
  return value >= def.target - 1e-9;
}

export function upsertGoalProgress(
  progress: GoalProgress[], goalId: string, date: string, value: number, updatedAt: number, makeId: () => string
): GoalProgress[] {
  const rec = goalRecordFor(progress, goalId, date);
  if (rec) {
    return progress.map((p) => (p.id === rec.id ? { ...p, value, updatedAt, deletedAt: null } : p));
  }
  return [...progress, { id: makeId(), goalId, date, value, createdAt: updatedAt, updatedAt, deletedAt: null }];
}

export function stepGoalProgress(
  progress: GoalProgress[], goalId: string, date: string, delta: number, updatedAt: number, makeId: () => string
): GoalProgress[] {
  const next = Math.max(0, round4(getGoalValue(progress, goalId, date) + delta));
  return upsertGoalProgress(progress, goalId, date, next, updatedAt, makeId);
}

export function workoutsOnDate(facts: WorkoutFacts | null, date: string): WorkoutFactItem[] {
  if (!facts) return [];
  return facts.recentWorkouts
    .filter((w) => w.date === date)
    .sort((a, b) => ((a.finishedAt ?? '') < (b.finishedAt ?? '') ? -1 : (a.finishedAt ?? '') > (b.finishedAt ?? '') ? 1 : 0));
}

export function workoutReminderForDate(facts: WorkoutFacts | null, date: string, nowMinutes?: number): WorkoutReminder | null {
  if (!facts) return null;
  const list = facts.reminders.filter((r) => r.enabled && r.dayOfWeek === dayOfWeekISO(date));
  if (list.length === 0) return null;
  const sorted = [...list].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  if (nowMinutes !== undefined) {
    const upcoming = sorted.filter((r) => r.hour * 60 + r.minute >= nowMinutes);
    if (upcoming.length > 0) return upcoming[0];
  }
  return sorted[0];
}

export function hasWorkoutItem(facts: WorkoutFacts | null, date: string): boolean {
  if (!facts) return false;
  return facts.reminders.some((r) => r.enabled && r.dayOfWeek === dayOfWeekISO(date));
}

export function dayProgress(
  goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], date: string, facts: WorkoutFacts | null
): { total: number; done: number; percent: number } {
  const vTasks = visibleTasks(tasks, date);
  const vGoals = activeGoalsForDate(goalDefs, date);
  const factDone = workoutsOnDate(facts, date).length > 0;
  const hasW = hasWorkoutItem(facts, date) || factDone;
  const total = vTasks.length + vGoals.length + (hasW ? 1 : 0);
  const done = vTasks.filter((t) => t.done).length + vGoals.filter((g) => isGoalDone(g, getGoalValue(goalProgress, g.id, date))).length + (factDone ? 1 : 0);
  const percent = total === 0 ? 0 : Math.round((100 * done) / total);
  return { total, done, percent };
}

export function carryOverUnfinished(
  tasks: Task[], fromDate: string, nowStamp: number
): { tasks: Task[]; moved: number; skippedDuplicates: number } {
  const targetDate = addDays(fromDate, 1);
  const namesOnTarget = new Set<string>();
  for (const t of tasks) {
    if (t.deletedAt == null && t.date === targetDate) namesOnTarget.add(normTitle(t.title));
  }
  const candidates = visibleTasks(tasks, fromDate).filter((t) => !t.done);
  const moveIds = new Set<string>();
  let skippedDuplicates = 0;
  for (const t of candidates) {
    const key = normTitle(t.title);
    if (namesOnTarget.has(key)) {
      skippedDuplicates++;
    } else {
      namesOnTarget.add(key);
      moveIds.add(t.id);
    }
  }
  if (moveIds.size === 0) return { tasks, moved: 0, skippedDuplicates };
  const next = tasks.map((t) => (moveIds.has(t.id) ? { ...t, date: targetDate, updatedAt: nowStamp } : t));
  return { tasks: next, moved: moveIds.size, skippedDuplicates };
}
```

- [ ] **Step 3: Запустить тесты и typecheck**

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/domain/dayLogic.test.ts && npm run typecheck`
Expected: все тесты `dayLogic.test.ts` PASS, typecheck чистый. Предлагаемый коммит-текст: `feat(domain): implement day visibility, goal progress, workout item and carry-over logic`.

---

### Task 4: Детерминированное слияние (`merge.ts`) и статистика (`stats.ts`)

**Files:**
- Create: `src/domain/merge.ts`, `src/domain/stats.ts`
- Test: `src/domain/merge.test.ts`, `src/domain/stats.test.ts`

**Interfaces:**
- Consumes: `model.ts`, `dayLogic.ts` (`dayProgress`, `getGoalValue`), `dateUtils.ts` (`addDays`, `mondayOfWeek`).
- Produces:
  - `src/domain/merge.ts`:
    - `canonicalJson(v: unknown): string` — JSON с рекурсивной сортировкой ключей объектов (массивы сохраняют порядок).
    - `compareVersions(a: { updatedAt: number }, b: { updatedAt: number }): number` — по `updatedAt`, затем по `canonicalJson` записи (кодовое сравнение строк).
    - `mergePlannerData(local: PlannerData, remote: PlannerData): PlannerData` — `goalDefs` и `tasks` по `id` победителем `compareVersions`; `goalProgress` сначала по `id` победителем `compareVersions`, затем выжившие группируются по паре `(goalId, date)` победителем `compareVersions` (ровно одна запись на `(goalId, date)`!). Массивы в результате отсортированы по `id` кодовым сравнением. Поля `exportedAt = Math.max(local.exportedAt, remote.exportedAt)`, `originDeviceId` — у записи с большим `exportedAt` (при равенстве — `local.originDeviceId`).
    - `canonicalDataJson(d: PlannerData): string` — `canonicalJson` объекта только из `{ schemaVersion: 1, goalDefs, goalProgress, tasks }` с массивами, предварительно отсортированными по `id`.
    - `isMergedInto(subset: PlannerData, superset: PlannerData): boolean` — `canonicalDataJson(mergePlannerData(subset, superset)) === canonicalDataJson(superset)`.
    - `pruneTombstones(data: PlannerData, now: number, maxAgeMs = 60 * 24 * 3600 * 1000): PlannerData` — удаляет записи с `deletedAt != null && now - deletedAt > maxAgeMs`.
  - `src/domain/stats.ts`:
    - `weekStrip(goalDefs, tasks, goalProgress, selectedDate, today, facts): { date: string; percent: number; showPercent: boolean }[]` — 7 дат недели (Пн–Вс) недели `selectedDate`; `percent` из `dayProgress`; `showPercent = d <= today || d === selectedDate`.
    - `currentStreak(goalDefs, tasks, goalProgress, today, facts, threshold = 70): number` — если сегодня `total > 0 && percent >= threshold` — старт с `today`, иначе старт с `addDays(today, -1)`; подряд назад пока `total > 0 && percent >= threshold`, максимум 3650 итераций.
    - `heatmapData(goalDefs, tasks, goalProgress, today, facts): { date: string; percent: number; level: 0 | 1 | 2 | 3 | 4 }[]` — ровно 28 элементов в порядке «столбец за столбцом» (от понедельника недели `addDays(today, -21)` по 7 дней). `level`: `d > today || percent === 0` → `0`; `1..39` → `1`; `40..69` → `2`; `70..89` → `3`; `90..100` → `4`.
    - `goalSeries28(goalProgress: GoalProgress[], goalId: string, today: string): { date: string; value: number }[]` — последние 28 дней (`addDays(today, -27)` .. `today`) с `getGoalValue`.

- [ ] **Step 1: Написать тесты `merge.test.ts` и `stats.test.ts`**

`src/domain/merge.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { PlannerData, GoalDef, Task } from './model';
import { canonicalJson, mergePlannerData, canonicalDataJson, isMergedInto, pruneTombstones } from './merge';

const baseTime = new Date('2026-12-20T12:00:00').getTime();

function makeTask(p: Partial<Task> = {}): Task {
  return { id: 't1', date: '2026-12-30', title: 'A', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 100, deletedAt: null, ...p };
}
function wrap(tasks: Task[], goals: GoalDef[] = [], progress: PlannerData['goalProgress'] = []): PlannerData {
  return { schemaVersion: 1, exportedAt: 1, originDeviceId: 'd', goalDefs: goals, goalProgress: progress, tasks };
}

describe('mergePlannerData', () => {
  it('коммутативен и идемпотентен в каноническом виде (разный порядок ключей и массивов не влияет)', () => {
    const a = wrap([makeTask({ id: 'b', updatedAt: 100 }), makeTask({ id: 'a', updatedAt: 200, title: 'x' })]);
    const b = wrap([{ title: 'y', id: 'a', updatedAt: 200, done: false, date: '2026-12-30', timeLabel: '', doneAt: null, createdAt: 1, deletedAt: null }]);
    expect(canonicalDataJson(mergePlannerData(a, b))).toBe(canonicalDataJson(mergePlannerData(b, a)));
    expect(canonicalDataJson(mergePlannerData(a, a))).toBe(canonicalDataJson(a));
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
  });

  it('LWW по updatedAt и детерминированный tie-break при равном updatedAt', () => {
    const older = makeTask({ id: 't1', updatedAt: 100, title: 'старая' });
    const newer = makeTask({ id: 't1', updatedAt: 150, title: 'новая' });
    expect(mergePlannerData(wrap([older]), wrap([newer])).tasks[0].title).toBe('новая');
    const tieA = makeTask({ id: 't1', updatedAt: 150, title: 'ААА' });
    const tieB = makeTask({ id: 't1', updatedAt: 150, title: 'ЯЯЯ' });
    expect(mergePlannerData(wrap([tieA]), wrap([tieB])).tasks[0]).toEqual(mergePlannerData(wrap([tieB]), wrap([tieA])).tasks[0]);
  });

  it('tombstone позже правки удаляет, старый tombstone не перекрывает новую правку', () => {
    expect(mergePlannerData(wrap([makeTask({ id: 't1', updatedAt: 100 })]), wrap([makeTask({ id: 't1', updatedAt: 200, deletedAt: 200 })])).tasks[0].deletedAt).toBe(200);
    expect(mergePlannerData(wrap([makeTask({ id: 't1', updatedAt: 50, deletedAt: 50 })]), wrap([makeTask({ id: 't1', updatedAt: 300, deletedAt: null })])).tasks[0].deletedAt).toBeNull();
  });

  it('goalProgress оставляет ровно одну запись на (goalId, date) при коллизии разных id', () => {
    const p1 = { id: 'pA', goalId: 'g1', date: '2026-12-30', value: 5, createdAt: 1, updatedAt: 100, deletedAt: null };
    const p2 = { id: 'pB', goalId: 'g1', date: '2026-12-30', value: 9, createdAt: 1, updatedAt: 120, deletedAt: null };
    const m = mergePlannerData({ ...wrap([]), goalProgress: [p1] }, { ...wrap([]), goalProgress: [p2] });
    expect(m.goalProgress).toHaveLength(1);
    expect(m.goalProgress[0].value).toBe(9);
    expect(m.goalProgress[0].id).toBe('pB');
  });

  it('isMergedInto: true только когда superset покрывает subset', () => {
    const base = wrap([makeTask({ id: 't1', updatedAt: 100 })]);
    const updated = wrap([makeTask({ id: 't1', updatedAt: 200, done: true }), makeTask({ id: 't2', updatedAt: 10 })]);
    expect(isMergedInto(base, updated)).toBe(true);
    expect(isMergedInto(updated, base)).toBe(false);
    expect(isMergedInto(updated, updated)).toBe(true);
  });

  it('pruneTombstones удаляет только tombstones старше 60 дней', () => {
    const now = baseTime + 70 * 24 * 3600 * 1000;
    const oldDel = makeTask({ id: 'old', deletedAt: now - 61 * 24 * 3600 * 1000, updatedAt: now - 61 * 24 * 3600 * 1000 });
    const freshDel = makeTask({ id: 'fresh', deletedAt: now - 10 * 24 * 3600 * 1000, updatedAt: now });
    const live = makeTask({ id: 'live', deletedAt: null });
    const pruned = pruneTombstones(wrap([oldDel, freshDel, live]), now);
    expect(pruned.tasks.map((t) => t.id).sort()).toEqual(['fresh', 'live']);
  });
});
```

`src/domain/stats.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { GoalDef, GoalProgress } from './model';
import { weekStrip, currentStreak, heatmapData, goalSeries28 } from './stats';

const localMs = (date: string) => new Date(`${date}T09:00:00`).getTime();
const goal = (p: Partial<GoalDef> = {}): GoalDef => ({
  id: 'g1', title: 'Чтение', unit: 'мин', target: 10, step: 5, activeWeekdays: [1, 2, 3, 4, 5, 6, 7],
  colorTag: 'blue', sortOrder: 0, createdAt: localMs('2026-11-01'), updatedAt: 1, deletedAt: null, ...p
});
const gp = (date: string, value: number): GoalProgress => ({
  id: `p-${date}-${value}`, goalId: 'g1', date, value, createdAt: 1, updatedAt: 1, deletedAt: null
});

describe('stats', () => {
  it('weekStrip показывает процент для прошлых/сегодня и скрывает для будущих (кроме выбранной)', () => {
    const cells = weekStrip([goal()], [], [gp('2026-12-28', 10)], '2026-12-30', '2026-12-30', null);
    expect(cells).toHaveLength(7);
    expect(cells[0]).toMatchObject({ date: '2026-12-28', percent: 100, showPercent: true });
    expect(cells[2]).toMatchObject({ date: '2026-12-30', percent: 0, showPercent: true });
    expect(cells[3].showPercent).toBe(false);
  });

  it('currentStreak: порог 70%, незавершённое сегодня не рвёт серию', () => {
    const goals = [goal()];
    const progress = [gp('2026-12-27', 10), gp('2026-12-28', 10), gp('2026-12-29', 10), gp('2026-12-30', 0)];
    expect(currentStreak(goals, [], progress, '2026-12-30', null)).toBe(3);
    const progress4 = [...progress, gp('2026-12-26', 10), gp('2026-12-25', 10)];
    expect(currentStreak(goals, [], progress4, '2026-12-30', null)).toBe(5);
  });

  it('heatmapData возвращает 28 ячеек с правильными порогами level и будущими серыми', () => {
    const today = '2026-12-30';
    const cells = heatmapData([goal()], [], [gp(today, 9), gp('2026-12-28', 5)], today, null);
    expect(cells).toHaveLength(28);
    const byDate = Object.fromEntries(cells.map((c) => [c.date, c]));
    expect(cells[0].date).toBe('2026-12-07');
    expect(byDate['2026-12-28'].level).toBe(2);
    expect(byDate['2026-12-30'].level).toBe(4);
    expect(byDate['2026-12-31'].level).toBe(0);
  });

  it('goalSeries28 возвращает 28 точек с последней датой today', () => {
    const s = goalSeries28([gp('2026-12-30', 7)], 'g1', '2026-12-30');
    expect(s).toHaveLength(28);
    expect(s[0].date).toBe('2026-12-03');
    expect(s[27]).toEqual({ date: '2026-12-30', value: 7 });
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/domain/merge.test.ts src/domain/stats.test.ts`
Expected: FAIL — модули не найдены.

- [ ] **Step 2: Реализовать `merge.ts` и `stats.ts`**

`src/domain/merge.ts`:
```ts
import { PlannerData, GoalDef, GoalProgress, Task } from './model';

const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  const obj = v as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort(cmpStr);
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

export function compareVersions(a: { updatedAt: number }, b: { updatedAt: number }): number {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt - b.updatedAt;
  return cmpStr(canonicalJson(a), canonicalJson(b));
}

function pickById<T extends { id: string; updatedAt: number }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const it of items) {
    const prev = map.get(it.id);
    if (!prev || compareVersions(it, prev) > 0) map.set(it.id, it);
  }
  return [...map.values()].sort((a, b) => cmpStr(a.id, b.id));
}

export function mergePlannerData(local: PlannerData, remote: PlannerData): PlannerData {
  const goalDefs = pickById<GoalDef>([...local.goalDefs, ...remote.goalDefs]);
  const tasks = pickById<Task>([...local.tasks, ...remote.tasks]);

  const byIdSurvivors = pickById<GoalProgress>([...local.goalProgress, ...remote.goalProgress]);
  const byPair = new Map<string, GoalProgress>();
  for (const p of byIdSurvivors) {
    const key = `${p.goalId}\u0000${p.date}`;
    const prev = byPair.get(key);
    if (!prev || compareVersions(p, prev) > 0) byPair.set(key, p);
  }
  const goalProgress = [...byPair.values()].sort((a, b) => cmpStr(a.id, b.id));

  return {
    schemaVersion: 1,
    exportedAt: Math.max(local.exportedAt, remote.exportedAt),
    originDeviceId: local.exportedAt >= remote.exportedAt ? local.originDeviceId : remote.originDeviceId,
    goalDefs,
    goalProgress,
    tasks
  };
}

export function canonicalDataJson(d: PlannerData): string {
  return canonicalJson({
    schemaVersion: 1,
    goalDefs: [...d.goalDefs].sort((a, b) => cmpStr(a.id, b.id)),
    goalProgress: [...d.goalProgress].sort((a, b) => cmpStr(a.id, b.id)),
    tasks: [...d.tasks].sort((a, b) => cmpStr(a.id, b.id))
  });
}

export function isMergedInto(subset: PlannerData, superset: PlannerData): boolean {
  return canonicalDataJson(mergePlannerData(subset, superset)) === canonicalDataJson(superset);
}

export function pruneTombstones(data: PlannerData, now: number, maxAgeMs = 60 * 24 * 3600 * 1000): PlannerData {
  const keep = (r: { deletedAt: number | null }) => r.deletedAt == null || now - r.deletedAt <= maxAgeMs;
  return {
    ...data,
    goalDefs: data.goalDefs.filter(keep),
    goalProgress: data.goalProgress.filter(keep),
    tasks: data.tasks.filter(keep)
  };
}
```

`src/domain/stats.ts`:
```ts
import { GoalDef, GoalProgress, Task, WorkoutFacts } from './model';
import { addDays, mondayOfWeek } from './dateUtils';
import { dayProgress, getGoalValue } from './dayLogic';

export function weekStrip(
  goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], selectedDate: string, today: string, facts: WorkoutFacts | null
): { date: string; percent: number; showPercent: boolean }[] {
  const mon = mondayOfWeek(selectedDate);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(mon, i);
    const p = dayProgress(goalDefs, tasks, goalProgress, d, facts).percent;
    return { date: d, percent: p, showPercent: d <= today || d === selectedDate };
  });
}

export function currentStreak(
  goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], today: string, facts: WorkoutFacts | null, threshold = 70
): number {
  const ok = (date: string) => {
    const p = dayProgress(goalDefs, tasks, goalProgress, date, facts);
    return p.total > 0 && p.percent >= threshold;
  };
  let cursor = ok(today) ? today : addDays(today, -1);
  let count = 0;
  while (count < 3650 && ok(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function heatmapData(
  goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], today: string, facts: WorkoutFacts | null
): { date: string; percent: number; level: 0 | 1 | 2 | 3 | 4 }[] {
  const startMonday = mondayOfWeek(addDays(today, -21));
  const out: { date: string; percent: number; level: 0 | 1 | 2 | 3 | 4 }[] = [];
  for (let i = 0; i < 28; i++) {
    const d = addDays(startMonday, i);
    const percent = dayProgress(goalDefs, tasks, goalProgress, d, facts).percent;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (d <= today && percent > 0) {
      if (percent < 40) level = 1;
      else if (percent < 70) level = 2;
      else if (percent < 90) level = 3;
      else level = 4;
    }
    out.push({ date: d, percent, level });
  }
  return out;
}

export function goalSeries28(goalProgress: GoalProgress[], goalId: string, today: string): { date: string; value: number }[] {
  return Array.from({ length: 28 }, (_, i) => {
    const date = addDays(today, -27 + i);
    return { date, value: getGoalValue(goalProgress, goalId, date) };
  });
}
```

- [ ] **Step 3: Запустить тесты и typecheck**

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/domain && npm run typecheck`
Expected: все тесты домена зелёные. Предлагаемый коммит-текст: `feat(domain): add deterministic LWW merge, tombstone pruning and stats`.

---

### Task 5: Локальное хранилище (`localStore.ts`) и восстановление из бэкапа (`backup.ts`)

**Files:**
- Create: `src/storage/localStore.ts`, `src/domain/backup.ts`
- Test: `src/storage/localStore.test.ts`, `src/domain/backup.test.ts`

**Interfaces:**
- Consumes: `model.ts` (`PlannerData`, `BaseRecord`, `parsePlannerData`, `emptyPlannerData`, `WorkoutFacts`, `parseWorkoutFacts`), `merge.ts` (`mergePlannerData`).
- Produces:
  - `STORAGE_KEYS` (константы): `data = 'dayplanner.data.v1'`, `meta = 'dayplanner.syncMeta.v1'`, `auth = 'dayplanner.auth.v1'`, `facts = 'dayplanner.workoutFacts.v1'`, `factsTag = 'dayplanner.workoutFacts.tag'`, `deviceId = 'dayplanner.deviceId'`.
  - Типы: `SyncMeta { pendingChanges: boolean; lastSyncedAt: number | null; changeCounter: number }`, `AuthConfig { clientId: string; token: string }`, `LocalStore = ReturnType<typeof createLocalStore>`.
  - `createLocalStore(storage: Storage, now: () => number = () => Date.now(), makeUuid: () => string = () => crypto.randomUUID())`:
    - `loadData(): { data: PlannerData; corrupted: boolean }` — пустой ключ → `{ data: emptyPlannerData(), corrupted: false }`; при ошибке `JSON.parse`/`parsePlannerData` сохраняет сырую строку в новый ключ `dayplanner.corrupted.<now()>` (исходный ключ `data` НЕ перезаписывает!) и возвращает `{ data: emptyPlannerData(), corrupted: true }`.
    - `saveLocalData(data: PlannerData, opts: { markDirty: boolean }): void` — пишет `JSON.stringify(data)` в `data`; при `opts.markDirty === true` дополнительно в `meta` ставит `pendingChanges = true` и увеличивает `changeCounter` на 1. При `markDirty === false` `meta` не меняет.
    - `loadMeta(): SyncMeta` (дефолт `{ pendingChanges: false, lastSyncedAt: null, changeCounter: 0 }`, при битом JSON — дефолт), `saveMeta(meta: SyncMeta): void`.
    - `getDeviceId(): string` — читает ключ `deviceId` или генерирует `makeUuid()` и сохраняет.
    - `loadAuth(): AuthConfig | null`, `saveAuth(auth: AuthConfig): void`, `clearAuth(): void`.
    - `saveFactsCache(facts: WorkoutFacts | null, tag: string): void`, `loadFactsCache(): { facts: WorkoutFacts | null; tag: string }` (при `facts === null` удаляет ключ данных и пишет `tag`; валидирует кэш через `parseWorkoutFacts`).
    - `saveBackupBeforeRestore(data: PlannerData): string` — пишет JSON под ключом `dayplanner.beforeRestore.<now()>` и возвращает ключ.
  - `src/domain/backup.ts`:
    - `applyBackupMerge(local: PlannerData, backup: PlannerData): PlannerData` — `mergePlannerData(local, backup)`.
    - `applyBackupReplace(local: PlannerData, remote: PlannerData, backup: PlannerData, stamp: number): PlannerData`:
      1. `existing = mergePlannerData(local, remote)`;
      2. `backupIds` — все `id` из всех трёх коллекций `backup`;
      3. записям `existing` с `id` вне `backupIds` ставится `deletedAt: stamp, updatedAt: stamp`;
      4. всем записям `backup` ставится `updatedAt: stamp` (поле `deletedAt` бэкапа сохраняется как есть);
      5. возвращается `mergePlannerData(existingStamped, stampedBackup)`.

- [ ] **Step 1: Написать тесты `localStore.test.ts` и `backup.test.ts`**

`src/storage/localStore.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { createLocalStore, STORAGE_KEYS } from './localStore';
import { emptyPlannerData, Task } from '../domain/model';

const task: Task = { id: 't1', date: '2026-12-30', title: 'A', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 10, deletedAt: null };

describe('createLocalStore', () => {
  it('пустое хранилище даёт пустые данные, чистый meta и стабильный deviceId', () => {
    let uuidN = 0;
    const s = createLocalStore(window.localStorage, () => 1000, () => `uuid-${++uuidN}`);
    expect(s.loadData()).toEqual({ data: emptyPlannerData(), corrupted: false });
    expect(s.loadMeta()).toEqual({ pendingChanges: false, lastSyncedAt: null, changeCounter: 0 });
    expect(s.getDeviceId()).toBe('uuid-1');
    expect(s.getDeviceId()).toBe('uuid-1');
  });

  it('saveLocalData(markDirty: true) поднимает changeCounter и pendingChanges, markDirty:false не трогает meta', () => {
    const s = createLocalStore(window.localStorage);
    s.saveLocalData({ ...emptyPlannerData(), tasks: [task] }, { markDirty: true });
    expect(s.loadMeta().pendingChanges).toBe(true);
    expect(s.loadMeta().changeCounter).toBe(1);

    s.saveMeta({ pendingChanges: false, lastSyncedAt: 50, changeCounter: 1 });
    s.saveLocalData({ ...emptyPlannerData(), tasks: [task] }, { markDirty: false });
    expect(s.loadMeta()).toEqual({ pendingChanges: false, lastSyncedAt: 50, changeCounter: 1 });
    expect(s.loadData().data.tasks).toHaveLength(1);
  });

  it('битый JSON в localStorage не затирается, а копируется в ключ corrupted и возвращает пустые данные', () => {
    window.localStorage.setItem(STORAGE_KEYS.data, '{broken json');
    const s = createLocalStore(window.localStorage, () => 777);
    const loaded = s.loadData();
    expect(loaded.corrupted).toBe(true);
    expect(loaded.data.tasks).toHaveLength(0);
    expect(window.localStorage.getItem(STORAGE_KEYS.data)).toBe('{broken json');
    expect(window.localStorage.getItem('dayplanner.corrupted.777')).toBe('{broken json');
  });

  it('auth сохраняется отдельно от данных, токен не попадает в ключ data, clearAuth удаляет его', () => {
    const s = createLocalStore(window.localStorage);
    s.saveAuth({ clientId: 'cid', token: 'tok-secret' });
    expect(s.loadAuth()).toEqual({ clientId: 'cid', token: 'tok-secret' });
    expect(window.localStorage.getItem(STORAGE_KEYS.data) ?? '').not.toContain('tok-secret');
    s.clearAuth();
    expect(s.loadAuth()).toBeNull();
  });

  it('кэш workout-facts хранит tag для проверки изменений и null для очистки', () => {
    const s = createLocalStore(window.localStorage);
    expect(s.loadFactsCache()).toEqual({ facts: null, tag: '' });
    s.saveFactsCache({ format: 'WorkoutFacts', version: 1, exportedAt: 'x', reminders: [], recentWorkouts: [] }, 'tag1');
    expect(s.loadFactsCache().tag).toBe('tag1');
    s.saveFactsCache(null, '');
    expect(s.loadFactsCache()).toEqual({ facts: null, tag: '' });
  });
});
```

`src/domain/backup.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { PlannerData, Task } from './model';
import { applyBackupMerge, applyBackupReplace } from './backup';
import { mergePlannerData } from './merge';

const t = (id: string, upd: number, title = id): Task => ({
  id, date: '2026-12-30', title, timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: upd, deletedAt: null
});
const wrap = (tasks: Task[]): PlannerData => ({ schemaVersion: 1, exportedAt: 0, originDeviceId: '', goalDefs: [], goalProgress: [], tasks });

describe('backup restore', () => {
  it('merge объединяет без удаления существующих записей (LWW)', () => {
    const local = wrap([t('keep', 10), t('both', 20, 'local-new')]);
    const backup = wrap([t('both', 5, 'backup-old'), t('fromBackup', 3)]);
    const res = applyBackupMerge(local, backup);
    expect(res.tasks.map((x) => x.id).sort()).toEqual(['both', 'fromBackup', 'keep']);
    expect(res.tasks.find((x) => x.id === 'both')!.title).toBe('local-new');
  });

  it('replace ставит tombstones всем записям вне бэкапа, и второе устройство не возвращает их при merge', () => {
    const local = wrap([t('keep', 10), t('extraLocal', 10)]);
    const remote = wrap([t('keep', 20, 'remoteTitle'), t('extraRemote', 30), t('keepOldTask', 40, 'Должна умереть')]);
    const backup = wrap([t('keep', 1, 'Версия из бэкапа')]);
    const stamp = 99999;

    const replaced = applyBackupReplace(local, remote, backup, stamp);
    const keep = replaced.tasks.find((x) => x.id === 'keep')!;
    expect(keep.title).toBe('Версия из бэкапа');
    expect(keep.updatedAt).toBe(stamp);
    for (const id of ['extraLocal', 'extraRemote', 'keepOldTask']) {
      expect(replaced.tasks.find((x) => x.id === id)!.deletedAt).toBe(stamp);
    }

    const secondDeviceLocal = wrap([t('extraRemote', 30), t('keepOldTask', 40), t('brandNewOnSecond', 50)]);
    const mergedAgain = mergePlannerData(secondDeviceLocal, replaced);
    expect(mergedAgain.tasks.find((x) => x.id === 'extraRemote')!.deletedAt).toBe(stamp);
    expect(mergedAgain.tasks.find((x) => x.id === 'keepOldTask')!.deletedAt).toBe(stamp);
    expect(mergedAgain.tasks.find((x) => x.id === 'keep')!.title).toBe('Версия из бэкапа');
    expect(mergedAgain.tasks.find((x) => x.id === 'brandNewOnSecond')).toBeDefined();
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/storage/localStore.test.ts src/domain/backup.test.ts`
Expected: FAIL — модулей нет.

- [ ] **Step 2: Реализовать `localStore.ts` и `backup.ts`**

`src/storage/localStore.ts`:
```ts
import { PlannerData, WorkoutFacts, emptyPlannerData, parsePlannerData, parseWorkoutFacts } from '../domain/model';

export const STORAGE_KEYS = {
  data: 'dayplanner.data.v1',
  meta: 'dayplanner.syncMeta.v1',
  auth: 'dayplanner.auth.v1',
  facts: 'dayplanner.workoutFacts.v1',
  factsTag: 'dayplanner.workoutFacts.tag',
  deviceId: 'dayplanner.deviceId'
} as const;

export interface SyncMeta { pendingChanges: boolean; lastSyncedAt: number | null; changeCounter: number; }
export interface AuthConfig { clientId: string; token: string; }

export function createLocalStore(storage: Storage, now: () => number = () => Date.now(), makeUuid: () => string = () => crypto.randomUUID()) {
  const defaultMeta = (): SyncMeta => ({ pendingChanges: false, lastSyncedAt: null, changeCounter: 0 });

  function loadMeta(): SyncMeta {
    const raw = storage.getItem(STORAGE_KEYS.meta);
    if (!raw) return defaultMeta();
    try {
      const o = JSON.parse(raw);
      return {
        pendingChanges: Boolean(o?.pendingChanges),
        lastSyncedAt: typeof o?.lastSyncedAt === 'number' ? o.lastSyncedAt : null,
        changeCounter: typeof o?.changeCounter === 'number' ? o.changeCounter : 0
      };
    } catch {
      return defaultMeta();
    }
  }
  function saveMeta(meta: SyncMeta): void {
    storage.setItem(STORAGE_KEYS.meta, JSON.stringify(meta));
  }

  return {
    loadData(): { data: PlannerData; corrupted: boolean } {
      const raw = storage.getItem(STORAGE_KEYS.data);
      if (!raw) return { data: emptyPlannerData(), corrupted: false };
      try {
        return { data: parsePlannerData(JSON.parse(raw)), corrupted: false };
      } catch {
        try {
          storage.setItem(`dayplanner.corrupted.${now()}`, raw);
        } catch { /* не перезаписываем исходный ключ */ }
        return { data: emptyPlannerData(), corrupted: true };
      }
    },
    saveLocalData(data: PlannerData, opts: { markDirty: boolean }): void {
      storage.setItem(STORAGE_KEYS.data, JSON.stringify(data));
      if (opts.markDirty) {
        const meta = loadMeta();
        saveMeta({ ...meta, pendingChanges: true, changeCounter: meta.changeCounter + 1 });
      }
    },
    loadMeta,
    saveMeta,
    getDeviceId(): string {
      const existing = storage.getItem(STORAGE_KEYS.deviceId);
      if (existing) return existing;
      const id = makeUuid();
      storage.setItem(STORAGE_KEYS.deviceId, id);
      return id;
    },
    loadAuth(): AuthConfig | null {
      const raw = storage.getItem(STORAGE_KEYS.auth);
      if (!raw) return null;
      try {
        const o = JSON.parse(raw);
        if (typeof o?.clientId === 'string' && typeof o?.token === 'string') return { clientId: o.clientId, token: o.token };
      } catch { /* fallthrough */ }
      return null;
    },
    saveAuth(auth: AuthConfig): void {
      storage.setItem(STORAGE_KEYS.auth, JSON.stringify({ clientId: auth.clientId, token: auth.token }));
    },
    clearAuth(): void {
      storage.removeItem(STORAGE_KEYS.auth);
    },
    saveFactsCache(facts: WorkoutFacts | null, tag: string): void {
      if (!facts) {
        storage.removeItem(STORAGE_KEYS.facts);
        storage.setItem(STORAGE_KEYS.factsTag, tag);
        return;
      }
      storage.setItem(STORAGE_KEYS.facts, JSON.stringify(facts));
      storage.setItem(STORAGE_KEYS.factsTag, tag);
    },
    loadFactsCache(): { facts: WorkoutFacts | null; tag: string } {
      const raw = storage.getItem(STORAGE_KEYS.facts);
      const tag = storage.getItem(STORAGE_KEYS.factsTag) ?? '';
      if (!raw) return { facts: null, tag };
      try {
        return { facts: parseWorkoutFacts(JSON.parse(raw)), tag };
      } catch {
        return { facts: null, tag };
      }
    },
    saveBackupBeforeRestore(data: PlannerData): string {
      const key = `dayplanner.beforeRestore.${now()}`;
      storage.setItem(key, JSON.stringify(data));
      return key;
    }
  };
}

export type LocalStore = ReturnType<typeof createLocalStore>;
```

`src/domain/backup.ts`:
```ts
import { PlannerData, BaseRecord } from './model';
import { mergePlannerData } from './merge';

export function applyBackupMerge(local: PlannerData, backup: PlannerData): PlannerData {
  return mergePlannerData(local, backup);
}

export function applyBackupReplace(local: PlannerData, remote: PlannerData, backup: PlannerData, stamp: number): PlannerData {
  const existing = mergePlannerData(local, remote);
  const backupIds = new Set<string>([
    ...backup.goalDefs.map((r) => r.id),
    ...backup.goalProgress.map((r) => r.id),
    ...backup.tasks.map((r) => r.id)
  ]);
  const tombstoneIfMissing = <T extends BaseRecord>(r: T): T =>
    backupIds.has(r.id) ? r : { ...r, deletedAt: stamp, updatedAt: stamp };
  const existingStamped: PlannerData = {
    ...existing,
    goalDefs: existing.goalDefs.map(tombstoneIfMissing),
    goalProgress: existing.goalProgress.map(tombstoneIfMissing),
    tasks: existing.tasks.map(tombstoneIfMissing)
  };
  const stampList = <T extends BaseRecord>(r: T): T => ({ ...r, updatedAt: stamp });
  const stampedBackup: PlannerData = {
    ...backup,
    goalDefs: backup.goalDefs.map(stampList),
    goalProgress: backup.goalProgress.map(stampList),
    tasks: backup.tasks.map(stampList)
  };
  return mergePlannerData(existingStamped, stampedBackup);
}
```

- [ ] **Step 3: Запустить тесты и typecheck**

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/storage src/domain/backup.test.ts && npm run typecheck`
Expected: все новые тесты PASS. Предлагаемый коммит-текст: `feat(storage): add versioned localStorage adapter and backup restore strategies`.

---

### Task 6: OAuth-токен (`tokenParser.ts`) и клиент Яндекс.Диска (`yandexDisk.ts`)

**Files:**
- Create: `src/sync/tokenParser.ts`, `src/sync/yandexDisk.ts`
- Test: `src/sync/tokenParser.test.ts`, `src/sync/yandexDisk.test.ts`

**Interfaces:**
- Consumes: стандартный `fetch`/`Response` (через инъекцию `FetchLike` для тестов).
- Produces:
  - `src/sync/tokenParser.ts`:
    - `extractAccessToken(input: string): string` — если в строке есть `access_token=` — извлекает значение до следующего `&` (или конца строки), пытается `decodeURIComponent` (при ошибке берёт сырое значение), возвращает `.trim()`. Иначе возвращает `input.trim()`.
    - `buildAuthUrl(clientId: string): string` — `'https://oauth.yandex.ru/authorize?response_type=token&client_id=' + encodeURIComponent(clientId.trim()) + '&redirect_uri=' + encodeURIComponent('https://oauth.yandex.ru/verification_code')`.
  - `src/sync/yandexDisk.ts`:
    - тип `FetchLike = (input: string, init?: RequestInit) => Promise<Response>`
    - тип `DiskErrorKind = 'unauthorized' | 'forbidden' | 'quota' | 'notFound' | 'network' | 'timeout' | 'http' | 'invalidData'`
    - класс `DiskApiError extends Error` с публичными полями `status: number`, `kind: DiskErrorKind`, `code?: string`
    - интерфейсы `DiskMetadata { exists: boolean; md5?: string; modified?: string }`, `ReadFileResult { exists: boolean; data: unknown | null }`, `WriteResult { confirmed: boolean; remoteData: unknown | null }`, интерфейс `DiskClient`:
      ```ts
      export interface DiskClient {
        verifyToken(): Promise<void>;
        getMetadata(path: string): Promise<DiskMetadata>;
        readFileJson(path: string): Promise<ReadFileResult>;
        writeFileJson(path: string, data: unknown, opts?: { confirm?: (remoteData: unknown) => boolean }): Promise<WriteResult>;
      }
      ```
    - `createDiskClient(opts: { token: string; fetchImpl?: FetchLike; relayUrl?: string; sleep?: (ms: number) => Promise<void>; timeoutMs?: number }): DiskClient`. Методы принимают `path` аргументом (вызывающий код передаёт только `app:/...`).
      - `verifyToken`: `GET https://cloud-api.yandex.net/v1/disk/resources?path=app%3A%2F&fields=path,type` с `Authorization: OAuth <token>`. При 401/403 не ретраится. Не вызывает `GET /v1/disk/`.
      - `getMetadata(path)`: `GET .../resources?path=...&fields=path,md5,modified` через ретраящий `apiJson`; при `404` возвращает `{ exists: false }`, при 200 — `{ exists: true, md5, modified }`.
      - `readFileJson(path)`: до 3 попыток получения `href` через `resources/download` и скачивания `GET <href>` БЕЗ `Authorization`. Если `download` ответил `404` (`kind === 'notFound'`) — проверяется `getMetadata(path)` и делается пауза `sleep(1500)` и переход к следующей попытке (при `attempt < 2` ИЛИ `meta.exists === true`); если и после 3-й попытки `meta.exists === false` — возвращает `{ exists: false, data: null }`. Битый JSON по `href` кидает `DiskApiError(200, ..., 'invalidData')` (не ретрается).
      - `writeFileJson(path, data, opts)`:
        1. `GET .../resources/upload?path=...&overwrite=true` (с Authorization) → `{ href, operation_id? }`;
        2. `PUT` на `href` с `Content-Type: text/plain;charset=UTF-8`, без `Authorization`, телом `JSON.stringify(data)` — либо, если задан `opts.relayUrl`, `POST` на `relayUrl` с JSON `{ href, body: bodyText }` (ответ Worker — JSON `{ status }`; успешным считается статус внутри JSON из `[200, 201, 202]`). Прямой PUT считается успешным при HTTP-коде `200/201/202`.
        3. Если известен `operation_id` (из ответа upload, или из тела ответа PUT со статусом 202, или из `href` ответа PUT со строкой `/operations/` — извлекаем последний сегмент URL) — опрос `GET https://cloud-api.yandex.net/v1/disk/operations/<id>` с Authorization каждые 1.5 с (до 20 итераций). При `status === 'success'` — переход дальше; при `status === 'failed'` — бросок `DiskApiError`; сетевые ошибки/5xx при опросе пропускаются до конца 20 итераций.
        4. Далее до 5 попыток перечитывания через `readFileJson(path)` с паузами (`sleep(1500)` перед 1-й попыткой, `sleep(2000)` перед последующими): если `back.exists` и (не передан `opts.confirm` или `opts.confirm(back.data)` вернул `true`, а при броске исключения внутри `confirm` — `false`) — возвращает `{ confirmed: true, remoteData: back.data }`. После 5 неудачных проверок возвращает `{ confirmed: false, remoteData: lastData }` — не бросает исключение, только реальные сетевые/HTTP сбои чтения после ретраев пробрасываются (при `invalidData` во время перечитывания сохраняем `lastData = null` и продолжаем попытки).
      - Ретраи (`maxAttempts = 3`, паузы `2000` и `5000` через `sleep`): `kind === 'network' || kind === 'timeout' || status === 429 || status === 423 || status >= 500`. Коды `401`, `403` и `404` не ретраятся.

- [ ] **Step 1: Написать тесты `tokenParser.test.ts` и `yandexDisk.test.ts`**

`src/sync/tokenParser.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { extractAccessToken, buildAuthUrl } from './tokenParser';

describe('tokenParser', () => {
  it('принимает чистый токен и обрезает пробелы', () => {
    expect(extractAccessToken('  y0_AgAAAA_test-token  ')).toBe('y0_AgAAAA_test-token');
  });

  it('извлекает токен из URL с фрагментом access_token', () => {
    const url = 'https://oauth.yandex.ru/verification_code#access_token=abc%2Ddef123&token_type=bearer&expires_in=31536000';
    expect(extractAccessToken(url)).toBe('abc-def123');
  });

  it('извлекает токен из query-параметра и обрабатывает кривой %-код без падения', () => {
    expect(extractAccessToken('https://oauth.yandex.ru/verification_code?access_token=tok99&state=1')).toBe('tok99');
    expect(extractAccessToken('abc%ZZdef')).toBe('abc%ZZdef');
  });

  it('buildAuthUrl содержит client_id, response_type=token и verification_code', () => {
    const u = buildAuthUrl('my client/1');
    expect(u).toContain('https://oauth.yandex.ru/authorize?');
    expect(u).toContain('response_type=token');
    expect(u).toContain('client_id=my%20client%2F1');
    expect(u).toContain('redirect_uri=https%3A%2F%2Foauth.yandex.ru%2Fverification_code');
  });
});
```

`src/sync/yandexDisk.test.ts`:
```ts
import { describe, it, expect, vi } from 'vitest';
import { createDiskClient, DiskApiError, FetchLike } from './yandexDisk';

const noSleep = async () => {};
function jsonResp(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
const authHeader = (init?: RequestInit) => new Headers(init?.headers).get('Authorization');

describe('yandexDisk client', () => {
  it('verifyToken ходит только в resources?path=app:/ с Authorization и без ретраев на 401', async () => {
    const fetchMock = vi.fn(async () => jsonResp({ error: 'UnauthorizedError' }, 401));
    const client = createDiskClient({ token: 'my-token', fetchImpl: fetchMock as unknown as FetchLike, sleep: noSleep });
    await expect(client.verifyToken()).rejects.toBeInstanceOf(DiskApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('https://cloud-api.yandex.net/v1/disk/resources?');
    expect(url).toContain('path=app%3A%2F');
    expect(authHeader(init)).toBe('OAuth my-token');
  });

  it('verifyToken различает 403 квоты и 403 прав', async () => {
    const q = createDiskClient({ token: 't', fetchImpl: async () => jsonResp({ error: 'DiskQuotaExceededError' }, 403), sleep: noSleep });
    await expect(q.verifyToken()).rejects.toMatchObject({ kind: 'quota' });
    const f = createDiskClient({ token: 't', fetchImpl: async () => jsonResp({ error: 'ForbiddenError' }, 403), sleep: noSleep });
    await expect(f.verifyToken()).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('readFileJson скачивает по href без Authorization и подтверждает 404 повторами', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchMock: FetchLike = async (input, init) => {
      calls.push({ url: input, init });
      if (input.includes('/download')) return jsonResp({ href: 'https://downloader.disk.yandex.ru/dl/123' });
      return new Response('{"schemaVersion":1}', { status: 200 });
    };
    const client = createDiskClient({ token: 'tok', fetchImpl: fetchMock, sleep: noSleep });
    const res = await client.readFileJson('app:/planner-data.json');
    expect(res.exists).toBe(true);
    expect(res.data).toEqual({ schemaVersion: 1 });
    const dl = calls[1];
    expect(dl.url).toBe('https://downloader.disk.yandex.ru/dl/123');
    expect(authHeader(dl.init)).toBeNull();

    let downloadHits = 0;
    const missingFetch: FetchLike = async (input) => {
      if (input.includes('/download')) downloadHits++;
      return jsonResp({ message: 'not found' }, 404);
    };
    const c2 = createDiskClient({ token: 'tok', fetchImpl: missingFetch, sleep: noSleep });
    const missing = await c2.readFileJson('app:/planner-data.json');
    expect(missing.exists).toBe(false);
    expect(downloadHits).toBe(3);
  });

  it('readFileJson переживает одиночный временный 404, когда метаданные говорят, что файл есть', async () => {
    let downloads = 0;
    const fetchMock: FetchLike = async (url) => {
      if (url.includes('/download')) {
        downloads++;
        if (downloads === 1) return jsonResp({ message: 'temp 404' }, 404);
        return jsonResp({ href: 'https://downloader.disk.yandex.ru/ok' });
      }
      if (url.includes('/resources?')) return jsonResp({ path: 'disk:/Приложения/X/planner-data.json', type: 'file' });
      return new Response('{"ok":true}', { status: 200 });
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, sleep: noSleep });
    const r = await client.readFileJson('app:/planner-data.json');
    expect(r.exists).toBe(true);
    expect(r.data).toEqual({ ok: true });
    expect(downloads).toBe(2);
  });

  it('writeFileJson: upload -> PUT без Authorization -> опрос operation до success -> перечитывание и confirm', async () => {
    let opPolls = 0;
    let downloads = 0;
    const calls: { url: string; method: string; hasAuth: boolean; body?: string }[] = [];
    const fetchMock: FetchLike = async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      calls.push({ url, method, hasAuth: authHeader(init) !== null, body: typeof init?.body === 'string' ? init.body : undefined });
      if (url.includes('/resources/upload')) return jsonResp({ href: 'https://uploader.test/up/1', operation_id: 'op1' });
      if (url === 'https://uploader.test/up/1' && method === 'PUT') return jsonResp({}, 202);
      if (url.includes('/operations/')) {
        opPolls++;
        return jsonResp({ status: opPolls < 2 ? 'in-progress' : 'success' });
      }
      if (url.includes('/resources/download')) {
        downloads++;
        return jsonResp({ href: `https://downloader.disk.yandex.ru/dl/${downloads}` });
      }
      return new Response('{"ok":1}', { status: 200 });
    };
    const client = createDiskClient({ token: 'secret-token', fetchImpl: fetchMock, sleep: noSleep });
    const putRes = await client.writeFileJson('app:/planner-data.json', { ok: 1 });
    expect(putRes.confirmed).toBe(true);
    expect(putRes.remoteData).toEqual({ ok: 1 });
    expect(opPolls).toBe(2);
    const putCall = calls.find((c) => c.method === 'PUT')!;
    expect(putCall.hasAuth).toBe(false);
    expect(putCall.body).toBe('{"ok":1}');
  });

  it('writeFileJson при постоянном несовпадении confirm делает 5 попыток и возвращает confirmed:false', async () => {
    let checks = 0;
    const fetchMock: FetchLike = async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.includes('/resources/upload')) return jsonResp({ href: 'https://uploader.test/up/2' });
      if (method === 'PUT') return jsonResp({}, 201);
      if (url.includes('/resources/download')) return jsonResp({ href: 'https://downloader.disk.yandex.ru/x' });
      checks++;
      return new Response('{"old":true}', { status: 200 });
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, sleep: noSleep });
    const res = await client.writeFileJson('app:/planner-data.json', { fresh: true }, { confirm: () => false });
    expect(res.confirmed).toBe(false);
    expect(checks).toBe(5);
  });

  it('writeFileJson с relayUrl шлёт тело через POST relayUrl, а не PUT напрямую на uploader', async () => {
    const urls: string[] = [];
    let relayBody: unknown = null;
    const fetchMock: FetchLike = async (url, init) => {
      urls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url === 'https://relay.workers.dev/relay') {
        relayBody = JSON.parse(String(init?.body));
        return jsonResp({ status: 201 });
      }
      if (url.includes('/resources/upload')) return jsonResp({ href: 'https://uploader.test/relay-target' });
      if (url.includes('/resources/download')) return jsonResp({ href: 'https://downloader.disk.yandex.ru/r' });
      return new Response('{"v":1}', { status: 200 });
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, relayUrl: 'https://relay.workers.dev/relay', sleep: noSleep });
    const res = await client.writeFileJson('app:/planner-data.json', { v: 1 });
    expect(res.confirmed).toBe(true);
    expect(relayBody).toEqual({ href: 'https://uploader.test/relay-target', body: '{"v":1}' });
    expect(urls.some((u) => u.startsWith('PUT https://uploader.test'))).toBe(false);
  });

  it('ретраит временные 503 при чтении метаданных (до 3 попыток)', async () => {
    let n = 0;
    const fetchMock: FetchLike = async () => {
      n++;
      if (n < 3) return jsonResp({ message: 'try later' }, 503);
      return jsonResp({ path: 'disk:/Приложения/Test', type: 'dir' });
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, sleep: noSleep });
    const meta = await client.getMetadata('app:/');
    expect(meta.exists).toBe(true);
    expect(n).toBe(3);
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/sync/tokenParser.test.ts src/sync/yandexDisk.test.ts`
Expected: FAIL — модулей нет.

- [ ] **Step 2: Реализовать `tokenParser.ts` и `yandexDisk.ts`**

`src/sync/tokenParser.ts`:
```ts
export function extractAccessToken(input: string): string {
  const s = input.trim();
  const idx = s.indexOf('access_token=');
  if (idx === -1) return s;
  const rawVal = s.slice(idx + 'access_token='.length).split('&')[0];
  let val = rawVal;
  try {
    val = decodeURIComponent(rawVal);
  } catch {
    val = rawVal;
  }
  return val.trim();
}

export function buildAuthUrl(clientId: string): string {
  return 'https://oauth.yandex.ru/authorize?response_type=token&client_id='
    + encodeURIComponent(clientId.trim())
    + '&redirect_uri='
    + encodeURIComponent('https://oauth.yandex.ru/verification_code');
}
```

`src/sync/yandexDisk.ts`:
```ts
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
export type DiskErrorKind = 'unauthorized' | 'forbidden' | 'quota' | 'notFound' | 'network' | 'timeout' | 'http' | 'invalidData';

export class DiskApiError extends Error {
  constructor(public status: number, message: string, public kind: DiskErrorKind, public code?: string) {
    super(message);
    this.name = 'DiskApiError';
  }
}

export interface DiskMetadata { exists: boolean; md5?: string; modified?: string; }
export interface ReadFileResult { exists: boolean; data: unknown | null; }
export interface WriteResult { confirmed: boolean; remoteData: unknown | null; }
export interface DiskClient {
  verifyToken(): Promise<void>;
  getMetadata(path: string): Promise<DiskMetadata>;
  readFileJson(path: string): Promise<ReadFileResult>;
  writeFileJson(path: string, data: unknown, opts?: { confirm?: (remoteData: unknown) => boolean }): Promise<WriteResult>;
}

const API = 'https://cloud-api.yandex.net';
const encPath = (p: string) => encodeURIComponent(p);
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const realFetch: FetchLike = (input, init) => fetch(input, init);

export function createDiskClient(opts: {
  token: string; fetchImpl?: FetchLike; relayUrl?: string; sleep?: (ms: number) => Promise<void>; timeoutMs?: number;
}): DiskClient {
  const fetchImpl = opts.fetchImpl ?? realFetch;
  const sleep = opts.sleep ?? defaultSleep;
  const timeoutMs = opts.timeoutMs ?? 20_000;

  function mapApiError(status: number, body: Record<string, unknown> | null, onHref: boolean): DiskApiError {
    const code = typeof body?.error === 'string' ? body.error : undefined;
    const descRaw = body?.description ?? body?.message;
    const desc = typeof descRaw === 'string' ? descRaw : '';
    if (!onHref) {
      if (status === 401) return new DiskApiError(401, 'Токен недействителен или истёк. Получите новый токен в Яндексе.', 'unauthorized', code);
      if (status === 403) {
        if (code && code.toLowerCase().includes('quota')) {
          return new DiskApiError(status, 'На Яндекс.Диске недостаточно свободного места.', 'quota', code);
        }
        return new DiskApiError(403, 'Нет доступа к папке приложения. Проверьте право «Доступ к папке приложения» у OAuth-приложения и тот же Client ID.', 'forbidden', code);
      }
    }
    if (status === 404) return new DiskApiError(404, 'Файл не найден на Диске (404)', 'notFound', code);
    if (status === 507) return new DiskApiError(507, 'На Яндекс.Диске недостаточно свободного места.', 'quota', code);
    return new DiskApiError(status, `Ошибка Яндекс.Диска (HTTP ${status})${desc ? ': ' + desc : ''}`, 'http', code);
  }

  function isRetryable(e: unknown): boolean {
    if (e instanceof DiskApiError) {
      return e.kind === 'network' || e.kind === 'timeout' || e.status === 429 || e.status === 423 || e.status >= 500;
    }
    return true;
  }

  async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
    const delays = [2000, 5000];
    let attempt = 0;
    for (;;) {
      try {
        return await fn();
      } catch (e) {
        if (attempt >= delays.length || !isRetryable(e)) throw e;
        await sleep(delays[attempt]);
        attempt++;
      }
    }
  }

  async function rawApiFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers ?? {});
    headers.set('Authorization', `OAuth ${opts.token}`);
    try {
      return await fetchImpl(url, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(timeoutMs) });
    } catch (e: unknown) {
      const name = e instanceof Error ? e.name : '';
      if (name === 'TimeoutError' || name === 'AbortError') throw new DiskApiError(0, 'Превышено время ожидания ответа Яндекс.Диска.', 'timeout');
      throw new DiskApiError(0, 'Нет связи с Яндекс.Диском (проверьте интернет).', 'network');
    }
  }

  async function apiJson(url: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    return withRetry(async () => {
      const resp = await rawApiFetch(url, init);
      if (!resp.ok) {
        let body: Record<string, unknown> | null = null;
        try { body = await resp.json() as Record<string, unknown>; } catch { body = null; }
        throw mapApiError(resp.status, body, false);
      }
      return (await resp.json()) as Record<string, unknown>;
    });
  }

  async function getMetadata(path: string): Promise<DiskMetadata> {
    try {
      const json = await apiJson(`${API}/v1/disk/resources?path=${encPath(path)}&fields=path,md5,modified`);
      return { exists: true, md5: typeof json.md5 === 'string' ? json.md5 : undefined, modified: typeof json.modified === 'string' ? json.modified : undefined };
    } catch (e) {
      if (e instanceof DiskApiError && e.status === 404) return { exists: false };
      throw e;
    }
  }

  async function downloadHref(path: string): Promise<string> {
    const json = await apiJson(`${API}/v1/disk/resources/download?path=${encPath(path)}`);
    if (typeof json.href !== 'string' || !json.href) throw new DiskApiError(500, 'Диск не вернул ссылку на скачивание.', 'http');
    return json.href;
  }

  async function fetchJsonByHref(href: string): Promise<unknown> {
    return withRetry(async () => {
      let resp: Response;
      try {
        resp = await fetchImpl(href, { method: 'GET', signal: AbortSignal.timeout(timeoutMs) });
      } catch (e: unknown) {
        const name = e instanceof Error ? e.name : '';
        if (name === 'TimeoutError' || name === 'AbortError') throw new DiskApiError(0, 'Таймаут скачивания файла.', 'timeout');
        throw new DiskApiError(0, 'Не удалось скачать файл с сервера хранения.', 'network');
      }
      if (!resp.ok) throw mapApiError(resp.status, null, true);
      const text = await resp.text();
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new DiskApiError(200, 'Файл на Диске не является корректным JSON.', 'invalidData');
      }
    });
  }

  async function readFileJson(path: string): Promise<ReadFileResult> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const href = await downloadHref(path);
        const data = await fetchJsonByHref(href);
        return { exists: true, data };
      } catch (e) {
        if (e instanceof DiskApiError && e.status === 404 && e.kind === 'notFound') {
          const meta = await getMetadata(path);
          if (meta.exists || attempt < 2) {
            await sleep(1500);
            continue;
          }
          return { exists: false, data: null };
        }
        throw e;
      }
    }
    return { exists: false, data: null };
  }

  async function putToUploader(href: string, bodyText: string): Promise<{ status: number; body: Record<string, unknown> | null }> {
    if (opts.relayUrl) {
      return withRetry(async () => {
        const resp = await fetchImpl(opts.relayUrl!, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ href, body: bodyText }),
          signal: AbortSignal.timeout(40_000)
        });
        if (!resp.ok) throw new DiskApiError(resp.status, `Прокси записи недоступен (HTTP ${resp.status})`, 'http');
        const b = (await resp.json()) as Record<string, unknown>;
        const st = Number(b?.status ?? 0);
        if (st !== 200 && st !== 201 && st !== 202) {
          throw new DiskApiError(st || 500, `Сервер загрузки отклонил запись (HTTP ${st})`, 'http');
        }
        return { status: st, body: b };
      });
    }
    return withRetry(async () => {
      let resp: Response;
      try {
        resp = await fetchImpl(href, {
          method: 'PUT',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: bodyText,
          signal: AbortSignal.timeout(40_000)
        });
      } catch (e: unknown) {
        const name = e instanceof Error ? e.name : '';
        if (name === 'TimeoutError' || name === 'AbortError') throw new DiskApiError(0, 'Таймаут загрузки файла на Диск.', 'timeout');
        throw new DiskApiError(0, 'Не удалось записать файл на Яндекс.Диск (сеть/CORS).', 'network');
      }
      if (resp.status !== 200 && resp.status !== 201 && resp.status !== 202) {
        throw mapApiError(resp.status, null, true);
      }
      let body: Record<string, unknown> | null = null;
      try { body = (await resp.json()) as Record<string, unknown>; } catch { body = null; }
      return { status: resp.status, body };
    });
  }

  function extractOperationId(uploadJson: Record<string, unknown>, putBody: Record<string, unknown> | null): string | null {
    if (typeof uploadJson.operation_id === 'string' && uploadJson.operation_id) return uploadJson.operation_id;
    if (typeof putBody?.operation_id === 'string' && putBody.operation_id) return putBody.operation_id;
    if (typeof putBody?.href === 'string' && putBody.href.includes('/operations/')) {
      const parts = putBody.href.split('/');
      return parts[parts.length - 1] || null;
    }
    return null;
  }

  async function waitForOperation(opId: string): Promise<boolean> {
    for (let i = 0; i < 20; i++) {
      try {
        const json = await apiJson(`${API}/v1/disk/operations/${encodeURIComponent(opId)}?fields=status,message`);
        if (json.status === 'success') return true;
        if (json.status === 'failed') throw new DiskApiError(200, 'Яндекс.Диск сообщил о сбое операции записи файла.', 'http');
      } catch (e) {
        if (e instanceof DiskApiError && e.status === 401) throw e;
        if (e instanceof DiskApiError && e.status === 200 && e.message.includes('сбое операции')) throw e;
      }
      await sleep(1500);
    }
    return false;
  }

  async function writeFileJson(
    path: string, data: unknown, wopts?: { confirm?: (remoteData: unknown) => boolean }
  ): Promise<WriteResult> {
    const bodyText = JSON.stringify(data);
    const uploadJson = await apiJson(`${API}/v1/disk/resources/upload?path=${encPath(path)}&overwrite=true`);
    if (typeof uploadJson.href !== 'string') throw new DiskApiError(500, 'Диск не вернул адрес загрузки.', 'http');
    const putRes = await putToUploader(uploadJson.href, bodyText);
    const opId = extractOperationId(uploadJson, putRes.status === 202 ? putRes.body : null);
    if (opId) await waitForOperation(opId);

    let lastData: unknown | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      await sleep(attempt === 0 ? 1500 : 2000);
      try {
        const back = await readFileJson(path);
        if (back.exists) {
          lastData = back.data;
          let ok = true;
          if (wopts?.confirm) {
            try { ok = Boolean(wopts.confirm(back.data)); } catch { ok = false; }
          }
          if (ok) return { confirmed: true, remoteData: back.data };
        }
      } catch (e) {
        if (e instanceof DiskApiError && e.kind === 'invalidData') {
          lastData = null;
        } else {
          throw e;
        }
      }
    }
    return { confirmed: false, remoteData: lastData };
  }

  return {
    async verifyToken(): Promise<void> {
      await apiJson(`${API}/v1/disk/resources?path=app%3A%2F&fields=path,type`);
    },
    getMetadata,
    readFileJson,
    writeFileJson
  };
}
```

- [ ] **Step 3: Запустить тесты и typecheck**

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/sync && npm run typecheck`
Expected: тесты `tokenParser.test.ts` (4) и `yandexDisk.test.ts` (8) PASS, typecheck чистый. Предлагаемый коммит-текст: `feat(sync): add OAuth token parser and Yandex Disk client with confirmed writes`.

---

### Task 7: Движок синхронизации (`syncEngine.ts`)

**Files:**
- Create: `src/sync/syncEngine.ts`
- Test: `src/sync/syncEngine.test.ts`

**Interfaces:**
- Consumes:
  - `LocalStore` из `src/storage/localStore.ts` (`createLocalStore`);
  - `ReturnType<typeof createClock>` из `src/domain/clock.ts`;
  - `DiskClient`, `DiskApiError` из `src/sync/yandexDisk.ts`;
  - `mergePlannerData`, `pruneTombstones`, `isMergedInto` из `src/domain/merge.ts`;
  - `parsePlannerData`, `emptyPlannerData`, `isEmptyPlannerData`, `parseWorkoutFacts`, `PlannerData`, `WorkoutFacts` из `src/domain/model.ts`.
- Produces:
  - тип `SyncStateKind = 'idle' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error' | 'reauth' | 'needsChoice'`;
  - интерфейс `SyncStatus { state: SyncStateKind; message: string; lastSyncedAt: number | null; pending: boolean; remoteCorrupted?: boolean }`;
  - константы путей `PLANNER_FILE = 'app:/planner-data.json'`, `FACTS_FILE = 'app:/workout-facts.json'`;
  - интерфейс `SyncEngine`:
    ```ts
    export interface SyncEngine {
      getStatus(): SyncStatus;
      getWorkoutFacts(): WorkoutFacts | null;
      subscribe(fn: () => void): () => void;
      syncNow(): Promise<void>;
      notifyLocalChange(): void;
      resolveInitialChoice(choice: 'merge' | 'keepDevice'): Promise<void>;
      forceUploadLocal(): Promise<void>;
      refreshWorkoutFacts(): Promise<void>;
      start(): () => void;
    }
    ```
  - `createSyncEngine(deps: { localStore: LocalStore; clock: ReturnType<typeof createClock>; makeDiskClient: (token: string) => DiskClient; isOnline?: () => boolean; now?: () => number }): SyncEngine`.

**Поведение `syncEngine` (обязательные детали для реализации):**
- Сериализация: внутренняя очередь `queue: Promise<void>` — `syncNow`, `resolveInitialChoice`, `forceUploadLocal`, `refreshWorkoutFacts` ставят свои задачи через `enqueue(job)` (`const next = queue.then(job, job); queue = next.catch(() => {}); return next;`), поэтому параллельных запусков не бывает. Внутри `syncNow()` и в `start()` обновляется `lastRunStartedAt = Date.now()`.
- Начальные `status` (`state: 'idle'`, `lastSyncedAt` и `pending` из `localStore.loadMeta()`) и `facts` (из `localStore.loadFactsCache().facts`). Любой `setStatus` уведомляет подписчиков `subscribe`.
- `doSync` (внутри очереди):
  1. Нет `auth`/`token` — `state: 'idle'`, сообщение «Яндекс.Диск не подключён — синхронизация выключена», выход.
  2. `!isOnline()` — `state: 'offline'`, сообщение «Офлайн · изменения сохранены на устройстве», выход.
  3. `state: 'syncing'`, сообщение «Синхронизация…». Создаёт `client = deps.makeDiskClient(auth.token)`. Вызывает `refreshFactsInner(client)` (внутри своего `try/catch`, ошибки не нарушают основной цикл). Затем `client.readFileJson(PLANNER_FILE)`.
  4. Если `read.exists === false`:
     - если `!meta.pendingChanges && isEmptyPlannerData(local)` — сохраняет в meta `lastSyncedAt = now()` и ставит `synced` («Синхронизировано с Яндекс.Диском»), выход;
     - иначе `writeLoop(client, emptyPlannerData())`.
  5. Если `read.exists === true` и `parsePlannerData(read.data)` бросает ошибку — ставит `state: 'error'`, `remoteCorrupted: true`, сообщение «Файл на Диске повреждён. Данные на устройстве целы — не перезаписаны.», выход (без записи!).
  6. Если `!opts?.initialChoice && meta.lastSyncedAt === null && !isEmptyPlannerData(local) && !isEmptyPlannerData(remote)` — ставит `state: 'needsChoice'`, сообщение «На Диске и на устройстве есть данные. Объединить их или оставить только данные устройства?», выход без записи (локально запоминает, что выбор ожидается).
  7. Если `opts?.initialChoice === 'keepDevice'`:
     - строит `keepLocal` — к `local` добавляются tombstones (`deletedAt = stamp, updatedAt = stamp`, где `stamp = clock.nowStamp()`) для всех записей `remote` (по `goalDefs`, `goalProgress`, `tasks` — сравнение по `id` соответствующей коллекции), которых нет в `local` по `id`;
     - сохраняет `localStore.saveLocalData(keepLocal, { markDirty: true })` и вызывает `writeLoop(client, remote, keepLocal)`.
     Иначе вызывает `writeLoop(client, remote)`.
- `writeLoop(client, initialRemote, firstLocalOverride?)` — до 3 итераций:
  - `localNow = (iter === 0 && firstLocalOverride) ? firstLocalOverride : localStore.loadData().data`; `counterBefore = localStore.loadMeta().changeCounter`;
  - `merged = pruneTombstones(mergePlannerData(localNow, remote), now())`, `stamped = { ...merged, exportedAt: clock.nowStamp(), originDeviceId: localStore.getDeviceId() }`;
  - `wres = await client.writeFileJson(PLANNER_FILE, stamped, { confirm: (d) => { try { return isMergedInto(stamped, parsePlannerData(d)); } catch { return false; } } })`;
  - `parsedRemoteAfter = wres.remoteData != null ? tryParse(wres.remoteData) : null`, `afterRemote = (wres.confirmed && parsedRemoteAfter) ? parsedRemoteAfter : remote`;
  - rebase: `rebased = mergePlannerData(localStore.loadData().data, afterRemote)` — записывается через `localStore.saveLocalData(rebased, { markDirty: false })` (свежие правки во время PUT не затираются!). `clock.observe` по `updatedAt` записей `rebased`.
  - Условие сходимости: `wres.confirmed && isMergedInto(rebased, afterRemote) && localStore.loadMeta().changeCounter === counterBefore`. При выполнении: в meta `pendingChanges: false, lastSyncedAt: now()` (поле `changeCounter` оставить как в meta!), статус `synced` (`pending: false`), `return`.
  - Иначе `remote = afterRemote` и следующая итерация. После 3 несходившихся итераций: в meta ставится `pendingChanges: true` (остальные поля из meta), статус `{ state: 'pending', message: 'Изменения сохранены на устройстве, отправка продолжится', pending: true, lastSyncedAt: ... }` (НЕ `synced`).
- Ошибки в `doSync` (`catch (e)`): `DiskApiError` с `kind === 'unauthorized'` → `state: 'reauth'`, сообщение «Токен истёк или отозван — получите новый токен в Настройках.». `kind === 'invalidData'` → `state: 'error'`, `remoteCorrupted: true`. Прочие ошибки → `state: meta.pendingChanges ? 'pending' : 'error'` с `message` из `e.message`.
- `resolveInitialChoice(choice)` — через `enqueue(() => runCycle({ initialChoice: choice }))` (очищает флаг ожидающего выбора; `keepDevice` передаёт `overrideLocal` как описано выше, `merge` — обычный `writeLoop` без условия повторного `needsChoice`).
- `notifyLocalChange()` — немедленно обновляет `status` в памяти на `pending` (или `offline`, если `!isOnline()`) с `pending: true` и поясняющим текстом, уведомляет подписчиков, и ставит/перезапускает `debounceTimer` на 2500 мс → `void api.syncNow()`. В `localStore` сам не пишет (данные и `pendingChanges` уже сохранены стором через `commitData`).
- `refreshFactsInner(client)` (используется и публичным `refreshWorkoutFacts()`):
  - `meta = await client.getMetadata(FACTS_FILE)`; если `!meta.exists` — если `facts !== null`, очищает `facts = null` и `localStore.saveFactsCache(null, '')`, уведомляет; return.
  - `tag = `${meta.md5 ?? ''}:${meta.modified ?? ''}``; если `tag !== ':'` и `localStore.loadFactsCache().tag === tag` и в кэше есть `facts` — пропускает скачивание; иначе `readFileJson(FACTS_FILE)` → если `exists` — `parseWorkoutFacts(res.data)`, сохраняет `facts` и кэш с `tag`, иначе `facts = null` и очистка кэша; уведомляет слушателей.
- `forceUploadLocal()` — через `enqueue`: проверяет `auth`; сохраняет `localStore.saveBackupBeforeRestore(local)`, ставит `syncing`, пишет `local` напрямую через `client.writeFileJson(PLANNER_FILE, local)`; при `confirmed` ставит `pendingChanges: false` и `synced`, иначе `pending` с текстом «Файл на Диске пока не подтвердил запись — повторите синхронизацию.». Ошибки сети/API перехватываются и ставят `error` (`pending: true`).
- `start()`:
  - защита от повторного вызова (`started` флаг; при повторном вызове возвращает ту же cleanup или пустую — лучше вернуть сохранённую ссылку на cleanup);
  - запускает `void api.syncNow()`, ставит `setInterval` на 60 000 мс (если `document.visibilityState !== 'hidden'` → `void api.syncNow()`), подписывает `window` `online` (→ `void api.syncNow()`) и `document` `visibilitychange` (при `visible` и `Date.now() - lastRunStartedAt >= 20_000` → `void api.syncNow()`);
  - возвращаемая cleanup очищает интервал и debounce-таймер, снимает оба слушателя и сбрасывает флаг `started` в `false`.

- [ ] **Step 1: Написать тесты `syncEngine.test.ts`**

`src/sync/syncEngine.test.ts`:
```ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createSyncEngine, PLANNER_FILE } from './syncEngine';
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { DiskClient, DiskApiError } from './yandexDisk';
import { emptyPlannerData, PlannerData, Task } from '../domain/model';

const task = (id: string, title: string, upd = 100): Task => ({
  id, date: '2026-12-30', title, timeLabel: '', done: false, doneAt: null, createdAt: 50, updatedAt: upd, deletedAt: null
});
const dataWith = (tasks: Task[]): PlannerData => ({ ...emptyPlannerData(), tasks });

function setupClientMock() {
  const mock = {
    verifyToken: vi.fn(async () => undefined),
    getMetadata: vi.fn(async () => ({ exists: false })),
    readFileJson: vi.fn(async (): Promise<{ exists: boolean; data: unknown }> => ({ exists: false, data: null })),
    writeFileJson: vi.fn(async (_p: string, data: unknown) => ({ confirmed: true, remoteData: data }))
  };
  return mock;
}

function makeEngine(clientMock: DiskClient, opts: { online?: boolean; nowValue?: number } = {}) {
  const localStore = createLocalStore(window.localStorage, () => opts.nowValue ?? 10_000);
  const clock = createClock(() => opts.nowValue ?? 10_000);
  localStore.saveAuth({ clientId: 'cid', token: 'tok' });
  const engine = createSyncEngine({
    localStore,
    clock,
    makeDiskClient: () => clientMock,
    isOnline: () => opts.online ?? true,
    now: () => opts.nowValue ?? 10_000
  });
  return { engine, localStore };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('syncEngine', () => {
  it('без токена ничего не отправляет и остаётся в idle', async () => {
    const mock = setupClientMock();
    const localStore = createLocalStore(window.localStorage);
    const engine = createSyncEngine({ localStore, clock: createClock(), makeDiskClient: () => mock as unknown as DiskClient, isOnline: () => true });
    await engine.syncNow();
    expect(engine.getStatus().state).toBe('idle');
    expect(mock.readFileJson).not.toHaveBeenCalled();
  });

  it('записывает локальную задачу на пустой Диск и сбрасывает pendingChanges только после confirm', async () => {
    const mock = setupClientMock();
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Купить хлеб')]), { markDirty: true });
    await engine.syncNow();
    expect(mock.writeFileJson).toHaveBeenCalledWith(PLANNER_FILE, expect.anything(), expect.anything());
    expect(localStore.loadMeta().pendingChanges).toBe(false);
    expect(engine.getStatus().state).toBe('synced');
  });

  it('первое подключение при непустых данных с обеих сторон показывает needsChoice и не пишет до выбора; merge объединяет', async () => {
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => ({ exists: true, data: dataWith([task('remote1', 'С телефона')]) }));
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('local1', 'С ПК')]), { markDirty: true });

    await engine.syncNow();
    expect(engine.getStatus().state).toBe('needsChoice');
    expect(mock.writeFileJson).not.toHaveBeenCalled();

    await engine.resolveInitialChoice('merge');
    expect(engine.getStatus().state).toBe('synced');
    const lastWritten = mock.writeFileJson.mock.calls.at(-1)![1] as PlannerData;
    expect(lastWritten.tasks.map((t) => t.id).sort()).toEqual(['local1', 'remote1']);
  });

  it('keepDevice помечает чужие записи Диска как удалённые tombstones, а не просто перезаписывает файл', async () => {
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => ({ exists: true, data: dataWith([task('remoteOnly', 'Лишняя с Диска'), task('shared', 'Общая')]) }));
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('localOnly', 'Моя с устройства'), task('shared', 'Общая с ПК', 200)]), { markDirty: true });

    await engine.syncNow();
    expect(engine.getStatus().state).toBe('needsChoice');
    await engine.resolveInitialChoice('keepDevice');
    const written = mock.writeFileJson.mock.calls.at(-1)![1] as PlannerData;
    const byId = Object.fromEntries(written.tasks.map((t) => [t.id, t]));
    expect(byId['localOnly'].deletedAt).toBeNull();
    expect(byId['remoteOnly'].deletedAt).not.toBeNull();
    expect(byId['shared'].deletedAt).toBeNull();
  });

  it('правка, сделанная пользователем во время PUT, не затирается rebase и доезжает следующей итерацией', async () => {
    const mock = setupClientMock();
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Первая')]), { markDirty: true });

    let callNo = 0;
    mock.writeFileJson = vi.fn(async (_p: string, data: unknown) => {
      callNo++;
      if (callNo === 1) {
        localStore.saveLocalData(dataWith([task('t1', 'Первая'), task('t2', 'Добавлена во время PUT', 200)]), { markDirty: true });
      }
      return { confirmed: true, remoteData: data };
    });
    await engine.syncNow();
    expect(mock.writeFileJson.mock.calls.length).toBe(2);
    const lastSent = mock.writeFileJson.mock.calls[1][1] as PlannerData;
    expect(lastSent.tasks.map((t) => t.id).sort()).toEqual(['t1', 't2']);
    expect(localStore.loadData().data.tasks.map((t) => t.id).sort()).toEqual(['t1', 't2']);
    expect(localStore.loadMeta().pendingChanges).toBe(false);
  });

  it('при 401 выставляет статус reauth и не повторяет запросы в цикле', async () => {
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => { throw new DiskApiError(401, 'Токен недействителен', 'unauthorized'); });
    const { engine } = makeEngine(mock as unknown as DiskClient);
    await engine.syncNow();
    expect(engine.getStatus().state).toBe('reauth');
    expect(mock.readFileJson).toHaveBeenCalledTimes(1);
  });

  it('при повреждённом файле на Диске не перезаписывает его и ставит remoteCorrupted', async () => {
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => ({ exists: true, data: { schemaVersion: 999 } }));
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Целая')]), { markDirty: true });
    await engine.syncNow();
    expect(engine.getStatus().remoteCorrupted).toBe(true);
    expect(mock.writeFileJson).not.toHaveBeenCalled();
    expect(localStore.loadData().data.tasks[0].title).toBe('Целая');
  });

  it('notifyLocalChange запускает синхронизацию с задержкой debounce 2.5 с', async () => {
    vi.useFakeTimers();
    const mock = setupClientMock();
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Правка')]), { markDirty: true });
    engine.notifyLocalChange();
    expect(engine.getStatus().state).toBe('pending');
    await vi.advanceTimersByTimeAsync(2000);
    expect(mock.writeFileJson).not.toHaveBeenCalled();
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(mock.writeFileJson).toHaveBeenCalledTimes(1);
    expect(engine.getStatus().state).toBe('synced');
  });

  it('ошибка чтения workout-facts.json не мешает синхронизации планировщика', async () => {
    const mock = setupClientMock();
    mock.getMetadata = vi.fn(async () => { throw new DiskApiError(503, 'fail', 'http'); });
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Обычная')]), { markDirty: true });
    await engine.syncNow();
    expect(engine.getStatus().state).toBe('synced');
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/sync/syncEngine.test.ts`
Expected: FAIL — модуль `./syncEngine` не найден.

- [ ] **Step 2: Реализовать `src/sync/syncEngine.ts`**

```ts
import { LocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { DiskClient, DiskApiError } from './yandexDisk';
import { mergePlannerData, pruneTombstones, isMergedInto } from '../domain/merge';
import {
  PlannerData, WorkoutFacts, parsePlannerData, emptyPlannerData, isEmptyPlannerData, parseWorkoutFacts
} from '../domain/model';

export const PLANNER_FILE = 'app:/planner-data.json';
export const FACTS_FILE = 'app:/workout-facts.json';

export type SyncStateKind = 'idle' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error' | 'reauth' | 'needsChoice';

export interface SyncStatus {
  state: SyncStateKind;
  message: string;
  lastSyncedAt: number | null;
  pending: boolean;
  remoteCorrupted?: boolean;
}

export interface SyncEngine {
  getStatus(): SyncStatus;
  getWorkoutFacts(): WorkoutFacts | null;
  subscribe(fn: () => void): () => void;
  syncNow(): Promise<void>;
  notifyLocalChange(): void;
  resolveInitialChoice(choice: 'merge' | 'keepDevice'): Promise<void>;
  forceUploadLocal(): Promise<void>;
  refreshWorkoutFacts(): Promise<void>;
  start(): () => void;
}

export function createSyncEngine(deps: {
  localStore: LocalStore;
  clock: ReturnType<typeof createClock>;
  makeDiskClient: (token: string) => DiskClient;
  isOnline?: () => boolean;
  now?: () => number;
}): SyncEngine {
  const { localStore, clock } = deps;
  const isOnline = deps.isOnline ?? (() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const now = deps.now ?? (() => Date.now());

  let status: SyncStatus = {
    state: 'idle',
    message: 'Синхронизация ещё не запускалась',
    lastSyncedAt: localStore.loadMeta().lastSyncedAt,
    pending: localStore.loadMeta().pendingChanges
  };
  let facts: WorkoutFacts | null = localStore.loadFactsCache().facts;
  const listeners = new Set<() => void>();

  function setStatus(next: SyncStatus) {
    status = next;
    listeners.forEach((fn) => fn());
  }
  function emit() {
    listeners.forEach((fn) => fn());
  }

  function makeKeepLocalWithTombstones(local: PlannerData, remote: PlannerData, stamp: number): PlannerData {
    const goalIds = new Set(local.goalDefs.map((r) => r.id));
    const progressIds = new Set(local.goalProgress.map((r) => r.id));
    const taskIds = new Set(local.tasks.map((r) => r.id));
    return {
      ...local,
      goalDefs: [...local.goalDefs, ...remote.goalDefs.filter((r) => !goalIds.has(r.id)).map((r) => ({ ...r, deletedAt: stamp, updatedAt: stamp }))],
      goalProgress: [...local.goalProgress, ...remote.goalProgress.filter((r) => !progressIds.has(r.id)).map((r) => ({ ...r, deletedAt: stamp, updatedAt: stamp }))],
      tasks: [...local.tasks, ...remote.tasks.filter((r) => !taskIds.has(r.id)).map((r) => ({ ...r, deletedAt: stamp, updatedAt: stamp }))]
    };
  }

  function collectStamps(d: PlannerData): number[] {
    return [...d.goalDefs, ...d.goalProgress, ...d.tasks].map((r) => r.updatedAt);
  }

  function tryParse(d: unknown): PlannerData | null {
    try { return parsePlannerData(d); } catch { return null; }
  }

  async function refreshFactsInner(client: DiskClient): Promise<void> {
    try {
      const meta = await client.getMetadata(FACTS_FILE);
      if (!meta.exists) {
        if (facts !== null || localStore.loadFactsCache().tag !== '') {
          facts = null;
          localStore.saveFactsCache(null, '');
          emit();
        }
        return;
      }
      const tag = `${meta.md5 ?? ''}:${meta.modified ?? ''}`;
      const cached = localStore.loadFactsCache();
      if (tag !== ':' && cached.tag === tag && cached.facts) return;
      const res = await client.readFileJson(FACTS_FILE);
      if (!res.exists) {
        facts = null;
        localStore.saveFactsCache(null, '');
      } else {
        const parsed = parseWorkoutFacts(res.data);
        facts = parsed;
        localStore.saveFactsCache(parsed, parsed ? tag : '');
      }
      emit();
    } catch {
      // Сводка тренировок вспомогательна: её сбой чтения не ломает синхронизацию планировщика
    }
  }

  async function writeLoop(client: DiskClient, initialRemote: PlannerData, firstLocalOverride?: PlannerData): Promise<void> {
    let remote = initialRemote;
    for (let iter = 0; iter < 3; iter++) {
      const localNow = iter === 0 && firstLocalOverride ? firstLocalOverride : localStore.loadData().data;
      const counterBefore = localStore.loadMeta().changeCounter;
      const merged = pruneTombstones(mergePlannerData(localNow, remote), now());
      const stamped: PlannerData = { ...merged, exportedAt: clock.nowStamp(), originDeviceId: localStore.getDeviceId() };

      const wres = await client.writeFileJson(PLANNER_FILE, stamped, {
        confirm: (d: unknown) => {
          try {
            return isMergedInto(stamped, parsePlannerData(d));
          } catch {
            return false;
          }
        }
      });

      const parsedRemoteAfter = wres.remoteData != null ? tryParse(wres.remoteData) : null;
      const afterRemote = wres.confirmed && parsedRemoteAfter ? parsedRemoteAfter : remote;
      const rebased = mergePlannerData(localStore.loadData().data, afterRemote);
      localStore.saveLocalData(rebased, { markDirty: false });
      clock.observe(collectStamps(rebased));

      const counterNow = localStore.loadMeta().changeCounter;
      if (wres.confirmed && isMergedInto(rebased, afterRemote) && counterNow === counterBefore) {
        localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: false, lastSyncedAt: now() });
        setStatus({ state: 'synced', message: 'Синхронизировано с Яндекс.Диском', lastSyncedAt: now(), pending: false });
        return;
      }
      remote = afterRemote;
    }
    localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: true });
    setStatus({ state: 'pending', message: 'Изменения сохранены на устройстве, отправка продолжится', lastSyncedAt: localStore.loadMeta().lastSyncedAt, pending: true });
  }

  async function runCycle(opts?: { initialChoice?: 'merge' | 'keepDevice' }): Promise<void> {
    const auth = localStore.loadAuth();
    const meta0 = localStore.loadMeta();
    if (!auth || !auth.token.trim()) {
      setStatus({ state: 'idle', message: 'Яндекс.Диск не подключён — синхронизация выключена', lastSyncedAt: meta0.lastSyncedAt, pending: meta0.pendingChanges });
      return;
    }
    if (!isOnline()) {
      setStatus({ state: 'offline', message: 'Офлайн · изменения сохранены на устройстве', lastSyncedAt: meta0.lastSyncedAt, pending: meta0.pendingChanges });
      return;
    }

    const client = deps.makeDiskClient(auth.token);
    setStatus({ state: 'syncing', message: 'Синхронизация…', lastSyncedAt: meta0.lastSyncedAt, pending: meta0.pendingChanges });
    try {
      await refreshFactsInner(client);
      const read = await client.readFileJson(PLANNER_FILE);
      const meta = localStore.loadMeta();
      const local = localStore.loadData().data;

      if (!read.exists) {
        if (!meta.pendingChanges && isEmptyPlannerData(local)) {
          localStore.saveMeta({ ...meta, lastSyncedAt: now() });
          setStatus({ state: 'synced', message: 'Синхронизировано с Яндекс.Диском', lastSyncedAt: now(), pending: false });
          return;
        }
        await writeLoop(client, emptyPlannerData());
        return;
      }

      const remote = tryParse(read.data);
      if (!remote) {
        setStatus({
          state: 'error',
          message: 'Файл на Диске повреждён. Данные на устройстве целы — не перезаписаны.',
          lastSyncedAt: meta.lastSyncedAt,
          pending: meta.pendingChanges,
          remoteCorrupted: true
        });
        return;
      }

      if (!opts?.initialChoice && meta.lastSyncedAt === null && !isEmptyPlannerData(local) && !isEmptyPlannerData(remote)) {
        setStatus({
          state: 'needsChoice',
          message: 'На Диске и на устройстве есть данные. Объединить их или оставить только данные устройства?',
          lastSyncedAt: meta.lastSyncedAt,
          pending: meta.pendingChanges
        });
        return;
      }

      if (opts?.initialChoice === 'keepDevice') {
        const keepLocal = makeKeepLocalWithTombstones(local, remote, clock.nowStamp());
        localStore.saveLocalData(keepLocal, { markDirty: true });
        await writeLoop(client, remote, keepLocal);
      } else {
        await writeLoop(client, remote);
      }
    } catch (e) {
      const meta = localStore.loadMeta();
      if (e instanceof DiskApiError && e.kind === 'unauthorized') {
        setStatus({ state: 'reauth', message: 'Токен истёк или отозван — получите новый токен в Настройках.', lastSyncedAt: meta.lastSyncedAt, pending: meta.pendingChanges });
      } else if (e instanceof DiskApiError && e.kind === 'invalidData') {
        setStatus({ state: 'error', message: e.message + ' Автозапись отключена для защиты данных.', lastSyncedAt: meta.lastSyncedAt, pending: meta.pendingChanges, remoteCorrupted: true });
      } else {
        const msg = e instanceof Error ? e.message : 'Неизвестная ошибка синхронизации';
        setStatus({ state: meta.pendingChanges ? 'pending' : 'error', message: msg, lastSyncedAt: meta.lastSyncedAt, pending: meta.pendingChanges });
      }
    }
  }

  let queue: Promise<void> = Promise.resolve();
  const enqueue = (job: () => Promise<void>): Promise<void> => {
    const next = queue.then(job, job);
    queue = next.catch(() => {});
    return next;
  };

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let started = false;
  let cleanupRef: (() => void) | null = null;
  let lastRunStartedAt = 0;

  const api: SyncEngine = {
    getStatus: () => status,
    getWorkoutFacts: () => facts,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    syncNow() {
      lastRunStartedAt = Date.now();
      return enqueue(() => runCycle());
    },
    notifyLocalChange() {
      const online = isOnline();
      setStatus({
        state: online ? 'pending' : 'offline',
        message: online ? 'Есть изменения — отправка через пару секунд' : 'Офлайн · изменения сохранены на устройстве',
        lastSyncedAt: localStore.loadMeta().lastSyncedAt,
        pending: true
      });
      if (debounceTimer !== null) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void api.syncNow();
      }, 2500);
    },
    resolveInitialChoice(choice) {
      return enqueue(() => runCycle({ initialChoice: choice }));
    },
    forceUploadLocal() {
      return enqueue(async () => {
        const auth = localStore.loadAuth();
        if (!auth || !auth.token.trim()) return;
        const local = localStore.loadData().data;
        localStore.saveBackupBeforeRestore(local);
        const client = deps.makeDiskClient(auth.token);
        setStatus({ state: 'syncing', message: 'Перезапись файла на Диске данными устройства…', lastSyncedAt: localStore.loadMeta().lastSyncedAt, pending: true });
        try {
          const wres = await client.writeFileJson(PLANNER_FILE, local);
          if (wres.confirmed) {
            localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: false, lastSyncedAt: now() });
            setStatus({ state: 'synced', message: 'Синхронизировано с Яндекс.Диском', lastSyncedAt: now(), pending: false });
          } else {
            localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: true });
            setStatus({ state: 'pending', message: 'Файл на Диске пока не подтвердил запись — повторите синхронизацию.', lastSyncedAt: localStore.loadMeta().lastSyncedAt, pending: true });
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Ошибка записи';
          setStatus({ state: 'error', message: msg, lastSyncedAt: localStore.loadMeta().lastSyncedAt, pending: true });
        }
      });
    },
    refreshWorkoutFacts() {
      return enqueue(async () => {
        const auth = localStore.loadAuth();
        if (!auth || !auth.token.trim() || !isOnline()) return;
        await refreshFactsInner(deps.makeDiskClient(auth.token));
      });
    },
    start() {
      if (started && cleanupRef) return cleanupRef;
      started = true;
      lastRunStartedAt = Date.now();
      void api.syncNow();

      const interval = setInterval(() => {
        if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void api.syncNow();
      }, 60_000);

      const onOnline = () => { void api.syncNow(); };
      const onVis = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible' && Date.now() - lastRunStartedAt >= 20_000) {
          lastRunStartedAt = Date.now();
          void api.syncNow();
        }
      };
      if (typeof window !== 'undefined') window.addEventListener('online', onOnline);
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);

      cleanupRef = () => {
        started = false;
        cleanupRef = null;
        clearInterval(interval);
        if (debounceTimer !== null) { clearTimeout(debounceTimer); debounceTimer = null; }
        if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
      };
      return cleanupRef;
    }
  };

  return api;
}
```

- [ ] **Step 3: Запустить тесты и typecheck**

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/sync && npm run typecheck`
Expected: все тесты `src/sync` PASS (tokenParser 4 + yandexDisk 8 + syncEngine 9 = 21 тест). Предлагаемый коммит-текст: `feat(sync): add queued sync engine with LWW rebase, initial choice and statuses`.

---

### Task 8: Стор состояния приложения (`store.ts`), контекст и runtime-сборка

**Files:**
- Create: `src/state/store.ts`, `src/state/context.tsx`, `src/state/runtime.ts`
- Test: `src/state/store.test.ts`

**Interfaces:**
- Consumes:
  - `LocalStore`, `AuthConfig`, `createLocalStore` (`src/storage/localStore.ts`);
  - `SyncEngine`, `SyncStatus`, `createSyncEngine` (`src/sync/syncEngine.ts`);
  - `createDiskClient`, `DiskApiError` (`src/sync/yandexDisk.ts`), `createClock` (`src/domain/clock.ts`);
  - модель (`model.ts`), `dayLogic.ts` (`visibleTasks`, `activeGoalsForDate`, `getGoalValue`, `stepGoalProgress`, `upsertGoalProgress`, `round4`, `carryOverUnfinished`), `dateUtils.ts` (`addDays`, `formatLocalDate`, `isValidDateStr`), `backup.ts` (`applyBackupMerge`, `applyBackupReplace`), `tokenParser.ts` (`extractAccessToken`).
- Produces:
  - типы:
    ```ts
    export type ScreenName = 'day' | 'week' | 'goals' | 'settings';
    export interface GoalDefInput { title: string; unit: string; target: number; step: number; activeWeekdays: number[]; colorTag: ColorTag; }
    export interface PlannerUIState {
      data: PlannerData;
      facts: WorkoutFacts | null;
      selectedDate: string;
      today: string;
      screen: ScreenName;
      sync: SyncStatus;
      toast: string | null;
      undoTaskId: string | null;
      relayUrl: string;
    }
    export interface PlannerStore {
      getState(): PlannerUIState;
      subscribe(fn: () => void): () => void;
      setScreen(screen: ScreenName): void;
      setSelectedDate(date: string): void;
      shiftDate(days: number): void;
      goToToday(): void;
      addTask(title: string, timeLabel?: string): boolean;
      toggleTask(id: string): void;
      editTask(id: string, title: string, timeLabel: string): void;
      deleteTask(id: string): void;
      undoDelete(): void;
      addGoalDef(input: GoalDefInput): boolean;
      updateGoalDef(id: string, patch: Partial<GoalDefInput>): boolean;
      archiveGoalDef(id: string): void;
      restoreGoalDef(id: string): void;
      stepGoal(goalId: string, date: string, delta: number): void;
      setGoalValue(goalId: string, date: string, raw: string): boolean;
      carryOver(fromDate?: string): { moved: number; skippedDuplicates: number };
      syncNow(): Promise<void>;
      resolveInitialChoice(choice: 'merge' | 'keepDevice'): Promise<void>;
      forceUploadLocal(): Promise<void>;
      refreshFacts(): Promise<void>;
      saveAuth(clientId: string, token: string): void;
      clearAuth(): void;
      setRelayUrl(url: string): void;
      verifyConnection(): Promise<{ ok: boolean; message: string }>;
      exportJson(): string;
      prepareRestore(jsonText: string): { ok: true; itemCount: number } | { ok: false; error: string };
      confirmRestore(mode: 'merge' | 'replace'): Promise<{ ok: boolean; message: string }>;
      cancelRestore(): void;
      start(): () => void;
    }
    ```
  - `createPlannerStore(deps: { localStore: LocalStore; clock: ReturnType<typeof createClock>; syncEngine: SyncEngine; storage: Storage; readRemote?: (token: string) => Promise<PlannerData | null>; verifyTokenFn?: (auth: AuthConfig) => Promise<void>; makeUuid?: () => string; now?: () => number }): PlannerStore`. Методы замыкаются в фабрике (без `this`) — ссылки `store.subscribe` и `store.getState` можно передавать напрямую в `useSyncExternalStore`.
  - `RELAY_KEY = 'dayplanner.relayUrl'` — ключ хранения `relayUrl` в `storage` (если пусто — `''`).
  - `src/state/context.tsx`: `PlannerProvider({ store, children }: { store: PlannerStore; children: ReactNode })` — регистрирует `useEffect(() => store.start(), [store])` и даёт контекст; `usePlanner(): { state: PlannerUIState; store: PlannerStore }` — использует `useSyncExternalStore(store.subscribe, store.getState, store.getState)` и `useContext`. Если `usePlanner` вызван вне `PlannerProvider` — бросает понятную ошибку.
  - `src/state/runtime.ts`: `createAppStore(): PlannerStore` — собирает боевой стор для `main.tsx`: `localStore = createLocalStore(window.localStorage)`, `clock = createClock()`, `makeClient = (token: string) => createDiskClient({ token, relayUrl: window.localStorage.getItem(RELAY_KEY) || undefined })`, `syncEngine = createSyncEngine({ localStore, clock, makeDiskClient: makeClient })`, `readRemote` по умолчанию (читает `app:/planner-data.json` через `createDiskClient({ token })` → возвращает `PlannerData | null`; при сбое сети кидает исключение наружу в `confirmRestore('replace')`, где ловится и возвращается `{ ok: false, message: ... }`), `verifyTokenFn = (auth) => createDiskClient({ token: auth.token }).verifyToken()`.

**Поведение действий стора (для реализации и тестов):**
- При создании: `selectedDate` и `today` = `formatLocalDate(now())` (дефолт `now = () => Date.now()`); `data` из `localStore.loadData().data`; `facts` = `syncEngine.getWorkoutFacts()`; `sync` = `syncEngine.getStatus()`; `relayUrl` = `storage.getItem(RELAY_KEY) ?? ''`.
- `emit()` — перечитывает `sync = syncEngine.getStatus()` и `facts = syncEngine.getWorkoutFacts()` в объект состояния и уведомляет всех подписчиков.
- Любые локальные изменения данных вызывают `commitData(next: PlannerData)` — внутри `localStore.saveLocalData(next, { markDirty: true })`, обновление `state.data = next`, `syncEngine.notifyLocalChange()` и `emit()`.
- Валидация `GoalDefInput`: `title.trim() !== ''`, `Number.isFinite(target) && target > 0`, `Number.isFinite(step) && step > 0`, `activeWeekdays.length > 0` (пустые `unit` разрешены — превращаются в `''` после `trim()`, `activeWeekdays` очищаются от значений вне 1..7 и дедуплицируются).
- `setGoalValue(goalId, date, raw)`: `raw.trim() === ''` → `false`; парсинг `Number(raw.trim().replace(',', '.'))` — если не конечное число → `false`; иначе `value = Math.max(0, round4(v))`, `commitData` с `upsertGoalProgress` и возврат `true`.
- `deleteTask` показывает `toast: 'Задача удалена'`, `undoTaskId = id` на 5000 мс; повторное удаление другой задачи сбрасывает прежний таймер. `undoDelete` восстанавливает `deletedAt: null, updatedAt: clock.nowStamp()`, очищает тост, сохраняет через `commitData`. Тосты от `carryOver` (`undoTaskId = null`) тоже скрываются через таймер 4000 мс.
- `prepareRestore(text)` — парсит `parsePlannerData(JSON.parse(text))`, сохраняет в локальную переменную `pendingBackup` и возвращает `{ ok: true, itemCount }` (число живых задач + живых целей в бэкапе); при ошибке сбрасывает `pendingBackup = null` и возвращает `{ ok: false, error: ... }` на русском. `cancelRestore()` обнуляет `pendingBackup`.
- `confirmRestore('merge')` — `commitData(applyBackupMerge(current, pendingBackup))`, показывает тост «Бэкап объединён с текущими данными», возвращает `{ ok: true, message: ... }`.
- `confirmRestore('replace')`:
  - если нет `localStore.loadAuth()` — сразу `{ ok: false, message: 'Полная замена требует подключения к Яндекс.Диску (для защиты от возврата старых записей с другого устройства). Выберите «Объединить» или подключите Диск.' }` и ничего не меняет;
  - пытается прочитать `remote = await deps.readRemote(auth.token)`; при любом выброшенном исключении возвращает `{ ok: false, message: 'Не удалось прочитать Диск — полная замена отменена. Повторите при хорошей сети или выберите «Объединить».' }` без изменения данных;
  - при успехе вызывает `localStore.saveBackupBeforeRestore(current)`, применяет `applyBackupReplace(current, remote ?? emptyPlannerData(), backup, clock.nowStamp())`, сохраняет с `markDirty: true` и сразу запускает `await syncEngine.syncNow()` (без ожидания debounce — чтобы удаления уехали сразу), очищает `pendingBackup`, делает `emit()` и возвращает `{ ok: true, message: 'Данные заменены из бэкапа и отправлены на синхронизацию' }`.
- `verifyConnection()` — читает `auth` из `localStore` (если нет — `{ ok: false, message: 'Сначала введите и сохраните Client ID и токен.' }`); вызывает `verifyTokenFn(auth)` (или дефолтную) → успех `{ ok: true, message: 'Подключение работает: папка приложения на Яндекс.Диске доступна.' }`; ошибку `DiskApiError` ловит и возвращает `{ ok: false, message: e.message }`.
- `start()` — если уже запущен, возвращает текущую cleanup; подписывается на `syncEngine.subscribe(() => { state.sync = syncEngine.getStatus(); state.facts = syncEngine.getWorkoutFacts(); notify(); })` и на вызов `syncEngine.start()` (полученную cleanup сохраняет); ставит интервал 30 000 мс для проверки смены календарной даты: если `formatLocalDate(now()) !== state.today` и `state.selectedDate === state.today` — переводит `selectedDate` на новую дату; обновляет `state.today` и вызывает `emit()`. Cleanup снимает все подписки и интервал.

- [ ] **Step 1: Написать тесты `src/state/store.test.ts`**

Тесты используют фейковый `SyncEngine` (без сети и таймеров) и реальный `createLocalStore(window.localStorage)`:
```ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createPlannerStore } from './store';
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { SyncEngine, SyncStatus } from '../sync/syncEngine';
import { DiskApiError } from '../sync/yandexDisk';
import { emptyPlannerData, PlannerData, Task } from '../domain/model';
import { formatLocalDate } from '../domain/dateUtils';

function fakeSyncEngine(): SyncEngine & { notifyLocalChange: ReturnType<typeof vi.fn> } {
  const status: SyncStatus = { state: 'idle', message: '', lastSyncedAt: null, pending: false };
  return {
    getStatus: () => status,
    getWorkoutFacts: () => null,
    subscribe: () => () => {},
    syncNow: vi.fn(async () => {}),
    notifyLocalChange: vi.fn(),
    resolveInitialChoice: vi.fn(async () => {}),
    forceUploadLocal: vi.fn(async () => {}),
    refreshWorkoutFacts: vi.fn(async () => {}),
    start: () => () => {}
  };
}

const TODAY = formatLocalDate(Date.now());

function setup(extra: Partial<Parameters<typeof createPlannerStore>[0]> = {}) {
  const syncEngine = fakeSyncEngine();
  const storage = window.localStorage;
  const localStore = createLocalStore(storage);
  let t = 10_000;
  const clock = createClock(() => ++t, 300_000);
  let uuidN = 0;
  const store = createPlannerStore({ localStore, clock, syncEngine, storage, makeUuid: () => `id-${++uuidN}`, ...extra });
  return { store, localStore, syncEngine };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('planner store', () => {
  it('добавление задачи, переключение done и редактирование', () => {
    const { store, localStore } = setup();
    expect(store.addTask('   ')).toBe(false);
    expect(store.addTask('Купить молоко', 'Вечер')).toBe(true);
    const t = store.getState().data.tasks[0];
    expect(t.date).toBe(TODAY);
    expect(t.timeLabel).toBe('Вечер');
    store.toggleTask(t.id);
    expect(store.getState().data.tasks[0].done).toBe(true);
    expect(localStore.loadMeta().pendingChanges).toBe(true);
    store.editTask(t.id, 'Купить овсяное молоко', '');
    expect(store.getState().data.tasks[0].title).toBe('Купить овсяное молоко');
  });

  it('удаление задачи и отмена через undoDelete в течение 5 сек', () => {
    vi.useFakeTimers();
    const { store } = setup();
    store.addTask('Временная');
    const id = store.getState().data.tasks[0].id;
    store.deleteTask(id);
    expect(store.getState().data.tasks[0].deletedAt).not.toBeNull();
    expect(store.getState().undoTaskId).toBe(id);
    store.undoDelete();
    expect(store.getState().data.tasks[0].deletedAt).toBeNull();
    expect(store.getState().undoTaskId).toBeNull();

    store.deleteTask(id);
    vi.advanceTimersByTime(5100);
    expect(store.getState().undoTaskId).toBeNull(); // тост погашен
    expect(store.getState().data.tasks[0].deletedAt).not.toBeNull(); // но удаление в силе
  });

  it('цели: создание с валидацией, шаг с запятой через setGoalValue, архивирование', () => {
    const { store } = setup();
    expect(store.addGoalDef({ title: '', unit: 'л', target: 2, step: 0.25, activeWeekdays: [1], colorTag: 'blue' })).toBe(false);
    expect(store.addGoalDef({ title: 'Вода', unit: 'л', target: 2, step: 0.25, activeWeekdays: [1,2,3,4,5,6,7], colorTag: 'cyan' })).toBe(true);
    const g = store.getState().data.goalDefs[0];
    store.stepGoal(g.id, TODAY, 0.25);
    expect(store.getState().data.goalProgress[0].value).toBe(0.25);
    expect(store.setGoalValue(g.id, TODAY, '1,5')).toBe(true);
    expect(store.getState().data.goalProgress[0].value).toBe(1.5);
    expect(store.setGoalValue(g.id, TODAY, 'abc')).toBe(false);
    store.archiveGoalDef(g.id);
    expect(store.getState().data.goalDefs[0].deletedAt).not.toBeNull();
    store.restoreGoalDef(g.id);
    expect(store.getState().data.goalDefs[0].deletedAt).toBeNull();
  });

  it('перенос остатка возвращает счётчики и показывает тост с числом дублей', () => {
    const { store } = setup();
    const d = store.getState().selectedDate;
    store.addTask('Сделать отчёт');
    store.addTask('Выполненная задача');
    const doneTask = store.getState().data.tasks[1];
    store.toggleTask(doneTask.id);
    const res = store.carryOver();
    expect(res.moved).toBe(1);
    expect(res.skippedDuplicates).toBe(0);
    expect(store.getState().toast).toContain('Перенесено: 1');
    expect(store.getState().data.tasks.find((t) => t.title === 'Сделать отчёт')!.date).not.toBe(d);
    expect(store.getState().data.tasks.find((t) => t.title === 'Выполненная задача')!.date).toBe(d);
  });

  it('бэкап: prepareRestore с валидацией, merge и replace (с readRemote и tombstones)', async () => {
    const { store } = setup();
    store.addTask('Местная задача');
    const remoteData: PlannerData = { ...emptyPlannerData(), tasks: [{ id: 'r1', date: TODAY, title: 'С Диска', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null }] };

    expect(store.prepareRestore('{bad').ok).toBe(false);
    const backupObj = { ...emptyPlannerData(), tasks: [{ id: 'b1', date: TODAY, title: 'Из бэкапа', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null }] };
    const prep = store.prepareRestore(JSON.stringify(backupObj));
    expect(prep.ok).toBe(true);
    if (prep.ok) expect(prep.itemCount).toBe(1);

    // replace без авторизации на Диске отказывает и не меняет данные:
    const denied = await store.confirmRestore('replace');
    expect(denied.ok).toBe(false);
    expect(store.getState().data.tasks).toHaveLength(1);

    // merge объединяет:
    await store.confirmRestore('merge');
    expect(store.getState().data.tasks.map((t) => t.title).sort()).toEqual(['Из бэкапа', 'Местная задача']);

    // теперь replace с авторизацией и readRemote — превращает прежние записи в tombstones:
    const setup2 = setup({ readRemote: async () => remoteData });
    setup2.store.saveAuth('cid', 'my-token');
    setup2.store.prepareRestore(JSON.stringify(backupObj));
    const rep = await setup2.store.confirmRestore('replace');
    expect(rep.ok).toBe(true);
    expect(setup2.syncEngine.syncNow).toHaveBeenCalled();
    const alive = setup2.store.getState().data.tasks.filter((t) => t.deletedAt == null).map((t) => t.id);
    expect(alive).toEqual(['b1']);
    const r1 = setup2.store.getState().data.tasks.find((t) => t.id === 'r1')!;
    expect(r1.deletedAt).not.toBeNull();
  });

  it('saveAuth нормализует вставленный URL с access_token, exportJson не содержит токен', () => {
    const { store, localStore } = setup();
    store.saveAuth('client-1', 'https://oauth.yandex.ru/verification_code#access_token=tok%2D123&token_type=bearer');
    expect(localStore.loadAuth()).toEqual({ clientId: 'client-1', token: 'tok-123' });
    expect(store.exportJson()).not.toContain('tok-123');
  });

  it('setRelayUrl сохраняется в storage и отражается в state', () => {
    const { store, storage } = setup();
    store.setRelayUrl('https://my-relay.workers.dev/relay');
    expect(store.getState().relayUrl).toBe('https://my-relay.workers.dev/relay');
    expect(storage.getItem('dayplanner.relayUrl')).toBe('https://my-relay.workers.dev/relay');
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/state/store.test.ts`
Expected: FAIL — модуля `./store` нет.

- [ ] **Step 2: Реализовать `store.ts`, `context.tsx`, `runtime.ts`**

`src/state/store.ts`:
```ts
import { LocalStore, AuthConfig } from '../storage/localStore';
import { SyncEngine, SyncStatus } from '../sync/syncEngine';
import { createDiskClient } from '../sync/yandexDisk';
import { createClock } from '../domain/clock';
import {
  PlannerData, WorkoutFacts, ColorTag, emptyPlannerData, parsePlannerData
} from '../domain/model';
import {
  stepGoalProgress, upsertGoalProgress, round4, carryOverUnfinished
} from '../domain/dayLogic';
import { addDays, formatLocalDate, isValidDateStr } from '../domain/dateUtils';
import { applyBackupMerge, applyBackupReplace } from '../domain/backup';
import { extractAccessToken } from '../sync/tokenParser';

export const RELAY_KEY = 'dayplanner.relayUrl';
export type ScreenName = 'day' | 'week' | 'goals' | 'settings';

export interface GoalDefInput {
  title: string; unit: string; target: number; step: number; activeWeekdays: number[]; colorTag: ColorTag;
}

export interface PlannerUIState {
  data: PlannerData;
  facts: WorkoutFacts | null;
  selectedDate: string;
  today: string;
  screen: ScreenName;
  sync: SyncStatus;
  toast: string | null;
  undoTaskId: string | null;
  relayUrl: string;
}

export interface PlannerStore {
  getState(): PlannerUIState;
  subscribe(fn: () => void): () => void;
  setScreen(screen: ScreenName): void;
  setSelectedDate(date: string): void;
  shiftDate(days: number): void;
  goToToday(): void;
  addTask(title: string, timeLabel?: string): boolean;
  toggleTask(id: string): void;
  editTask(id: string, title: string, timeLabel: string): void;
  deleteTask(id: string): void;
  undoDelete(): void;
  addGoalDef(input: GoalDefInput): boolean;
  updateGoalDef(id: string, patch: Partial<GoalDefInput>): boolean;
  archiveGoalDef(id: string): void;
  restoreGoalDef(id: string): void;
  stepGoal(goalId: string, date: string, delta: number): void;
  setGoalValue(goalId: string, date: string, raw: string): boolean;
  carryOver(fromDate?: string): { moved: number; skippedDuplicates: number };
  syncNow(): Promise<void>;
  resolveInitialChoice(choice: 'merge' | 'keepDevice'): Promise<void>;
  forceUploadLocal(): Promise<void>;
  refreshFacts(): Promise<void>;
  saveAuth(clientId: string, token: string): void;
  clearAuth(): void;
  setRelayUrl(url: string): void;
  verifyConnection(): Promise<{ ok: boolean; message: string }>;
  exportJson(): string;
  prepareRestore(jsonText: string): { ok: true; itemCount: number } | { ok: false; error: string };
  confirmRestore(mode: 'merge' | 'replace'): Promise<{ ok: boolean; message: string }>;
  cancelRestore(): void;
  start(): () => void;
}

export function createPlannerStore(deps: {
  localStore: LocalStore;
  clock: ReturnType<typeof createClock>;
  syncEngine: SyncEngine;
  storage: Storage;
  readRemote?: (token: string) => Promise<PlannerData | null>;
  verifyTokenFn?: (auth: AuthConfig) => Promise<void>;
  makeUuid?: () => string;
  now?: () => number;
}): PlannerStore {
  const { localStore, clock, syncEngine, storage } = deps;
  const makeUuid = deps.makeUuid ?? (() => crypto.randomUUID());
  const now = deps.now ?? (() => Date.now());
  const todayInit = formatLocalDate(now());

  let state: PlannerUIState = {
    data: localStore.loadData().data,
    facts: syncEngine.getWorkoutFacts(),
    selectedDate: todayInit,
    today: todayInit,
    screen: 'day',
    sync: syncEngine.getStatus(),
    toast: null,
    undoTaskId: null,
    relayUrl: storage.getItem(RELAY_KEY) ?? ''
  };

  const listeners = new Set<() => void>();
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingBackup: PlannerData | null = null;
  let startedCleanup: (() => void) | null = null;

  function notify() {
    listeners.forEach((fn) => fn());
  }
  function emit() {
    state = { ...state, sync: syncEngine.getStatus(), facts: syncEngine.getWorkoutFacts(), data: state.data };
    notify();
  }
  function commitData(next: PlannerData) {
    localStore.saveLocalData(next, { markDirty: true });
    state = { ...state, data: next };
    syncEngine.notifyLocalChange();
    emit();
  }
  function showToast(text: string, undoTaskId: string | null, ms = 4000) {
    if (toastTimer !== null) clearTimeout(toastTimer);
    state = { ...state, toast: text, undoTaskId };
    notify();
    toastTimer = setTimeout(() => {
      toastTimer = null;
      state = { ...state, toast: null, undoTaskId: null };
      notify();
    }, ms);
  }

  function validateGoalInput(g: GoalDefInput): GoalDefInput | null {
    const title = g.title.trim();
    const activeWeekdays = [...new Set(g.activeWeekdays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b);
    if (!title || !Number.isFinite(g.target) || g.target <= 0 || !Number.isFinite(g.step) || g.step <= 0 || activeWeekdays.length === 0) return null;
    const colorTag: ColorTag = g.colorTag === 'cyan' || g.colorTag === 'green' ? g.colorTag : 'blue';
    return { title, unit: (g.unit ?? '').trim(), target: g.target, step: g.step, activeWeekdays, colorTag };
  }

  const api: PlannerStore = {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setScreen(screen) {
      state = { ...state, screen };
      notify();
    },
    setSelectedDate(date) {
      if (!isValidDateStr(date)) return;
      state = { ...state, selectedDate: date };
      notify();
    },
    shiftDate(days) {
      api.setSelectedDate(addDays(state.selectedDate, days));
    },
    goToToday() {
      state = { ...state, today: formatLocalDate(now()), selectedDate: formatLocalDate(now()) };
      notify();
    },
    addTask(title, timeLabel = '') {
      const clean = title.trim();
      if (!clean) return false;
      const stamp = clock.nowStamp();
      const next: PlannerData = {
        ...state.data,
        tasks: [...state.data.tasks, { id: makeUuid(), date: state.selectedDate, title: clean, timeLabel: timeLabel.trim(), done: false, doneAt: null, createdAt: stamp, updatedAt: stamp, deletedAt: null }]
      };
      commitData(next);
      return true;
    },
    toggleTask(id) {
      const stamp = clock.nowStamp();
      const next = {
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === id && t.deletedAt == null ? { ...t, done: !t.done, doneAt: !t.done ? stamp : null, updatedAt: stamp } : t))
      };
      commitData(next);
    },
    editTask(id, title, timeLabel) {
      const clean = title.trim();
      if (!clean) return;
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === id ? { ...t, title: clean, timeLabel: timeLabel.trim(), updatedAt: stamp } : t))
      });
    },
    deleteTask(id) {
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === id ? { ...t, deletedAt: stamp, updatedAt: stamp } : t))
      });
      showToast('Задача удалена', id, 5000);
    },
    undoDelete() {
      const uid = state.undoTaskId;
      if (!uid) return;
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === uid ? { ...t, deletedAt: null, updatedAt: stamp } : t))
      });
      if (toastTimer !== null) { clearTimeout(toastTimer); toastTimer = null; }
      state = { ...state, toast: null, undoTaskId: null };
      notify();
    },
    addGoalDef(input) {
      const valid = validateGoalInput(input);
      if (!valid) return false;
      const stamp = clock.nowStamp();
      const sortOrder = state.data.goalDefs.reduce((m, g) => Math.max(m, g.sortOrder), 0) + 1;
      commitData({
        ...state.data,
        goalDefs: [...state.data.goalDefs, { ...valid, id: makeUuid(), sortOrder, createdAt: stamp, updatedAt: stamp, deletedAt: null }]
      });
      return true;
    },
    updateGoalDef(id, patch) {
      const existing = state.data.goalDefs.find((g) => g.id === id);
      if (!existing) return false;
      const merged = { ...existing, ...patch };
      const valid = validateGoalInput(merged);
      if (!valid) return false;
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        goalDefs: state.data.goalDefs.map((g) => (g.id === id ? { ...g, ...valid, updatedAt: stamp } : g))
      });
      return true;
    },
    archiveGoalDef(id) {
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        goalDefs: state.data.goalDefs.map((g) => (g.id === id ? { ...g, deletedAt: stamp, updatedAt: stamp } : g))
      });
    },
    restoreGoalDef(id) {
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        goalDefs: state.data.goalDefs.map((g) => (g.id === id ? { ...g, deletedAt: null, updatedAt: stamp } : g))
      });
    },
    stepGoal(goalId, date, delta) {
      commitData({
        ...state.data,
        goalProgress: stepGoalProgress(state.data.goalProgress, goalId, date, delta, clock.nowStamp(), makeUuid)
      });
    },
    setGoalValue(goalId, date, raw) {
      if (!raw.trim()) return false;
      const v = Number(raw.trim().replace(',', '.'));
      if (!Number.isFinite(v)) return false;
      const value = Math.max(0, round4(v));
      commitData({
        ...state.data,
        goalProgress: upsertGoalProgress(state.data.goalProgress, goalId, date, value, clock.nowStamp(), makeUuid)
      });
      return true;
    },
    carryOver(fromDate) {
      const from = fromDate ?? state.selectedDate;
      const res = carryOverUnfinished(state.data.tasks, from, clock.nowStamp());
      if (res.moved > 0) {
        commitData({ ...state.data, tasks: res.tasks });
      }
      const text = res.moved === 0
        ? 'Нет задач для переноса (все либо выполнены, либо уже есть на следующем дне)'
        : `Перенесено: ${res.moved}${res.skippedDuplicates > 0 ? `, пропущено дублей: ${res.skippedDuplicates}` : ''}`;
      showToast(text, null, 4500);
      return { moved: res.moved, skippedDuplicates: res.skippedDuplicates };
    },
    syncNow: () => syncEngine.syncNow(),
    resolveInitialChoice: (choice) => syncEngine.resolveInitialChoice(choice),
    forceUploadLocal: () => syncEngine.forceUploadLocal(),
    refreshFacts: () => syncEngine.refreshWorkoutFacts(),
    saveAuth(clientId, token) {
      localStore.saveAuth({ clientId: clientId.trim(), token: extractAccessToken(token) });
      emit();
      void syncEngine.syncNow();
    },
    clearAuth() {
      localStore.clearAuth();
      emit();
    },
    setRelayUrl(url) {
      const clean = url.trim();
      if (clean) storage.setItem(RELAY_KEY, clean);
      else storage.removeItem(RELAY_KEY);
      state = { ...state, relayUrl: clean };
      notify();
    },
    async verifyConnection() {
      const auth = localStore.loadAuth();
      if (!auth || !auth.token || !auth.clientId) {
        return { ok: false, message: 'Сначала введите Client ID и токен и нажмите «Сохранить и подключить».' };
      }
      const verify = deps.verifyTokenFn ?? ((a: AuthConfig) => createDiskClient({ token: a.token }).verifyToken());
      try {
        await verify(auth);
        return { ok: true, message: 'Подключение работает: папка приложения на Яндекс.Диске доступна.' };
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Не удалось проверить подключение.';
        return { ok: false, message: msg };
      }
    },
    exportJson() {
      return JSON.stringify({ ...state.data, exportedAt: Date.now() }, null, 2);
    },
    prepareRestore(jsonText) {
      try {
        const parsed = parsePlannerData(JSON.parse(jsonText));
        pendingBackup = parsed;
        const itemCount = parsed.tasks.filter((t) => t.deletedAt == null).length + parsed.goalDefs.filter((g) => g.deletedAt == null).length;
        return { ok: true, itemCount };
      } catch (e) {
        pendingBackup = null;
        return { ok: false, error: 'Файл не является резервной копией планировщика (неверный JSON или версия схемы).' };
      }
    },
    async confirmRestore(mode) {
      if (!pendingBackup) return { ok: false, message: 'Файл бэкапа не выбран или не прошёл проверку.' };
      const backup = pendingBackup;
      if (mode === 'merge') {
        commitData(applyBackupMerge(state.data, backup));
        pendingBackup = null;
        showToast('Бэкап объединён с текущими данными', null, 4000);
        return { ok: true, message: 'Бэкап объединён с текущими данными.' };
      }
      const auth = localStore.loadAuth();
      if (!auth || !auth.token) {
        return { ok: false, message: 'Полная замена требует подключения к Яндекс.Диску (защита от возврата старых записей с другого устройства). Выберите «Объединить» или подключите Диск.' };
      }
      let remote: PlannerData | null = null;
      try {
        remote = deps.readRemote ? await deps.readRemote(auth.token) : null;
      } catch {
        return { ok: false, message: 'Не удалось прочитать Диск — полная замена отменена. Повторите при хорошей сети или выберите «Объединить».' };
      }
      localStore.saveBackupBeforeRestore(state.data);
      const replaced = applyBackupReplace(state.data, remote ?? emptyPlannerData(), backup, clock.nowStamp());
      commitData(replaced);
      pendingBackup = null;
      await syncEngine.syncNow();
      emit();
      return { ok: true, message: 'Данные заменены из бэкапа и отправлены на синхронизацию.' };
    },
    cancelRestore() {
      pendingBackup = null;
    },
    start() {
      if (startedCleanup) return startedCleanup;
      const unsubSync = syncEngine.subscribe(() => emit());
      const stopSync = syncEngine.start();
      const dayTimer = setInterval(() => {
        const curToday = formatLocalDate(now());
        if (curToday !== state.today) {
          const selectedWasToday = state.selectedDate === state.today;
          state = { ...state, today: curToday, selectedDate: selectedWasToday ? curToday : state.selectedDate };
          emit();
        }
      }, 30_000);
      startedCleanup = () => {
        unsubSync();
        stopSync();
        clearInterval(dayTimer);
        startedCleanup = null;
      };
      return startedCleanup;
    }
  };

  return api;
}
```

`src/state/context.tsx`:
```tsx
import React, { createContext, useContext, useEffect, useSyncExternalStore, ReactNode } from 'react';
import { PlannerStore, PlannerUIState } from './store';

const Ctx = createContext<PlannerStore | null>(null);

export function PlannerProvider({ store, children }: { store: PlannerStore; children: ReactNode }) {
  useEffect(() => store.start(), [store]);
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function usePlanner(): { state: PlannerUIState; store: PlannerStore } {
  const store = useContext(Ctx);
  if (!store) throw new Error('usePlanner должен вызываться внутри PlannerProvider');
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return { state, store };
}
```

`src/state/runtime.ts`:
```ts
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { createSyncEngine, PLANNER_FILE } from '../sync/syncEngine';
import { createDiskClient } from '../sync/yandexDisk';
import { parsePlannerData, PlannerData } from '../domain/model';
import { createPlannerStore, PlannerStore, RELAY_KEY } from './store';

export function createAppStore(): PlannerStore {
  const localStore = createLocalStore(window.localStorage);
  const clock = createClock();
  const syncEngine = createSyncEngine({
    localStore,
    clock,
    makeDiskClient: (token) => createDiskClient({ token, relayUrl: window.localStorage.getItem(RELAY_KEY) || undefined })
  });
  return createPlannerStore({
    localStore,
    clock,
    syncEngine,
    storage: window.localStorage,
    readRemote: async (token) => {
      const client = createDiskClient({ token, relayUrl: window.localStorage.getItem(RELAY_KEY) || undefined });
      const res = await client.readFileJson(PLANNER_FILE);
      return res.exists && res.data != null ? parsePlannerData(res.data) : null;
    }
  });
}
```
Импортируемый тип `PlannerData` в `runtime.ts` используется (`PlannerData | null`).

- [ ] **Step 3: Запустить тесты и typecheck**

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/state && npm run typecheck`
Expected: 7 тестов стора PASS, typecheck чистый. Предлагаемый коммит-текст: `feat(state): add planner store actions, undo, backup flows and React context`.

---

### Task 9: UI-компоненты дня и экран `DayView` (с компонентными тестами)

**Files:**
- Create:
  - `src/ui/formatters.ts`
  - `src/ui/SyncIndicator.tsx`
  - `src/ui/ProgressRing.tsx`
  - `src/ui/Heatmap.tsx`
  - `src/ui/WeekStrip.tsx`
  - `src/ui/GoalCard.tsx`
  - `src/ui/GoalForm.tsx`
  - `src/ui/TaskList.tsx`
  - `src/ui/WorkoutCard.tsx`
  - `src/ui/DayView.tsx`
- Test: `src/ui/dayView.test.tsx`

**Interfaces:**
- Consumes: `usePlanner()` из `src/state/context.tsx` (`state`, `store`), функции из `dayLogic.ts` и `stats.ts`, модель (`GoalDef`, `GoalProgress`, `Task`, `WorkoutFacts`, `ColorTag`).
- Produces (каждый компонент — default или named export, точные props):
  - `src/ui/formatters.ts`:
    - `formatDateRuLong(date: string): string` — например `'30 декабря'` (использует `dayStartMs` + `Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })`), `weekdayRuShort(date: string): string` — `'пн'`, `'вт'` и т.д. в нижнем регистре из массива `['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][dayOfWeekISO(date)-1].toLowerCase()` (фиксированный массив, детерминированный), `weekdayRuFull(date: string): string` — `'Среда'` и т.д. (`['Понедельник',...][dayOfWeekISO-1]`), `formatNumberRu(n: number): string` — разделитель тысяч пробелом и запятая для дробной части: реализация `Number(n.toFixed(4)).toLocaleString('ru-RU').replace(/[\u00A0\u202F]/g, ' ')` — неразрывный пробел от Intl заменяется обычным U+0020 (для 6240 даст `'6 240'`, для 0.25 — `'0,25'`).
  - `SyncIndicator` (`props: {}` — берёт данные из `usePlanner()`): кнопка класса `pill` (`ok` при `sync.state === 'synced'`, `warn` при `pending`/`offline`/`idle`, `err` при `error`/`reauth`/`needsChoice`, иначе `''`), `onClick` вызывает `store.syncNow()`. Текст внутри кнопки: `Я.Диск · синхронизировано` при `synced`, `Синхр.…` при `syncing`, `Изменения на устройстве` при `pending`, `Офлайн` при `offline`, `Войти в Диск заново` при `reauth`, `Ошибка синхр.` при `error`, `Нужен выбор` при `needsChoice`, `Не подключено` при `idle`. Атрибут `title={state.sync.message}`.
  - `ProgressRing({ percent, total, done }: { percent: number; total: number; done: number })` — рендерит SVG 110×110 с двумя `<circle>` (радиус 46, `strokeDasharray = 2*Math.PI*46`, `strokeDashoffset` по `percent`) и центральным текстом `{percent}%`. Атрибут `role="img"` и `aria-label={`Прогресс дня ${percent}%`}` на контейнере.
  - `Heatmap({ cells }: { cells: { date: string; percent: number; level: 0|1|2|3|4 }[] })` — `<div className="hm">` с 28 `<i>` элементами, цвет фона по `level` из массива `['#EDF1F6', '#DBEAFE', '#93C5FD', '#3B82F6', '#1D4ED8']`, каждый с атрибутом `title={`${c.date}: ${c.percent}%`}`. Возвращает также легенду «меньше / больше» под сеткой.
  - `WeekStrip` — без props, использует `usePlanner()`: рендерит `<div className="days-strip">` с 7 `<button type="button" className={'d-chip' + (c.date === state.selectedDate ? ' today' : '')}>`, внутри `<div className="dn">` (`Пн`..`Вс` из массива `['Пн','Вт','Ср','Чт','Пт','Сб','Вс']`) и `<div className="dp">` (`c.showPercent ? `${c.percent}%` : '·'`). Клик вызывает `store.setSelectedDate(c.date)`. Для тестов кнопке ставится `aria-label={`День ${c.date}, ${c.showPercent ? c.percent + '%' : 'без данных'}`}`.
  - `GoalCard({ goal, value }: { goal: GoalDef; value: number })` — использует `usePlanner()`:
    - вычисляет `done = isGoalDone(goal, value)`, `pct = Math.min(100, goal.target > 0 ? Math.round(100 * value / goal.target) : 0)`;
    - верхняя строка `.goal-top`: `<span className="g-name">` с `<i className="g-dot" style={{ background: dotColor }} />` и текстом `goal.title`; кнопка-число `<button type="button" className="g-val" title="Ввести точное значение">` содержащая `<strong>{formatNumberRu(value)}</strong> <span>/ {formatNumberRu(goal.target)} {goal.unit}</span>` и (при `done`) рядом в заголовке `<span className="chip-ok">✓</span>`;
    - при клике на `.g-val` открывается инлайн-поле ввода: `<input aria-label={`Точное значение: ${goal.title}`} defaultValue={String(value).replace('.', ',')} />` и кнопка «ОК» (`type="button"`) — по нажатию «ОК» вызывается `store.setGoalValue(goal.id, state.selectedDate, inputValue)`, при успехе закрывается поле, при `false` остаётся открытым с текстом ошибки `Введите число (например, 12 или 0,5)`;
    - полоса `<div className="bar"><i style={{ width: `${pct}%`, background: done ? '#16A34A' : barGradient }} /></div>`, где `barGradient` — `linear-gradient(90deg, #1D4ED8, #38BDF8)` для `blue`, `linear-gradient(90deg, #0891B2, #22D3EE)` для `cyan`, `linear-gradient(90deg, #16A34A, #4ADE80)` для `green`; `dotColor` — `#1D4ED8`, `#0891B2`, `#16A34A` соответственно (при `done` — `#16A34A`);
    - кнопки `.g-actions`: `<button type="button" className="btn sm primary" aria-label={`Увеличить ${goal.title}`}>` с текстом `+{formatNumberRu(goal.step)}{goal.unit ? ' ' + goal.unit : ''}` (если суммарная длина строки > 14 символов — только `+{formatNumberRu(goal.step)}`), вызывает `store.stepGoal(goal.id, state.selectedDate, goal.step)`; `<button type="button" className="btn sm" disabled={value <= 0} aria-label={`Уменьшить ${goal.title}`}>` с текстом `−{formatNumberRu(goal.step)}`, вызывает `store.stepGoal(goal.id, state.selectedDate, -goal.step)`.
  - `GoalForm({ onDone }: { onDone: () => void })` — форма создания цели внутри `.card-body`:
    - состояние полей: `title` (`''`), `target` (`'10'`), `unit` (`'мин'`), `step` (`'5'`), `weekdays` (`number[]` по умолчанию `[1,2,3,4,5,6,7]`), `colorTag` (`'blue'`), `error` (`''`);
    - поля `<input>` с `aria-label`: `Название цели`, `Целевое значение`, `Единица измерения`, `Шаг кнопки`; кнопки дней недели `Пн Вт Ср Чт Пт Сб Вс` (`type="button"`, переключают день в `weekdays`), выбор цвета маркера тремя кнопками `Синий`, `Циан`, `Зелёный`;
    - кнопка «Сохранить цель» (`type="submit"` на `<form>`): при `onSubmit` (`e.preventDefault()`) парсит `Number(target.replace(',', '.'))` и `Number(step.replace(',', '.'))` и вызывает `store.addGoalDef({ title, unit, target, step, activeWeekdays: weekdays, colorTag })`; если вернул `false` — ставит `error = 'Проверьте название, цель (> 0), шаг (> 0) и хотя бы один день недели'`, не вызывает `onDone`; если `true` — вызывает `onDone()`.
  - `TaskList` — без props, использует `usePlanner()`:
    - заголовок `.card-h`: `Задачи на день` и `<span className="mono">{doneCount} / {tasks.length}</span>`;
    - рендерит `visibleTasks(state.data.tasks, state.selectedDate)`; каждая строка `.task` (`className={... (t.done ? 'done' : '')}`):
      - `<button type="button" className="cb" aria-label={`Задача ${t.title}`} aria-pressed={t.done} onClick={() => store.toggleTask(t.id)}>{t.done ? '✓' : ''}</button>`;
      - в режиме редактирования (`editingId === t.id`) — два `<input>` (`defaultValue` названия с `aria-label="Название задачи"` и метки времени с `aria-label="Метка времени задачи"`) и кнопки «Сохранить» (вызывает `store.editTask(t.id, ...)` и сбрасывает `editingId`, если название непустое) и «Отмена» (сбрасывает `editingId`); в обычном режиме — `<span className="t-name">{t.title}</span>` + (если `t.timeLabel` — `<span className="t-tag">{t.timeLabel}</span>`) + `.inline-actions` с кнопками `aria-label={`Изменить ${t.title}`}` (текст `✎`) и `aria-label={`Удалить ${t.title}`}` (текст `✕`, вызывает `store.deleteTask(t.id)`);
    - под списком `.add-row`: `<form onSubmit={...} className="form-row">` с `<input placeholder="Название задачи" aria-label="Новая задача" value={title} onChange={...} />` (класс flex 2 — inline style `style={{ flex: 2 }}`), `<input placeholder="Время (необяз.)" aria-label="Время задачи" value={time} ... />` и `<button type="submit" className="btn primary sm">Добавить</button>`; по submit вызывает `store.addTask(title, time)` и при `true` очищает оба поля.
  - `WorkoutCard({ date }: { date: string })` — использует `usePlanner()`:
    - берёт `facts = state.facts`; вычисляет `factsList = workoutsOnDate(facts, date)`, `reminder = workoutReminderForDate(facts, date)`;
    - если `factsList.length === 0 && !hasWorkoutItem(facts, date)` — возвращает `null` (никакого пустого блока);
    - определяет `isAndroid = /Android/i.test(navigator.userAgent)` (внутри компонента — читается при каждом рендере, ок);
    - если `factsList.length > 0`:
      - берёт последнюю тренировку `last = factsList[factsList.length - 1]`;
      - карточка `<section className="workout done" aria-label="Тренировка дня">`;
      - верхняя строка (`display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap`): `<div className="w-tag">Интеграция · Тренировки</div>` + `<span className="chip-ok">✓ Засчитана автоматически</span>`;
      - `<div className="w-title">{last.title}</div>`;
      - подзаголовок `.w-sub`: `(hasWorkoutItem(facts, date) ? 'По плану на сегодня (по расписанию)' : 'Тренировка вне расписания')` + (если `factsList.length > 1` — ` · + ещё ${factsList.length - 1} за день`); при `factsList.length > 1` ниже маленький список остальных тренировок (или общий список в раскрывающемся `<details>` — проще: если > 1, под метриками показать одну строку перечня названий остальных тренировок);
      - `.w-metrics`: три `<div><b>{formatNumberRu(Math.round(last.durationSec / 60))} мин</b><span>длительность</span></div>`, `<div><b>{formatNumberRu(Math.round(last.tonnageKg))} кг</b><span>тоннаж</span></div>`, `<div><b>{last.recordsCount}</b><span>рекордов</span></div>`;
      - если `isAndroid` — ссылка `<a className="btn sm" href="workoutapp://open">Открыть в приложении ↗</a>` (как `display:inline-flex` — класс `.btn` уже inline-flex).
    - если факта нет, но `hasWorkoutItem` истинно:
      - карточка `<section className="workout" aria-label="Тренировка дня">`;
      - верхняя строка: `<div className="w-tag">Интеграция · Тренировки</div>` + (если `reminder` — `<span className="chip-plan">План {formatTimeHM(reminder.hour, reminder.minute)}</span>`);
      - `<div className="w-title">Тренировка</div>`;
      - `<div className="w-sub">По напоминанию из приложения «Тренировки»{reminder ? ` · время ${formatTimeHM(reminder.hour, reminder.minute)}` : ''}</div>`;
      - если `isAndroid` — `<a className="btn sm" href="workoutapp://open">Открыть в приложении ↗</a>`; если НЕ Android — никакой кнопки (только подсказка в `.w-sub` не нужна).
  - `DayView` — без props, использует `usePlanner()`:
    - вычисляет `dayProgress(...)`, `weekStrip(...)` для полосы, `currentStreak(...)`, `heatmapData(...)` и `activeGoalsForDate(state.data.goalDefs, state.selectedDate)` с `getGoalValue`;
    - структура DOM по утверждённому макету:
      - `<div className="datebar">`: левая часть — `<div className="d-label">` (`{weekdayRuFull(date).toUpperCase()}`), `<div className="d-big">` (`formatDateRuLong(date)`), правая `.date-controls`: кнопки `←` (`aria-label="Предыдущий день"`, `store.shiftDate(-1)`), `Сегодня` (`store.goToToday()`), `→` (`aria-label="Следующий день"`, `store.shiftDate(1)`);
      - `<WeekStrip />`;
      - `<div className="grid-day">`: левая `<div className="col">` — карточка «Прогресс дня» с `<ProgressRing>` и текстом «Осталось N пунктов» (при `total === 0` — «День свободен» / «Пунктов плана: 0»), `.metrics` со строками `Задачи {taskDone}/{taskTotal}`, `Цели с прогрессом {goalDone}/{goalTotal}`, `Серия дней {streak} дн.` и кнопкой «Перенести остаток →» в подвале карточки (`onClick` вызывает `store.carryOver()`, `disabled` когда нет невыполненных задач на дату); ниже карточка «Активность» с `<Heatmap cells={heatmap} />`. Если `state.screen` рендерится в `DayView` — на мобильном компактная полоса прогресса сверху? Для простоты и единообразия на телефоне карточка «Прогресс дня» рендерится первой внутри `.grid-day` (в CSS `.grid-day` одноколоночный — левая колонка с «Прогрессом дня» и «Активностью» встанет над правой колонкой; чтобы карточка тренировки и цели были выше большой карты активности на телефоне — на мобильных `<Heatmap>` и статистика карточки прогресса должны быть компактнее: оставим левую колонку первой, но в CSS на мобильных скрываем карточку «Активность» внутри `DayView` классом `desktop-only`? Тогда на телефоне тепловая карта доступна на вкладке «Неделя» — это логично и повторяет макет телефона, где карты активности нет!). Решение: блок карточки «Активность» в `DayView` оборачиваем в `<div className="desktop-only">...</div>` (на ПК видна слева, на телефоне — в «Неделе»), а кольцо прогресса на мобильном компактно (его карточка сверху).
      - правая `<div className="col">` — `<WorkoutCard date={state.selectedDate} />`, карточка «Цели с прогрессом» (`<GoalCard>` для каждой активной цели, внизу `.add-row` — либо кнопка «+ Добавить цель с прогрессом» (`type="button"`, `className="btn sm"`, показывает `<GoalForm onDone={() => setShowGoalForm(false)} />` при клике), либо сам `<GoalForm>`), и `<TaskList />`.
  - `ToastHost` (экспортируется из `src/ui/DayView.tsx` как named export `ToastHost`): если `state.toast` — рендерит `<div className="toast" role="status">` с текстом `state.toast` и (если `state.undoTaskId` —) кнопкой «Отменить» (`onClick={() => store.undoDelete()}`).

- [ ] **Step 1: Написать компонентные тесты `src/ui/dayView.test.tsx`**

В тестах создаём реальный `store` через `createPlannerStore` с фейковым `syncEngine` (без сетевых вызовов) и рендерим с `PlannerProvider`. Таймеры — реальные (с `store.start()` из `PlannerProvider` на время жизни теста; `unmount` в cleanup из `@testing-library/react` вызывается в `src/test/setup.ts` автоматически после каждого теста → `useEffect` cleanup вызывает `store.start()` cleanup, отключая таймеры!). Чтобы `PlannerProvider` не дёргал сеть — `syncEngine.start()` фейковый, возвращающий `() => {}`.

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { createPlannerStore, PlannerStore } from '../state/store';
import { PlannerProvider } from '../state/context';
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { SyncEngine } from '../sync/syncEngine';
import { DayView, ToastHost } from './DayView';
import { formatNumberRu } from './formatters';
import { WorkoutFacts } from '../domain/model';
import { formatLocalDate } from '../domain/dateUtils';

function makeTestStore(facts: WorkoutFacts | null = null): PlannerStore {
  const idle = { state: 'idle' as const, message: '', lastSyncedAt: null, pending: false };
  const fakeSync: SyncEngine = {
    getStatus: () => idle,
    getWorkoutFacts: () => facts,
    subscribe: () => () => {},
    syncNow: async () => {},
    notifyLocalChange: () => {},
    resolveInitialChoice: async () => {},
    forceUploadLocal: async () => {},
    refreshWorkoutFacts: async () => {},
    start: () => () => {}
  };
  window.localStorage.clear();
  const localStore = createLocalStore(window.localStorage);
  return createPlannerStore({
    localStore, clock: createClock(), syncEngine: fakeSync, storage: window.localStorage, makeUuid: (() => { let n = 0; return () => `u-${++n}`; })()
  });
}

function renderDay(store: PlannerStore) {
  return render(<PlannerProvider store={store}><DayView /><ToastHost /></PlannerProvider>);
}

describe('DayView UI', () => {
  it('добавляет задачу, отмечает её и переключается на другой день стрелками', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.type(screen.getByLabelText('Новая задача'), 'Позвонить маме');
    await user.click(screen.getByRole('button', { name: 'Добавить' }));
    expect(screen.getByText('Позвонить маме')).toBeInTheDocument();

    const before = store.getState().selectedDate;
    await user.click(screen.getByLabelText('Следующий день'));
    expect(screen.queryByText('Позвонить маме')).toBeNull(); // на завтра этой задачи нет
    await user.click(screen.getByLabelText('Предыдущий день'));
    expect(store.getState().selectedDate).toBe(before);

    await user.click(screen.getByRole('button', { name: 'Задача Позвонить маме' }));
    expect(store.getState().data.tasks[0].done).toBe(true);
  });

  it('удаление задачи показывает тост с Отменить, который возвращает задачу', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.type(screen.getByLabelText('Новая задача'), 'Удаляемая');
    await user.click(screen.getByRole('button', { name: 'Добавить' }));
    await user.click(screen.getByRole('button', { name: 'Удалить Удаляемая' }));
    expect(screen.queryByText('Удаляемая')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Отменить' }));
    expect(screen.getByText('Удаляемая')).toBeInTheDocument();
  });

  it('создаёт цель с прогрессом через форму, меняет прогресс кнопкой шага и вводом с запятой', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.click(screen.getByRole('button', { name: '+ Добавить цель с прогрессом' }));
    await user.clear(screen.getByLabelText('Название цели'));
    await user.type(screen.getByLabelText('Название цели'), 'Вода');
    await user.clear(screen.getByLabelText('Целевое значение'));
    await user.type(screen.getByLabelText('Целевое значение'), '2');
    await user.clear(screen.getByLabelText('Единица измерения'));
    await user.type(screen.getByLabelText('Единица измерения'), 'л');
    await user.clear(screen.getByLabelText('Шаг кнопки'));
    await user.type(screen.getByLabelText('Шаг кнопки'), '0,25');
    await user.click(screen.getByRole('button', { name: 'Сохранить цель' }));

    expect(screen.getByText('Вода')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Увеличить Вода' }));
    expect(store.getState().data.goalProgress[0].value).toBe(0.25);

    await user.click(screen.getByTitle('Ввести точное значение'));
    const input = screen.getByLabelText('Точное значение: Вода');
    await user.clear(input);
    await user.type(input, '1,5');
    await user.click(screen.getByRole('button', { name: 'ОК' }));
    expect(store.getState().data.goalProgress[0].value).toBe(1.5);
  });

  it('блокирует сохранение невалидной цели (цель 0) и показывает ошибку', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.click(screen.getByRole('button', { name: '+ Добавить цель с прогрессом' }));
    await user.type(screen.getByLabelText('Название цели'), 'Нулевая');
    await user.clear(screen.getByLabelText('Целевое значение'));
    await user.type(screen.getByLabelText('Целевое значение'), '0');
    await user.click(screen.getByRole('button', { name: 'Сохранить цель' }));
    expect(screen.getByText(/Проверьте название, цель/)).toBeInTheDocument();
    expect(store.getState().data.goalDefs).toHaveLength(0);
  });

  it('карточка тренировки: план по расписанию, факт и кнопка открытия только на Android', async () => {
    const store = makeTestStore(null);
    const today = formatLocalDate(Date.now());
    const dow = ((new Date(today).getDay() + 6) % 7) + 1;
    const factsPlan: WorkoutFacts = {
      format: 'WorkoutFacts', version: 1, exportedAt: 'x',
      reminders: [{ dayOfWeek: dow, hour: 18, minute: 30, enabled: true }], recentWorkouts: []
    };
    const s1 = makeTestStore(factsPlan);
    const origUa = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Windows NT 10.0) Chrome', configurable: true });
    const r1 = renderDay(s1);
    expect(screen.getByText('План 18:30')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Открыть в приложении/ })).toBeNull();
    r1.unmount();

    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 13) Huawei', configurable: true });
    const factsDone: WorkoutFacts = {
      ...factsPlan,
      recentWorkouts: [{ id: 1, title: 'Верх', templateName: 'Верх', date: today, startedAt: null, finishedAt: null, durationSec: 3240, tonnageKg: 6240, recordsCount: 1, doneSets: 18, exerciseCount: 5 }]
    };
    const s2 = makeTestStore(factsDone);
    renderDay(s2);
    expect(screen.getByText('✓ Засчитана автоматически')).toBeInTheDocument();
    expect(screen.getByText('Верх')).toBeInTheDocument();
    expect(screen.getByText('6 240 кг')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Открыть в приложении/ }).getAttribute('href')).toBe('workoutapp://open');
    Object.defineProperty(navigator, 'userAgent', { value: origUa, configurable: true });
  });

  it('formatNumberRu форматирует тысячи и дроби по-русски', () => {
    expect(formatNumberRu(6240)).toBe('6 240');
    expect(formatNumberRu(0.25)).toBe('0,25');
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/ui/dayView.test.tsx`
Expected: FAIL — файлов `./DayView` и `./formatters` нет.

- [ ] **Step 2: Реализовать UI-модули задачи 9**

`src/ui/formatters.ts`:
```ts
import { dayStartMs, dayOfWeekISO } from '../domain/dateUtils';

const SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const FULL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
export const WEEKDAY_SHORT = SHORT;

export function formatDateRuLong(date: string): string {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(dayStartMs(date));
}
export function weekdayRuShort(date: string): string {
  return SHORT[dayOfWeekISO(date) - 1].toLowerCase();
}
export function weekdayRuFull(date: string): string {
  return FULL[dayOfWeekISO(date) - 1];
}
export function formatNumberRu(n: number): string {
  return Number(n.toFixed(4)).toLocaleString('ru-RU').replace(/[\u00A0\u202F]/g, ' ');
}
```

`src/ui/SyncIndicator.tsx`:
```tsx
import { usePlanner } from '../state/context';

export function SyncIndicator() {
  const { state, store } = usePlanner();
  const s = state.sync;
  const cls = s.state === 'synced' ? 'pill ok' : (s.state === 'error' || s.state === 'reauth' || s.state === 'needsChoice') ? 'pill err' : (s.state === 'idle' ? 'pill' : 'pill warn');
  const label =
    s.state === 'synced' ? 'Я.Диск · синхронизировано' :
    s.state === 'syncing' ? 'Синхр.…' :
    s.state === 'pending' ? 'Изменения на устройстве' :
    s.state === 'offline' ? 'Офлайн' :
    s.state === 'reauth' ? 'Войти в Диск заново' :
    s.state === 'error' ? 'Ошибка синхр.' :
    s.state === 'needsChoice' ? 'Нужен выбор' : 'Не подключено';
  return (
    <button type="button" className={cls} title={s.message} onClick={() => { void store.syncNow(); }}>
      <i />{label}
    </button>
  );
}
```

`src/ui/ProgressRing.tsx`:
```tsx
export function ProgressRing({ percent, total, done }: { percent: number; total: number; done: number }) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.min(100, Math.max(0, percent)) / 100);
  return (
    <div className="ring-box" style={{ justifyContent: 'center' }}>
      <svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={`Прогресс дня ${percent}%`}>
        <circle cx="56" cy="56" r={r} fill="none" stroke="#EDF1F7" strokeWidth="9" />
        <circle cx="56" cy="56" r={r} fill="none" stroke="#1D4ED8" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={offset} transform="rotate(-90 56 56)" />
        <text x="56" y="62" textAnchor="middle" className="ring-pct">{percent}%</text>
      </svg>
      <div>
        <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{done} из {total}</div>
        <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{total === 0 ? 'План пуст' : total - done === 0 ? 'Всё сделано!' : `Осталось: ${total - done}`}</div>
      </div>
    </div>
  );
}
```

`src/ui/Heatmap.tsx`:
```tsx
const COLORS = ['#EDF1F6', '#DBEAFE', '#93C5FD', '#3B82F6', '#1D4ED8'];

export function Heatmap({ cells }: { cells: { date: string; percent: number; level: 0 | 1 | 2 | 3 | 4 }[] }) {
  return (
    <div>
      <div className="hm">
        {cells.map((c) => (
          <i key={c.date} style={{ background: COLORS[c.level] }} title={`${c.date}: ${c.percent}%`} />
        ))}
      </div>
      <div className="mono muted" style={{ display: 'flex', justifyContent: 'space-between', padding: '0 16px 14px', fontSize: 10 }}>
        <span>меньше</span><span>больше</span>
      </div>
    </div>
  );
}
```

`src/ui/WeekStrip.tsx`:
```tsx
import { usePlanner } from '../state/context';
import { weekStrip } from '../domain/stats';
import { WEEKDAY_SHORT } from './formatters';

export function WeekStrip() {
  const { state, store } = usePlanner();
  const cells = weekStrip(state.data.goalDefs, state.data.tasks, state.data.goalProgress, state.selectedDate, state.today, state.facts);
  return (
    <div className="days-strip">
      {cells.map((c, i) => (
        <button
          key={c.date}
          type="button"
          className={'d-chip' + (c.date === state.selectedDate ? ' today' : '')}
          aria-label={`День ${c.date}, ${c.showPercent ? c.percent + '%' : 'без данных'}`}
          onClick={() => store.setSelectedDate(c.date)}
        >
          <div className="dn" style={c.date === state.selectedDate ? { color: 'var(--accent)' } : undefined}>{WEEKDAY_SHORT[i]}</div>
          <div className="dp" style={!c.showPercent || c.percent === 0 && c.date > state.today ? { color: 'var(--muted)' } : undefined}>
            {c.showPercent ? `${c.percent}%` : '·'}
          </div>
        </button>
      ))}
    </div>
  );
}
```

`src/ui/GoalCard.tsx`:
```tsx
import { useState, FormEvent } from 'react';
import { GoalDef } from '../domain/model';
import { usePlanner } from '../state/context';
import { isGoalDone } from '../domain/dayLogic';
import { formatNumberRu } from './formatters';

const COLORS: Record<string, { dot: string; grad: string }> = {
  blue: { dot: '#1D4ED8', grad: 'linear-gradient(90deg, #1D4ED8, #38BDF8)' },
  cyan: { dot: '#0891B2', grad: 'linear-gradient(90deg, #0891B2, #22D3EE)' },
  green: { dot: '#16A34A', grad: 'linear-gradient(90deg, #16A34A, #4ADE80)' }
};

export function GoalCard({ goal, value }: { goal: GoalDef; value: number }) {
  const { state, store } = usePlanner();
  const done = isGoalDone(goal, value);
  const pct = goal.target > 0 ? Math.min(100, Math.round((100 * value) / goal.target)) : 0;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState(false);
  const palette = done ? { dot: '#16A34A', grad: '#16A34A' } : (COLORS[goal.colorTag] ?? COLORS.blue);

  const stepLabel = `+${formatNumberRu(goal.step)}${goal.unit && `+${formatNumberRu(goal.step)} ${goal.unit}`.length <= 14 ? ` ${goal.unit}` : ''}`;
  const minusLabel = `−${formatNumberRu(goal.step)}`;

  function submitValue(e: FormEvent) {
    e.preventDefault();
    const ok = store.setGoalValue(goal.id, state.selectedDate, draft);
    if (ok) { setEditing(false); setErr(false); } else { setErr(true); }
  }

  return (
    <div className={'goal' + (done ? ' done' : '')} data-testid={`goal-${goal.id}`}>
      <div className="goal-top">
        <span className="g-name">
          <i className="g-dot" style={{ background: palette.dot }} />
          {goal.title}
          {done && <span className="chip-ok" style={{ marginLeft: 4 }}>✓</span>}
        </span>
        {editing ? (
          <form className="form-row" onSubmit={submitValue} style={{ maxWidth: 210 }}>
            <input aria-label={`Точное значение: ${goal.title}`} value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus style={{ minHeight: 32 }} />
            <button type="submit" className="btn sm primary fit">ОК</button>
          </form>
        ) : (
          <button type="button" className="g-val" title="Ввести точное значение" onClick={() => { setDraft(String(value).replace('.', ',')); setErr(false); setEditing(true); }}>
            <strong>{formatNumberRu(value)}</strong> <span>/ {formatNumberRu(goal.target)} {goal.unit}</span>
          </button>
        )}
      </div>
      {err && <div style={{ color: 'var(--err)', fontSize: 12, marginBottom: 6 }}>Введите число (например, 12 или 0,5)</div>}
      <div className="bar"><i style={{ width: `${pct}%`, background: palette.grad }} /></div>
      <div className="g-actions">
        <button type="button" className="btn sm primary" aria-label={`Увеличить ${goal.title}`} onClick={() => store.stepGoal(goal.id, state.selectedDate, goal.step)}>
          {stepLabel}
        </button>
        <button type="button" className="btn sm" disabled={value <= 0} aria-label={`Уменьшить ${goal.title}`} onClick={() => store.stepGoal(goal.id, state.selectedDate, -goal.step)}>
          {minusLabel}
        </button>
      </div>
    </div>
  );
}
```

`src/ui/GoalForm.tsx`:
```tsx
import { useState, FormEvent } from 'react';
import { ColorTag } from '../domain/model';
import { usePlanner } from '../state/context';

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function GoalForm({ onDone, initial }: { onDone: (saved: boolean) => void; initial?: Partial<GoalFormValues> }) {
  const { store } = usePlanner();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [target, setTarget] = useState(initial?.target ?? '10');
  const [unit, setUnit] = useState(initial?.unit ?? 'мин');
  const [step, setStep] = useState(initial?.step ?? '5');
  const [weekdays, setWeekdays] = useState<number[]>(initial?.activeWeekdays ?? [1, 2, 3, 4, 5, 6, 7]);
  const [colorTag, setColorTag] = useState<ColorTag>(initial?.colorTag ?? 'blue');
  const [error, setError] = useState('');

  function toggleDay(d: number) {
    setWeekdays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = Number(target.trim().replace(',', '.'));
    const st = Number(step.trim().replace(',', '.'));
    const ok = store.addGoalDef({ title, unit, target: t, step: st, activeWeekdays: weekdays, colorTag });
    if (!ok) {
      setError('Проверьте название, цель (> 0), шаг (> 0) и выберите хотя бы один день недели');
      onDone(false);
      return;
    }
    onDone(true);
  }

  return (
    <form className="card-body" onSubmit={submit}>
      <div className="field">
        <label htmlFor="gf-title">Название</label>
        <input id="gf-title" aria-label="Название цели" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например, Чтение" />
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="gf-target">Цель</label>
          <input id="gf-target" aria-label="Целевое значение" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="gf-unit">Единица</label>
          <input id="gf-unit" aria-label="Единица измерения" value={unit} onChange={(e) => setUnit(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="gf-step">Шаг</label>
          <input id="gf-step" aria-label="Шаг кнопки" value={step} onChange={(e) => setStep(e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label>Дни недели</label>
        <div className="wd-row">
          {WD.map((label, i) => {
            const d = i + 1;
            return (
              <button key={d} type="button" className={'wd-btn' + (weekdays.includes(d) ? ' on' : '')} onClick={() => toggleDay(d)}>
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="field">
        <label>Маркер цвета</label>
        <div className="g-actions">
          {([['blue', 'Синий'], ['cyan', 'Циан'], ['green', 'Зелёный']] as [ColorTag, string][]).map(([val, label]) => (
            <button key={val} type="button" className={'btn sm' + (colorTag === val ? ' primary' : '')} onClick={() => setColorTag(val)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <div style={{ color: 'var(--err)', fontSize: 12, marginBottom: 10 }}>{error}</div>}
      <div className="g-actions">
        <button type="submit" className="btn primary sm">Сохранить цель</button>
      </div>
    </form>
  );
}
export interface GoalFormValues { title: string; target: string; unit: string; step: string; activeWeekdays: number[]; colorTag: ColorTag; }
```
`src/ui/TaskList.tsx`:
```tsx
import { useState, FormEvent } from 'react';
import { usePlanner } from '../state/context';
import { visibleTasks } from '../domain/dayLogic';

export function TaskList() {
  const { state, store } = usePlanner();
  const tasks = visibleTasks(state.data.tasks, state.selectedDate);
  const doneCount = tasks.filter((t) => t.done).length;
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTime, setEditTime] = useState('');

  function add(e: FormEvent) {
    e.preventDefault();
    if (store.addTask(title, time)) { setTitle(''); setTime(''); }
  }

  return (
    <section className="card" aria-label="Задачи на день">
      <div className="card-h">Задачи на день <span className="mono">{doneCount} / {tasks.length}</span></div>
      {tasks.map((t) => (
        <div key={t.id} className={'task' + (t.done ? ' done' : '')}>
          <button type="button" className="cb" aria-label={`Задача ${t.title}`} aria-pressed={t.done} onClick={() => store.toggleTask(t.id)}>
            {t.done ? '✓' : ''}
          </button>
          {editingId === t.id ? (
            <form
              className="form-row" style={{ flex: 1, flexWrap: 'wrap' }}
              onSubmit={(e) => { e.preventDefault(); store.editTask(t.id, editTitle, editTime); if (editTitle.trim()) setEditingId(null); }}
            >
              <input aria-label="Название задачи" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} style={{ flex: 2 }} />
              <input aria-label="Метка времени задачи" value={editTime} onChange={(e) => setEditTime(e.target.value)} />
              <button type="submit" className="btn sm primary fit">Сохранить</button>
              <button type="button" className="btn sm fit" onClick={() => setEditingId(null)}>Отмена</button>
            </form>
          ) : (
            <>
              <span className="t-name">{t.title}</span>
              {t.timeLabel ? <span className="t-tag">{t.timeLabel}</span> : null}
              <div className="inline-actions">
                <button type="button" className="btn sm fit" aria-label={`Изменить ${t.title}`} onClick={() => { setEditingId(t.id); setEditTitle(t.title); setEditTime(t.timeLabel); }}>✎</button>
                <button type="button" className="btn sm fit" aria-label={`Удалить ${t.title}`} onClick={() => store.deleteTask(t.id)}>✕</button>
              </div>
            </>
          )}
        </div>
      ))}
      <div className="add-row">
        <form className="form-row" onSubmit={add}>
          <input aria-label="Новая задача" placeholder="Новая задача" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 2 }} />
          <input aria-label="Время задачи" placeholder="Время (необяз.)" value={time} onChange={(e) => setTime(e.target.value)} />
          <button type="submit" className="btn primary sm fit">Добавить</button>
        </form>
      </div>
    </section>
  );
}
```

`src/ui/WorkoutCard.tsx`:
```tsx
import { usePlanner } from '../state/context';
import { workoutsOnDate, workoutReminderForDate, hasWorkoutItem } from '../domain/dayLogic';
import { formatTimeHM } from '../domain/dateUtils';
import { formatNumberRu } from './formatters';

export function WorkoutCard({ date }: { date: string }) {
  const { state } = usePlanner();
  const facts = state.facts;
  const list = workoutsOnDate(facts, date);
  const hasPlan = hasWorkoutItem(facts, date);
  if (list.length === 0 && !hasPlan) return null;

  const reminder = workoutReminderForDate(facts, date);
  const isAndroid = /Android/i.test(navigator.userAgent);
  const openLink = isAndroid ? <a className="btn sm" href="workoutapp://open">Открыть в приложении ↗</a> : null;

  if (list.length > 0) {
    const last = list[list.length - 1];
    const others = list.slice(0, -1);
    return (
      <section className="workout done" aria-label="Тренировка дня">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="w-tag">Интеграция · Тренировки</div>
          <span className="chip-ok">✓ Засчитана автоматически</span>
        </div>
        <div className="w-title">{last.title}</div>
        <div className="w-sub">
          {hasPlan ? 'Тренировка по плану выполнена' : 'Тренировка вне расписания — засчитана в день'}
        </div>
        <div className="w-metrics">
          <div><b>{formatNumberRu(Math.round(last.durationSec / 60))} мин</b><span>длительность</span></div>
          <div><b>{formatNumberRu(Math.round(last.tonnageKg))} кг</b><span>тоннаж</span></div>
          <div><b>{last.recordsCount}</b><span>рекордов</span></div>
        </div>
        {others.length > 0 && (
          <div className="w-sub" style={{ marginTop: 4 }}>Ещё за день: {others.map((o) => o.title).join(', ')}</div>
        )}
        {openLink}
      </section>
    );
  }

  return (
    <section className="workout" aria-label="Тренировка дня">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div className="w-tag">Интеграция · Тренировки</div>
        {reminder && <span className="chip-plan">План {formatTimeHM(reminder.hour, reminder.minute)}</span>}
      </div>
      <div className="w-title">Тренировка</div>
      <div className="w-sub">
        По напоминанию из приложения «Тренировки»{reminder ? ` · время ${formatTimeHM(reminder.hour, reminder.minute)}` : ''}
      </div>
      {openLink}
    </section>
  );
}
```

`src/ui/DayView.tsx`:
```tsx
import { useState, useEffect } from 'react';
import { usePlanner } from '../state/context';
import { activeGoalsForDate, visibleTasks, getGoalValue, isGoalDone, dayProgress } from '../domain/dayLogic';
import { currentStreak, heatmapData } from '../domain/stats';
import { formatDateRuLong, weekdayRuFull } from './formatters';
import { ProgressRing } from './ProgressRing';
import { Heatmap } from './Heatmap';
import { WeekStrip } from './WeekStrip';
import { GoalCard } from './GoalCard';
import { GoalForm } from './GoalForm';
import { TaskList } from './TaskList';
import { WorkoutCard } from './WorkoutCard';

export function DayView() {
  const { state, store } = usePlanner();
  const date = state.selectedDate;
  const { goalDefs, tasks, goalProgress } = state.data;
  const goals = activeGoalsForDate(goalDefs, date);
  const vTasks = visibleTasks(tasks, date);
  const goalDone = goals.filter((g) => isGoalDone(g, getGoalValue(goalProgress, g.id, date))).length;
  const taskDone = vTasks.filter((t) => t.done).length;
  const hasUnfinished = vTasks.some((t) => !t.done);
  const dp = dayProgress(goalDefs, tasks, goalProgress, date, state.facts);
  const streak = currentStreak(goalDefs, tasks, goalProgress, state.today, state.facts);
  const heatmap = heatmapData(goalDefs, tasks, goalProgress, state.today, state.facts);
  const [showGoalForm, setShowGoalForm] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') store.shiftDate(-1);
      else if (e.key === 'ArrowRight') store.shiftDate(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  return (
    <div>
      <div className="datebar">
        <div>
          <div className="d-label">{weekdayRuFull(date).toUpperCase()}</div>
          <div className="d-big">{formatDateRuLong(date)}</div>
        </div>
        <div className="date-controls">
          <button type="button" className="btn sm mono" aria-label="Предыдущий день" onClick={() => store.shiftDate(-1)}>←</button>
          <button type="button" className="btn sm" onClick={() => store.goToToday()}>Сегодня</button>
          <button type="button" className="btn sm mono" aria-label="Следующий день" onClick={() => store.shiftDate(1)}>→</button>
        </div>
      </div>

      <WeekStrip />

      <div className="grid-day">
        <div className="col">
          <div className="card">
            <div className="card-h">Прогресс дня <span className="mono">{dp.done} / {dp.total}</span></div>
            <ProgressRing percent={dp.percent} total={dp.total} done={dp.done} />
            <div className="metrics">
              <div className="m-row"><span>Задачи</span><b>{taskDone} / {vTasks.length}</b></div>
              <div className="m-row"><span>Цели с прогрессом</span><b>{goalDone} / {goals.length}</b></div>
              <div className="m-row"><span>Серия дней</span><b>{streak} дн.</b></div>
            </div>
            <div style={{ padding: '0 16px 16px' }}>
              <button type="button" className="btn sm" style={{ width: '100%' }} disabled={!hasUnfinished} onClick={() => store.carryOver()}>
                Перенести остаток →
              </button>
            </div>
          </div>
          <div className="card desktop-only">
            <div className="card-h">Активность <span className="mono">28 дней</span></div>
            <Heatmap cells={heatmap} />
          </div>
        </div>

        <div className="col">
          <WorkoutCard date={date} />
          <section className="card" aria-label="Цели с прогрессом">
            <div className="card-h">Цели с прогрессом <span className="mono">{goalDone} / {goals.length}</span></div>
            {goals.map((g) => (
              <GoalCard key={g.id} goal={g} value={getGoalValue(goalProgress, g.id, date)} />
            ))}
            {goals.length === 0 && !showGoalForm && (
              <div className="card-body muted" style={{ fontSize: 13 }}>На этот день нет активных целей с прогрессом — добавьте первую ниже.</div>
            )}
            {!showGoalForm ? (
              <div className="add-row">
                <button type="button" className="btn sm" onClick={() => setShowGoalForm(true)}>+ Добавить цель с прогрессом</button>
              </div>
            ) : (
              <GoalForm onDone={(saved) => { if (saved) setShowGoalForm(false); }} />
            )}
          </section>
          <TaskList />
        </div>
      </div>
    </div>
  );
}

export function ToastHost() {
  const { state, store } = usePlanner();
  if (!state.toast) return null;
  return (
    <div className="toast" role="status">
      <span>{state.toast}</span>
      {state.undoTaskId && (
        <button type="button" onClick={() => store.undoDelete()}>Отменить</button>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Запустить тесты и typecheck**

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/ui/dayView.test.tsx && npm run typecheck`
Expected: 6 тестов `dayView.test.tsx` PASS, typecheck без ошибок. Предлагаемый коммит-текст: `feat(ui): implement day screen cards, goal/task controls and workout card`.

---

### Task 10: Экраны «Неделя», «Цели», «Настройки», модалка выбора первого подключения и навигация `App.tsx`

**Files:**
- Create:
  - `src/ui/WeekView.tsx`
  - `src/ui/GoalsView.tsx`
  - `src/ui/RestoreDialog.tsx`
  - `src/ui/SettingsView.tsx`
  - `src/ui/InitialChoiceModal.tsx`
- Modify: `src/App.tsx` (заменить временную заглушку целиком), `src/main.tsx` (создать боевой `store` через `createAppStore()` и передать в `<App store={appStore} />`)
- Test: `src/ui/screens.test.tsx`, `src/App.test.tsx` (переписать под новый props `store`)

**Interfaces:**
- Consumes: `usePlanner()` (`state`, `store`), все методы `PlannerStore` из Task 8, `dayProgress`, `getGoalValue` (`dayLogic.ts`), `weekStrip`/`heatmapData`/`currentStreak`/`goalSeries28`/`mondayOfWeek`/`addDays`/`dayStartMs`/`formatLocalDate`/`formatTimeHM` (`stats.ts`/`dateUtils.ts`), `visibleTasks`/`activeGoalsForDate` (`dayLogic.ts`), `buildAuthUrl` (`tokenParser.ts`), `STORAGE_KEYS` (`localStore.ts`), компоненты из Task 9 (`Heatmap`, `GoalForm`, `SyncIndicator`, `DayView`, `ToastHost`).
- Produces:
  - `WeekView` — без props, использует `usePlanner()`:
    - локальный state `anchor` (`string`, начально `state.selectedDate`) и `selectedGoalId` (`string` — первый неархивный `goalDef.id` по умолчанию или `''`);
    - вычисляет `mon = mondayOfWeek(anchor)`, 7 дат `addDays(mon, 0..6)`; верхняя строка `.datebar` с заголовком «Неделя» и кнопками `← неделя` (`aria-label="Предыдущая неделя"`), `Текущая неделя`, `неделя →` (`aria-label="Следующая неделя"`);
    - карточка «Дни недели» (`section.card`): 7 строк `.week-row` — название дня (`formatDateRuLong(d)` + день недели), процент `dp.percent%` (моноширинным), сводка `Задачи ${taskDone}/${vTasks.length} · Цели ${goalDone}/${goals.length}` + статус тренировки (`workoutsOnDate(facts, d).length > 0 ? ' · Тренировка ✓' : hasWorkoutItem(facts, d) ? ' · Тренировка по плану' : ''`) и кнопка «Открыть» (`aria-label={`Открыть ${d}`}` — ведёт `store.setSelectedDate(d); store.setScreen('day')`);
    - карточка «Активность за 28 дней» с `<Heatmap>` (сетка считается от `state.today` — не скачет при листании) и строкой «Серия дней: N дн.»;
    - карточка «Динамика цели (28 дней)»: `<select aria-label="Цель для графика" value={selectedGoalId} onChange={...}>` из неархивных целей (`goalDefs.filter(g => g.deletedAt == null)`); простой SVG `viewBox="0 0 600 160"` (`width="100%"`, `height="140"`) — горизонтальная пунктирная линия целевого `target` (с подписью `цель {target}`) и `<polyline fill="none" stroke="#1D4ED8" strokeWidth="2.5">` по 28 точкам `goalSeries28(goalProgress, selectedGoalId, state.today)` (`x = 30 + i * (540 / 27)`, `y = 135 - (v / maxScale) * 115`, где `maxScale = Math.max(target, ...values, 1)`). Если целей нет — текст «Создайте цель с прогрессом, чтобы увидеть её динамику».
  - `GoalsView` — без props:
    - локальный state `showCreate` (boolean), `editingId` (string | null) и поля редактирования (`editTitle`, `editTarget`, `editUnit`, `editStep`, `editDays: number[]`, `editColor: ColorTag`, `editError: string`);
    - список ВСЕХ неархивных целей `goalDefs.filter(g => g.deletedAt == null)` отсортированный по `sortOrder` (независимо от дня недели!): каждая строка `.goal-row` с названием, описанием `${target} ${unit} · шаг ${step} · дни: Пн,Ср...` (или «каждый день», если 7 дней) и кнопками `Изменить` (`aria-label={`Изменить цель ${g.title}`}`) и `Архивировать` (`aria-label={`Архивировать ${g.title}`}`, `onClick={() => store.archiveGoalDef(g.id)}`);
    - при клике «Изменить» под строкой раскрывается `<form>` с полями `aria-label`: `Название редактируемой цели`, `Цель редактируемой цели`, `Единица редактируемой цели`, `Шаг редактируемой цели`, кнопками дней недели `Пн..Вс`, кнопками цвета `Синий`/`Циан`/`Зелёный` и подсказкой `Изменение цели или дней недели пересчитает статистику прошлых дней.`; submit вызывает `store.updateGoalDef(g.id, { title: editTitle, unit: editUnit, target: Number(editTarget.replace(',', '.')), step: Number(editStep.replace(',', '.')), activeWeekdays: editDays, colorTag: editColor })` — при `true` закрывает `editingId`, при `false` показывает `editError = 'Проверьте поля: название непустое, цель и шаг больше 0, хотя бы один день недели'`;
    - внизу кнопка «+ Новая цель» (`onClick={() => setShowCreate(true)}`) → рендерит `<GoalForm onDone={() => setShowCreate(false)} />` (`GoalForm` вызывает `onDone` только при успехе, поэтому при ошибке форма остаётся открытой с сообщением);
    - сворачиваемый блок `<details>` «Архивированные цели (N)» — строки архивных целей (`g.deletedAt != null`) с кнопкой `Вернуть из архива` (`aria-label={`Вернуть из архива ${g.title}`}`, `onClick={() => store.restoreGoalDef(g.id)}`).
  - `RestoreDialog` — экспортируется named export; props `{ restoreInfo: { itemCount: number } | null; resultText: string; onClose: () => void; onResult: (text: string) => void }`:
    - показывает текст «В бэкапе живых задач и целей: {itemCount}. Что сделать?», три кнопки:
      - «Объединить с текущими» — `const r = await store.confirmRestore('merge'); onResult(r.message); onClose();`
      - «Полная замена (стереть остальное)» — двухшаговое подтверждение внутри компонента: локальный `confirmReplace` boolean; первый клик ставит `confirmReplace = true` (кнопка становится красной `btn danger` с текстом «Подтвердить: удалить на Диске всё, чего нет в бэкапе»), второй клик вызывает `const r = await store.confirmRestore('replace'); onResult(r.message); if (r.ok) onClose();` (при `r.ok === false` модалка остаётся открытой и `onResult` показывает причину — например, если нет подключения к Диску!).
      - «Отмена» — вызывает `store.cancelRestore()` и `onClose()`.
  - `SettingsView` — без props:
    - читает начальный `clientId` из `window.localStorage.getItem(STORAGE_KEYS.auth)` (парсинг JSON с защитой `try/catch`); поля `clientId` (`aria-label="Client ID Яндекса"`) и `tokenInput` (`type="password"` по умолчанию с переключателем «Показать токен» — при нажатии меняется `type` на `"text"`, `aria-label="Токен Яндекс.Диска"`), локальные `notice` (`string`) и `verifying` (`boolean`);
    - кнопка «Получить токен в Яндексе»: если `clientId.trim()` непуст — `<a className="btn sm" href={buildAuthUrl(clientId)} target="_blank" rel="noopener noreferrer">Получить токен в Яндексе ↗</a>`, иначе `<button className="btn sm" type="button" disabled title="Сначала введите Client ID">Получить токен в Яндексе</button>`;
    - кнопка «Сохранить и подключить» (`type="button"`) — `store.saveAuth(clientId, tokenInput)`; если `tokenInput` был пуст, но есть сохранённый токен — сначала сообщает «Введите токен в поле (или оставьте сохранённый — используйте «Проверить подключение»)», если `tokenInput` непуст — сохраняет, очищает `tokenInput`, ставит `notice = 'Сохранено, запущена синхронизация'`. Если сохранённый токен уже был и `tokenInput` пуст — кнопка «Проверить подключение» проверяет сохранённый. Чтобы UX был простым, сделаем одну основную кнопку «Сохранить и проверить»:
      - `onClick`: если `tokenInput.trim()` непуст — сначала `store.saveAuth(clientId, tokenInput)` и `setTokenInput('')`; иначе если `clientId.trim()` отличается от сохранённого `clientId` и сохранённый токен есть — обновляет `clientId` сохранение через `store.saveAuth(clientId, сохранённыйТокен)`; затем ставит `verifying = true` и вызывает `const r = await store.verifyConnection(); setNotice(r.message); setVerifying(false);`.
    - кнопка «Удалить токен с устройства» — `store.clearAuth(); setNotice('Токен удалён с этого устройства.')`;
    - карточка «Синхронизация»: строка статуса `{state.sync.message}` (`data-testid="sync-status-text"`), кнопка «Синхронизировать сейчас» (`store.syncNow()`); если `state.sync.remoteCorrupted` — двухшаговая кнопка подтверждения «Перезаписать повреждённый файл на Диске данными устройства» → `store.forceUploadLocal()`;
    - карточка «Резервная копия»: кнопка «Скачать JSON на устройство» (`onClick` создаёт `Blob`, `URL.createObjectURL`, временный `<a download="dayplanner-backup-YYYY-MM-DD.json">`, `click()`, `revokeObjectURL`); `<input type="file" accept=".json,application/json" aria-label="Файл бэкапа">` — по выбору файла читает текст через хелпер `readFileText(file)` (через `file.text()` при наличии, иначе `FileReader`), вызывает `const p = store.prepareRestore(text)` — при `p.ok` сохраняет `setRestoreInfo({ itemCount: p.itemCount })` и рендерит `<RestoreDialog restoreInfo={restoreInfo} resultText={resultText} onResult={setResultText} onClose={() => setRestoreInfo(null)} />`, при `!p.ok` пишет `setResultText(p.error)` (и `restoreInfo` сброшен);
    - блок `<details>` «Прокси записи (обычно не нужен)»: `<input aria-label="URL прокси записи" value={relayDraft} onChange={...} />` и кнопка «Сохранить адрес прокси» (`store.setRelayUrl(relayDraft); setNotice('Адрес прокси сохранён. Для применения на новых запросах перезагрузите приложение — или оставьте пустым для прямой записи.')`); пояснение: пустое поле означает прямую запись на Яндекс без посредников;
    - карточка «Тренировки (интеграция)»: статус сводки (`state.facts` есть — «Сводка получена: напоминаний {включённых} · тренировок в истории сводки {recentWorkouts.length}», иначе «Сводка от приложения «Тренировки» пока не поступала»), кнопка «Обновить данные тренировок» (`store.refreshFacts()`), и пошаговый текст, как включить выгрузку в Android-приложении «Тренировки» (Настройки → «Планировщик дня» → ввести тот же Client ID и токен → включить «Отправлять сводку»);
    - инструкция OAuth в карточке «Подключение Яндекс.Диска» — видимый нумерованный список шагов 1–5 (как описано ниже в коде), без скрытия под `<details>`.
  - `InitialChoiceModal` — без props: если `state.sync.state !== 'needsChoice'` возвращает `null`; иначе рендерит `.modal-backdrop` (без закрытия кликом вне окна — выбор обязателен) с `.modal` и двумя кнопками:
    - «Объединить данные (рекомендуется)» (`className="btn primary"`, `onClick={() => void store.resolveInitialChoice('merge')}`);
    - «Оставить только данные этого устройства» — двухшаговое подтверждение (локальный `confirmKeep` state): первый клик показывает красный текст-предупреждение «Записи с Диска, которых нет на этом устройстве, будут помечены как удалённые на всех устройствах. Вы уверены?» и меняет кнопку на `Подтвердить перезапись Диска` (`className="btn danger"`), второй клик вызывает `void store.resolveInitialChoice('keepDevice')`.
  - `src/App.tsx`:
    - `export default function App({ store }: { store: PlannerStore })` — возвращает `<PlannerProvider store={store}><AppShell /><InitialChoiceModal /><ToastHost /></PlannerProvider>`;
    - внутренний `AppShell` использует `usePlanner()` и рендерит:
      - `.app-shell` → `.topbar` (бренд `ДЕНЬ` + `DAY.OS / 1.0`, справа `.top-right` с `<SyncIndicator />` и кнопкой `aria-label="Настройки"` с текстом `⚙`, ведущей `store.setScreen('settings')`);
      - `<nav className="top-tabs">` с 4 кнопками `День`, `Неделя`, `Цели`, `Настройки` — с `type="button"`, `aria-label` равным тексту (`День`, `Неделя`, `Цели`, `Настройки`), `className={state.screen === key ? 'active' : ''}` и `aria-current={state.screen === key ? 'page' : undefined}`; клик `store.setScreen(key)`;
      - контент по `state.screen`: `day` → `<DayView />`, `week` → `<WeekView />`, `goals` → `<GoalsView />`, `settings` → `<SettingsView />`;
      - `<nav className="bottom-nav" aria-label="Мобильная навигация">` (в DOM всегда, визуально видна только на экране `< 900px`) — 4 кнопки `.bn-item` (`active` у текущего `screen`), с `aria-label={`Вкладка ${label}`}` и видимым текстом `label` — так тесты однозначно различают верхние и нижние кнопки.
  - `src/main.tsx` — создаёт `const appStore = createAppStore();` на уровне модуля и рендерит `<App store={appStore} />` внутри `<React.StrictMode>` (импорты шрифтов и `theme.css` сохранить).

- [ ] **Step 1: Написать тесты `src/ui/screens.test.tsx` и обновить `src/App.test.tsx`**

`src/App.test.tsx` (заменяет файл целиком — тест из Task 1 теперь проверяет полный `App`):
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { createPlannerStore, PlannerStore } from './state/store';
import { createLocalStore } from './storage/localStore';
import { createClock } from './domain/clock';
import { SyncEngine } from './sync/syncEngine';

function makeAppTestStore(): PlannerStore {
  window.localStorage.clear();
  const idle = { state: 'idle' as const, message: '', lastSyncedAt: null, pending: false };
  const fakeSync: SyncEngine = {
    getStatus: () => idle, getWorkoutFacts: () => null, subscribe: () => () => {},
    syncNow: async () => {}, notifyLocalChange: () => {}, resolveInitialChoice: async () => {},
    forceUploadLocal: async () => {}, refreshWorkoutFacts: async () => {}, start: () => () => {}
  };
  const localStore = createLocalStore(window.localStorage);
  return createPlannerStore({ localStore, clock: createClock(), syncEngine: fakeSync, storage: window.localStorage });
}

describe('App shell', () => {
  it('рендерит бренд ДЕНЬ, переключает все 4 раздела и возвращается на День', async () => {
    const user = userEvent.setup();
    render(<App store={makeAppTestStore()} />);
    expect(screen.getByText('ДЕНЬ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'День' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Неделя' }));
    expect(screen.getByText('Дни недели')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Цели' }));
    expect(screen.getByRole('button', { name: '+ Новая цель' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    expect(screen.getByLabelText('Client ID Яндекса')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Вкладка День' }));
    expect(screen.getByLabelText('Новая задача')).toBeInTheDocument();
  });
});
```

`src/ui/screens.test.tsx`:
```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { createPlannerStore, PlannerStore } from '../state/store';
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { SyncEngine, SyncStatus } from '../sync/syncEngine';
import { emptyPlannerData, Task } from '../domain/model';
import { formatLocalDate } from '../domain/dateUtils';

function setupApp(opts: { syncState?: SyncStatus['state']; auth?: boolean; syncImpl?: Partial<SyncEngine> } = {}) {
  window.localStorage.clear();
  const status: SyncStatus = { state: opts.syncState ?? 'idle', message: 'Тестовый статус', lastSyncedAt: null, pending: false };
  const fakeSync: SyncEngine = {
    getStatus: () => status,
    getWorkoutFacts: () => null,
    subscribe: () => () => {},
    syncNow: vi.fn(async () => {}),
    notifyLocalChange: vi.fn(),
    resolveInitialChoice: vi.fn(async () => {}),
    forceUploadLocal: vi.fn(async () => {}),
    refreshWorkoutFacts: vi.fn(async () => {}),
    start: () => () => {},
    ...opts.syncImpl
  };
  const localStore = createLocalStore(window.localStorage);
  if (opts.auth) localStore.saveAuth({ clientId: 'saved-cid', token: 'saved-token' });
  let n = 0;
  const store = createPlannerStore({ localStore, clock: createClock(), syncEngine: fakeSync, storage: window.localStorage, makeUuid: () => `s-${++n}` });
  return { store, fakeSync };
}

describe('Week / Goals / Settings / Modals', () => {
  it('Неделя показывает 7 строк и кнопка Открыть ведёт на выбранный день', async () => {
    const user = userEvent.setup();
    const { store } = setupApp();
    render(<App store={store} />);
    await user.click(screen.getByRole('button', { name: 'Неделя' }));
    const targetDate = formatLocalDate(Date.now());
    await user.click(screen.getByRole('button', { name: `Открыть ${targetDate}` }));
    expect(store.getState().screen).toBe('day');
    expect(store.getState().selectedDate).toBe(targetDate);
  });

  it('Цели: создание, редактирование с пересчётом target и архивация с возвратом', async () => {
    const user = userEvent.setup();
    const { store } = setupApp();
    render(<App store={store} />);
    await user.click(screen.getByRole('button', { name: 'Цели' }));
    await user.click(screen.getByRole('button', { name: '+ Новая цель' }));
    await user.type(screen.getByLabelText('Название цели'), 'Шаги');
    await user.click(screen.getByRole('button', { name: 'Сохранить цель' }));
    expect(screen.getByText('Шаги')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Изменить цель Шаги' }));
    const targetInput = screen.getByLabelText('Цель редактируемой цели');
    await user.clear(targetInput);
    await user.type(targetInput, '12000');
    await user.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    expect(store.getState().data.goalDefs[0].target).toBe(12000);

    await user.click(screen.getByRole('button', { name: 'Архивировать Шаги' }));
    expect(store.getState().data.goalDefs[0].deletedAt).not.toBeNull();
  });

  it('Settings: сохранение Client ID и токена нормализует токен, проверяет соединение и не сохраняет токен в данные планировщика', async () => {
    const user = userEvent.setup();
    const verifyTokenFn = vi.fn(async () => {});
    window.localStorage.clear();
    const localStore = createLocalStore(window.localStorage);
    localStore.saveAuth({ clientId: 'saved-cid', token: 'saved-token' });
    const status: SyncStatus = { state: 'idle', message: '', lastSyncedAt: null, pending: false };
    const fakeSync: SyncEngine = {
      getStatus: () => status, getWorkoutFacts: () => null, subscribe: () => () => {},
      syncNow: async () => {}, notifyLocalChange: () => {}, resolveInitialChoice: async () => {},
      forceUploadLocal: async () => {}, refreshWorkoutFacts: async () => {}, start: () => () => {}
    };
    const customStore = createPlannerStore({
      localStore, clock: createClock(), syncEngine: fakeSync, storage: window.localStorage, verifyTokenFn
    });
    render(<App store={customStore} />);
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    const cid = screen.getByLabelText('Client ID Яндекса');
    expect((cid as HTMLInputElement).value).toBe('saved-cid');
    await user.clear(cid);
    await user.type(cid, 'new-client-id');
    await user.type(screen.getByLabelText('Токен Яндекс.Диска'), 'https://oauth.yandex.ru/verification_code#access_token=tok%2Dnew%2D99&token_type=bearer');
    await user.click(screen.getByRole('button', { name: 'Сохранить и проверить' }));
    expect(verifyTokenFn).toHaveBeenCalled();
    expect(localStore.loadAuth()).toEqual({ clientId: 'new-client-id', token: 'tok-new-99' });
    expect(customStore.exportJson()).not.toContain('tok-new-99');
    expect(await screen.findByText('Подключение работает: папка приложения на Яндекс.Диске доступна.')).toBeInTheDocument();
  });

  it('Бэкап через RestoreDialog: merge объединяет, replace без авторизации показывает отказ', async () => {
    const user = userEvent.setup();
    const { store } = setupApp();
    store.addTask('Существующая задача');
    render(<App store={store} />);
    await user.click(screen.getByRole('button', { name: 'Настройки' }));

    const today = formatLocalDate(Date.now());
    const backup = { ...emptyPlannerData(), tasks: [{ id: 'bk1', date: today, title: 'Из файла бэкапа', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null }] as Task[] };
    const file = new File([JSON.stringify(backup)], 'backup.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText('Файл бэкапа'), file);
    expect(await screen.findByText(/В бэкапе живых задач и целей: 1/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Полная замена (стереть остальное)' }));
    await user.click(screen.getByRole('button', { name: /Подтвердить: удалить на Диске/ }));
    expect(await screen.findByText(/Полная замена требует подключения к Яндекс.Диску/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Объединить с текущими' }));
    expect(store.getState().data.tasks.filter((t) => t.deletedAt == null).map((t) => t.title).sort()).toEqual(['Из файла бэкапа', 'Существующая задача']);
  });

  it('InitialChoiceModal при needsChoice: предлагает объединение и keepDevice с двойным подтверждением', async () => {
    const user = userEvent.setup();
    const { store, fakeSync } = setupApp({ syncState: 'needsChoice' });
    render(<App store={store} />);
    expect(screen.getByText('Объединить данные (рекомендуется)')).toBeInTheDocument();
    await user.click(screen.getByText('Оставить только данные этого устройства'));
    expect(fakeSync.resolveInitialChoice).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Подтвердить перезапись Диска' }));
    expect(fakeSync.resolveInitialChoice).toHaveBeenCalledWith('keepDevice');
  });
});
```

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/App.test.tsx src/ui/screens.test.tsx`
Expected: FAIL — новые экраны и проп `store` в `App` ещё не реализованы.

- [ ] **Step 2: Реализовать экраны и обновить `App.tsx` и `main.tsx`**

`src/ui/WeekView.tsx`:
```tsx
import { useState } from 'react';
import { usePlanner } from '../state/context';
import { addDays, mondayOfWeek } from '../domain/dateUtils';
import { dayProgress, visibleTasks, activeGoalsForDate, getGoalValue, isGoalDone, workoutsOnDate, hasWorkoutItem } from '../domain/dayLogic';
import { heatmapData, currentStreak, goalSeries28 } from '../domain/stats';
import { formatDateRuLong, weekdayRuFull } from './formatters';
import { Heatmap } from './Heatmap';

export function WeekView() {
  const { state, store } = usePlanner();
  const [anchor, setAnchor] = useState(state.selectedDate);
  const defs = state.data.goalDefs.filter((g) => g.deletedAt == null).sort((a, b) => a.sortOrder - b.sortOrder);
  const [goalId, setGoalId] = useState(defs[0]?.id ?? '');
  const effectiveGoalId = defs.some((g) => g.id === goalId) ? goalId : (defs[0]?.id ?? '');

  const mon = mondayOfWeek(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const { goalDefs, tasks, goalProgress } = state.data;
  const heatmap = heatmapData(goalDefs, tasks, goalProgress, state.today, state.facts);
  const streak = currentStreak(goalDefs, tasks, goalProgress, state.today, state.facts);

  const activeGoal = defs.find((g) => g.id === effectiveGoalId);
  const series = activeGoal ? goalSeries28(goalProgress, activeGoal.id, state.today) : [];
  const maxScale = activeGoal && series.length ? Math.max(activeGoal.target, ...series.map((p) => p.value), 1) : 1;
  const polyPoints = series.map((p, i) => `${30 + i * (540 / 27)},${135 - (p.value / maxScale) * 115}`).join(' ');
  const targetY = activeGoal ? 135 - (activeGoal.target / maxScale) * 115 : 0;

  return (
    <div className="page-pad">
      <div className="datebar" style={{ padding: '4px 0 8px' }}>
        <div>
          <div className="d-label">ОБЗОР НЕДЕЛИ</div>
          <div className="d-big" style={{ fontSize: 24 }}>{formatDateRuLong(mon)} — {formatDateRuLong(addDays(mon, 6))}</div>
        </div>
        <div className="date-controls">
          <button type="button" className="btn sm mono" aria-label="Предыдущая неделя" onClick={() => setAnchor(addDays(anchor, -7))}>←</button>
          <button type="button" className="btn sm" onClick={() => setAnchor(state.today)}>Текущая неделя</button>
          <button type="button" className="btn sm mono" aria-label="Следующая неделя" onClick={() => setAnchor(addDays(anchor, 7))}>→</button>
        </div>
      </div>

      <section className="card" aria-label="Дни недели">
        <div className="card-h">Дни недели</div>
        {days.map((d) => {
          const dp = dayProgress(goalDefs, tasks, goalProgress, d, state.facts);
          const vt = visibleTasks(tasks, d);
          const vg = activeGoalsForDate(goalDefs, d);
          const tDone = vt.filter((t) => t.done).length;
          const gDone = vg.filter((g) => isGoalDone(g, getGoalValue(goalProgress, g.id, d))).length;
          const wText = workoutsOnDate(state.facts, d).length > 0 ? ' · Тренировка ✓' : hasWorkoutItem(state.facts, d) ? ' · Тренировка по плану' : '';
          return (
            <div key={d} className="week-row">
              <div style={{ minWidth: 130 }}>
                <strong>{weekdayRuFull(d).slice(0, 3)}</strong>, {formatDateRuLong(d)}
              </div>
              <div className="mono" style={{ fontWeight: 600 }}>{dp.percent}%</div>
              <div className="muted" style={{ fontSize: 12, flex: 1 }}>
                Задачи {tDone}/{vt.length} · Цели {gDone}/{vg.length}{wText}
              </div>
              <button type="button" className="btn sm" aria-label={`Открыть ${d}`} onClick={() => { store.setSelectedDate(d); store.setScreen('day'); }}>Открыть</button>
            </div>
          );
        })}
      </section>

      <section className="card">
        <div className="card-h">Активность <span className="mono">Серия: {streak} дн.</span></div>
        <Heatmap cells={heatmap} />
      </section>

      <section className="card">
        <div className="card-h">Динамика цели <span className="mono">28 дней</span></div>
        <div className="card-body">
          {defs.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>Создайте цель с прогрессом, чтобы увидеть её динамику.</div>
          ) : (
            <>
              <div className="field" style={{ maxWidth: 320 }}>
                <select aria-label="Цель для графика" value={effectiveGoalId} onChange={(e) => setGoalId(e.target.value)}>
                  {defs.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                </select>
              </div>
              {activeGoal && (
                <svg viewBox="0 0 600 160" width="100%" height="140" role="img" aria-label={`График цели ${activeGoal.title}`}>
                  <line x1="30" y1={targetY} x2="570" y2={targetY} stroke="#16A34A" strokeDasharray="5 4" strokeWidth="1.5" />
                  <text x="572" y={targetY + 4} fontSize="10" fill="#16A34A">{activeGoal.target}</text>
                  <polyline fill="none" stroke="#1D4ED8" strokeWidth="2.5" points={polyPoints} />
                  <line x1="30" y1="135" x2="570" y2="135" stroke="#E1E6EE" strokeWidth="1" />
                </svg>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
```

`src/ui/GoalsView.tsx`:
```tsx
import { useState, FormEvent } from 'react';
import { ColorTag } from '../domain/model';
import { usePlanner } from '../state/context';
import { GoalForm } from './GoalForm';

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const daysLabel = (arr: number[]) => (arr.length === 7 ? 'каждый день' : [...arr].sort((a, b) => a - b).map((d) => WD[d - 1]).join(', '));

export function GoalsView() {
  const { state, store } = usePlanner();
  const active = state.data.goalDefs.filter((g) => g.deletedAt == null).sort((a, b) => a.sortOrder - b.sortOrder);
  const archived = state.data.goalDefs.filter((g) => g.deletedAt != null);

  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [unit, setUnit] = useState('');
  const [step, setStep] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [colorTag, setColorTag] = useState<ColorTag>('blue');
  const [error, setError] = useState('');

  function startEdit(id: string) {
    const g = state.data.goalDefs.find((x) => x.id === id);
    if (!g) return;
    setEditingId(id);
    setTitle(g.title);
    setTarget(String(g.target).replace('.', ','));
    setUnit(g.unit);
    setStep(String(g.step).replace('.', ','));
    setDays([...g.activeWeekdays]);
    setColorTag(g.colorTag);
    setError('');
  }

  function saveEdit(id: string, e: FormEvent) {
    e.preventDefault();
    const ok = store.updateGoalDef(id, {
      title, unit, target: Number(target.trim().replace(',', '.')), step: Number(step.trim().replace(',', '.')),
      activeWeekdays: days, colorTag
    });
    if (ok) setEditingId(null);
    else setError('Проверьте поля: название непустое, цель и шаг больше 0, хотя бы один день недели');
  }

  return (
    <div className="page-pad">
      <div className="datebar" style={{ padding: '4px 0 0' }}>
        <div>
          <div className="d-label">ШАБЛОНЫ ЦЕЛЕЙ</div>
          <div className="d-big" style={{ fontSize: 24 }}>Мои цели с прогрессом</div>
        </div>
        <button type="button" className="btn primary" onClick={() => setShowCreate((v) => !v)}>+ Новая цель</button>
      </div>

      {showCreate && (
        <section className="card">
          <div className="card-h">Новая цель</div>
          <GoalForm onDone={() => setShowCreate(false)} />
        </section>
      )}

      <section className="card">
        <div className="card-h">Активные цели <span className="mono">{active.length}</span></div>
        {active.length === 0 && <div className="card-body muted" style={{ fontSize: 13 }}>Пока нет целей. Нажмите «+ Новая цель», чтобы задать цель с числовым прогрессом.</div>}
        {active.map((g) => (
          <div key={g.id}>
            <div className="goal-row">
              <div>
                <strong>{g.title}</strong>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  цель {g.target} {g.unit} · шаг {g.step} · {daysLabel(g.activeWeekdays)}
                </div>
              </div>
              <div className="g-actions">
                <button type="button" className="btn sm" aria-label={`Изменить цель ${g.title}`} onClick={() => (editingId === g.id ? setEditingId(null) : startEdit(g.id))}>Изменить</button>
                <button type="button" className="btn sm" aria-label={`Архивировать ${g.title}`} onClick={() => store.archiveGoalDef(g.id)}>Архивировать</button>
              </div>
            </div>
            {editingId === g.id && (
              <form className="card-body" style={{ background: '#F8FAFC', borderBottom: '1px solid var(--line)' }} onSubmit={(e) => saveEdit(g.id, e)}>
                <div className="field">
                  <label>Название</label>
                  <input aria-label="Название редактируемой цели" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="form-row">
                  <div className="field">
                    <label>Цель</label>
                    <input aria-label="Цель редактируемой цели" value={target} onChange={(e) => setTarget(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Единица</label>
                    <input aria-label="Единица редактируемой цели" value={unit} onChange={(e) => setUnit(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Шаг</label>
                    <input aria-label="Шаг редактируемой цели" value={step} onChange={(e) => setStep(e.target.value)} />
                  </div>
                </div>
                <div className="field">
                  <div className="wd-row">
                    {WD.map((label, i) => {
                      const d = i + 1;
                      return <button key={d} type="button" className={'wd-btn' + (days.includes(d) ? ' on' : '')} onClick={() => setDays((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d])}>{label}</button>;
                    })}
                  </div>
                </div>
                <div className="field">
                  <div className="g-actions">
                    {([['blue', 'Синий'], ['cyan', 'Циан'], ['green', 'Зелёный']] as [ColorTag, string][]).map(([v, l]) => (
                      <button key={v} type="button" className={'btn sm' + (colorTag === v ? ' primary' : '')} onClick={() => setColorTag(v)}>{l}</button>
                    ))}
                  </div>
                </div>
                <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>Изменение цели или дней недели пересчитает статистику прошлых дней.</p>
                {error && <div style={{ color: 'var(--err)', fontSize: 12, marginBottom: 10 }}>{error}</div>}
                <div className="g-actions">
                  <button type="submit" className="btn sm primary">Сохранить изменения</button>
                  <button type="button" className="btn sm" onClick={() => setEditingId(null)}>Отмена</button>
                </div>
              </form>
            )}
          </div>
        ))}
      </section>

      {archived.length > 0 && (
        <section className="card">
          <details>
            <summary className="card-h" style={{ cursor: 'pointer' }}>Архивированные цели <span className="mono">{archived.length}</span></summary>
            {archived.map((g) => (
              <div key={g.id} className="goal-row">
                <span className="muted">{g.title}</span>
                <button type="button" className="btn sm" aria-label={`Вернуть из архива ${g.title}`} onClick={() => store.restoreGoalDef(g.id)}>Вернуть из архива</button>
              </div>
            ))}
          </details>
        </section>
      )}
    </div>
  );
}
```

`src/ui/RestoreDialog.tsx`:
```tsx
import { useState } from 'react';
import { usePlanner } from '../state/context';

export function RestoreDialog({ restoreInfo, resultText, onClose, onResult }: {
  restoreInfo: { itemCount: number } | null;
  resultText: string;
  onClose: () => void;
  onResult: (text: string) => void;
}) {
  const { store } = usePlanner();
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!restoreInfo) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal card-body" role="dialog" aria-modal="true" aria-label="Восстановление из бэкапа">
        <h3 style={{ marginTop: 0 }}>Восстановление из резервной копии</h3>
        <p>В бэкапе живых задач и целей: {restoreInfo.itemCount}. Что сделать?</p>
        <ul className="muted" style={{ fontSize: 13, paddingLeft: 20 }}>
          <li><strong>Объединить</strong> — безопасно: записи объединяются, ничего лишнее не удаляется, работает и без Диска.</li>
          <li><strong>Полная замена</strong> — оставить только то, что в бэкапе (требует подключения к Яндекс.Диску; остальные записи помечаются удалёнными и на других устройствах).</li>
        </ul>
        {resultText && <div style={{ fontSize: 13, margin: '8px 0', color: 'var(--accent)' }}>{resultText}</div>}
        <div className="g-actions">
          <button type="button" className="btn primary sm" disabled={busy} onClick={async () => {
            setBusy(true);
            const r = await store.confirmRestore('merge');
            setBusy(false);
            onResult(r.message);
            if (r.ok) onClose();
          }}>Объединить с текущими</button>
          {!confirmReplace ? (
            <button type="button" className="btn sm" disabled={busy} onClick={() => setConfirmReplace(true)}>Полная замена (стереть остальное)</button>
          ) : (
            <button type="button" className="btn danger sm" disabled={busy} onClick={async () => {
              setBusy(true);
              const r = await store.confirmRestore('replace');
              setBusy(false);
              onResult(r.message);
              if (r.ok) onClose();
            }}>Подтвердить: удалить на Диске всё, чего нет в бэкапе</button>
          )}
          <button type="button" className="btn sm" disabled={busy} onClick={() => { store.cancelRestore(); onClose(); }}>Отмена</button>
        </div>
      </div>
    </div>
  );
}
```

`src/ui/SettingsView.tsx`:
```tsx
import { useState, useRef } from 'react';
import { usePlanner } from '../state/context';
import { STORAGE_KEYS } from '../storage/localStore';
import { buildAuthUrl } from '../sync/tokenParser';
import { RestoreDialog } from './RestoreDialog';

function readSavedClientId(): string {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.auth);
    if (!raw) return '';
    const o = JSON.parse(raw);
    return typeof o?.clientId === 'string' ? o.clientId : '';
  } catch {
    return '';
  }
}

function readSavedToken(): string {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.auth);
    if (!raw) return '';
    const o = JSON.parse(raw);
    return typeof o?.token === 'string' ? o.token : '';
  } catch {
    return '';
  }
}

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export function SettingsView() {
  const { state, store } = usePlanner();
  const [clientId, setClientId] = useState(readSavedClientId);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [notice, setNotice] = useState('');
  const [resultText, setResultText] = useState('');
  const [restoreInfo, setRestoreInfo] = useState<{ itemCount: number } | null>(null);
  const [confirmCorrupt, setConfirmCorrupt] = useState(false);
  const [relayDraft, setRelayDraft] = useState(state.relayUrl);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function onSaveAndVerify() {
    if (tokenInput.trim()) {
      store.saveAuth(clientId, tokenInput);
      setTokenInput('');
    } else if (clientId.trim() && clientId.trim() !== readSavedClientId()) {
      const existingToken = readSavedToken();
      if (existingToken) store.saveAuth(clientId, existingToken);
    }
    const r = await store.verifyConnection();
    setNotice(r.message);
  }

  function downloadBackup() {
    const blob = new Blob([store.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dayplanner-backup-${state.today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function onFileChosen(file: File | undefined) {
    if (!file) return;
    const text = await readFileText(file);
    const p = store.prepareRestore(text);
    if (p.ok) {
      setResultText('');
      setRestoreInfo({ itemCount: p.itemCount });
    } else {
      setRestoreInfo(null);
      setResultText(p.error);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  const facts = state.facts;
  const activeReminders = facts ? facts.reminders.filter((r) => r.enabled).length : 0;

  return (
    <div className="page-pad">
      <div className="d-big" style={{ fontSize: 24 }}>Настройки</div>

      <section className="card">
        <div className="card-h">Подключение Яндекс.Диска</div>
        <div className="card-body">
          <ol className="muted" style={{ fontSize: 13, paddingLeft: 20, marginTop: 0, lineHeight: 1.55 }}>
            <li>Откройте <strong>oauth.yandex.ru</strong> в браузере и войдите в свой Яндекс-аккаунт.</li>
            <li>Нажмите «Создать приложение» и введите название, например «ДЕНЬ планировщик» (из него Яндекс назовёт папку на Диске).</li>
            <li>В разделе прав/доступов «Яндекс.Диск» отметьте <strong>только «Доступ к папке приложения на Яндекс.Диске»</strong> (<code>cloud_api:disk.app_folder</code>). Доступ ко всему Диску включать не нужно.</li>
            <li>В поле redirect URI укажите <code>https://oauth.yandex.ru/verification_code</code>, сохраните приложение.</li>
            <li>Скопируйте <strong>Client ID</strong> и вставьте в поле ниже. Затем нажмите «Получить токен в Яндексе», скопируйте показанный токен и вставьте в поле «Токен».</li>
          </ol>
          <div style={{ fontSize: 12, color: 'var(--accent)', marginBottom: 12 }}>
            Важно: один и тот же Client ID (и логин Яндекса) должен быть указан на ПК, на телефоне и в приложении «Тренировки» — иначе они попадут в разные папки.
          </div>
          <div className="field">
            <label>Client ID</label>
            <input aria-label="Client ID Яндекса" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="Например, 1a2b3c4d..." autoComplete="off" />
          </div>
          <div className="field">
            <label>Токен Яндекс.Диска {readSavedToken() ? '(токен уже сохранён на этом устройстве — оставьте пустым, если не меняете)' : ''}</label>
            <div className="form-row">
              <input
                type={showToken ? 'text' : 'password'}
                aria-label="Токен Яндекс.Диска"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Вставьте токен или ссылку с access_token=..."
                autoComplete="off"
              />
              <button type="button" className="btn sm fit" onClick={() => setShowToken((v) => !v)}>{showToken ? 'Скрыть' : 'Показать'}</button>
            </div>
          </div>
          <div className="g-actions">
            {clientId.trim() ? (
              <a className="btn sm" href={buildAuthUrl(clientId)} target="_blank" rel="noopener noreferrer">Получить токен в Яндексе ↗</a>
            ) : (
              <button type="button" className="btn sm" disabled title="Сначала введите Client ID">Получить токен в Яндексе</button>
            )}
            <button type="button" className="btn sm primary" onClick={() => { void onSaveAndVerify(); }}>Сохранить и проверить</button>
            <button type="button" className="btn sm" onClick={() => { store.clearAuth(); setNotice('Токен удалён с этого устройства.'); }}>Удалить токен с устройства</button>
          </div>
          {notice && <div style={{ marginTop: 12, fontSize: 13 }} role="status">{notice}</div>}
        </div>
      </section>

      <section className="card">
        <div className="card-h">Синхронизация</div>
        <div className="card-body">
          <p style={{ marginTop: 0, fontSize: 14 }} data-testid="sync-status-text">{state.sync.message}</p>
          <p className="muted" style={{ fontSize: 12 }}>
            {state.sync.lastSyncedAt ? `Последняя подтверждённая синхронизация: ${new Date(state.sync.lastSyncedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : 'Подтверждённой синхронизации пока не было.'}
          </p>
          <div className="g-actions">
            <button type="button" className="btn sm" onClick={() => { void store.syncNow(); }}>Синхронизировать сейчас</button>
            {state.sync.remoteCorrupted && (
              !confirmCorrupt ? (
                <button type="button" className="btn danger sm" onClick={() => setConfirmCorrupt(true)}>Перезаписать повреждённый файл данными устройства</button>
              ) : (
                <button type="button" className="btn danger sm" onClick={() => { void store.forceUploadLocal(); setConfirmCorrupt(false); }}>Подтвердить перезапись (локальная копия уже сохранена)</button>
              )
            )}
          </div>
          <details style={{ marginTop: 14 }}>
            <summary className="muted" style={{ cursor: 'pointer', fontSize: 13 }}>Прокси записи (обычно не нужен)</summary>
            <div style={{ marginTop: 8 }}>
              <p className="muted" style={{ fontSize: 12 }}>Оставьте пустым, если приложение синхронизируется напрямую. Адрес заполняется только если при стоп-тесте браузер заблокировал прямую запись на Яндекс.Диск.</p>
              <div className="form-row">
                <input aria-label="URL прокси записи" value={relayDraft} onChange={(e) => setRelayDraft(e.target.value)} placeholder="https://...workers.dev/relay" />
                <button type="button" className="btn sm fit" onClick={() => { store.setRelayUrl(relayDraft); setNotice('Адрес прокси сохранён. Он применяется к новым запросам после перезагрузки страницы.'); }}>Сохранить адрес прокси</button>
              </div>
            </div>
          </details>
        </div>
      </section>

      <section className="card">
        <div className="card-h">Резервная копия</div>
        <div className="card-body">
          <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>В файл сохраняются только задачи и цели (без токена Яндекса).</p>
          <div className="g-actions">
            <button type="button" className="btn sm" onClick={downloadBackup}>Скачать JSON на устройство</button>
            <label className="btn sm" style={{ cursor: 'pointer' }}>
              Выбрать файл бэкапа
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                aria-label="Файл бэкапа"
                style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
                onChange={(e) => { void onFileChosen(e.target.files?.[0]); }}
              />
            </label>
          </div>
          {resultText && !restoreInfo && <div style={{ marginTop: 10, fontSize: 13, color: 'var(--err)' }}>{resultText}</div>}
        </div>
      </section>

      <section className="card">
        <div className="card-h">Тренировки (интеграция с приложением)</div>
        <div className="card-body">
          <p style={{ marginTop: 0, fontSize: 14 }}>
            {facts
              ? `Сводка получена · включённых напоминаний: ${activeReminders} · тренировок в сводке: ${facts.recentWorkouts.length}`
              : 'Сводка от приложения «Тренировки» пока не поступала — планировщик работает и без неё.'}
          </p>
          <p className="muted" style={{ fontSize: 12 }}>
            Как включить: в приложении «Тренировки» на телефоне откройте Настройки → «Планировщик дня», введите тот же Client ID и токен Яндекса и включите переключатель «Отправлять сводку». Приложение само отправляет сводку после тренировок и изменении напоминаний.
          </p>
          <button type="button" className="btn sm" onClick={() => { void store.refreshFacts(); }}>Обновить данные тренировок</button>
        </div>
      </section>

      <RestoreDialog restoreInfo={restoreInfo} resultText={resultText} onResult={setResultText} onClose={() => setRestoreInfo(null)} />
    </div>
  );
}
```

`src/ui/InitialChoiceModal.tsx`:
```tsx
import { useState } from 'react';
import { usePlanner } from '../state/context';

export function InitialChoiceModal() {
  const { state, store } = usePlanner();
  const [confirmKeep, setConfirmKeep] = useState(false);
  if (state.sync.state !== 'needsChoice') return null;

  return (
    <div className="modal-backdrop">
      <div className="modal card-body" role="dialog" aria-modal="true" aria-label="Выбор способа первой синхронизации">
        <h3 style={{ marginTop: 0 }}>Данные есть и на Диске, и на устройстве</h3>
        <p className="muted" style={{ fontSize: 14 }}>{state.sync.message}</p>
        <div className="g-actions" style={{ marginTop: 16 }}>
          <button type="button" className="btn primary" onClick={() => { void store.resolveInitialChoice('merge'); }}>
            Объединить данные (рекомендуется)
          </button>
          {!confirmKeep ? (
            <button type="button" className="btn" onClick={() => setConfirmKeep(true)}>Оставить только данные этого устройства</button>
          ) : (
            <>
              <p style={{ color: 'var(--err)', fontSize: 13, width: '100%' }}>
                Записи с Диска, которых нет на этом устройстве, будут помечены как удалённые на всех устройствах. Вы уверены?
              </p>
              <button type="button" className="btn danger" onClick={() => { void store.resolveInitialChoice('keepDevice'); }}>
                Подтвердить перезапись Диска
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
```

`src/App.tsx`:
```tsx
import { usePlanner, PlannerProvider } from './state/context';
import { PlannerStore } from './state/store';
import { SyncIndicator } from './ui/SyncIndicator';
import { DayView, ToastHost } from './ui/DayView';
import { WeekView } from './ui/WeekView';
import { GoalsView } from './ui/GoalsView';
import { SettingsView } from './ui/SettingsView';
import { InitialChoiceModal } from './ui/InitialChoiceModal';

const TABS = [
  { key: 'day', label: 'День' },
  { key: 'week', label: 'Неделя' },
  { key: 'goals', label: 'Цели' },
  { key: 'settings', label: 'Настройки' }
] as const;

function AppShell() {
  const { state, store } = usePlanner();
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark" />ДЕНЬ<small>DAY.OS / 1.0</small></div>
        <div className="top-right">
          <SyncIndicator />
          <button type="button" className="btn sm" aria-label="Открыть настройки" onClick={() => store.setScreen('settings')}>⚙</button>
        </div>
      </header>
      <nav className="top-tabs" aria-label="Разделы">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-label={t.label}
            className={state.screen === t.key ? 'active' : ''}
            onClick={() => store.setScreen(t.key)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {state.screen === 'day' && <DayView />}
      {state.screen === 'week' && <WeekView />}
      {state.screen === 'goals' && <GoalsView />}
      {state.screen === 'settings' && <SettingsView />}

      <nav className="bottom-nav" aria-label="Мобильная навигация">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-label={`Вкладка ${t.label}`}
            className={'bn-item' + (state.screen === t.key ? ' active' : '')}
            onClick={() => store.setScreen(t.key)}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function App({ store }: { store: PlannerStore }) {
  return (
    <PlannerProvider store={store}>
      <AppShell />
      <InitialChoiceModal />
      <ToastHost />
    </PlannerProvider>
  );
}
```

`src/main.tsx` (перезаписать целиком):
```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './theme.css';
import App from './App';
import { createAppStore } from './state/runtime';

const appStore = createAppStore();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App store={appStore} />
  </React.StrictMode>
);
```
Проверим `AppShell` и `useEffect` при `React.StrictMode` в браузере: `PlannerProvider` вызывает `useEffect(() => store.start(), [store])` — в StrictMode эффект монтируется → cleanup → монтируется снова; наш `store.start()` и `syncEngine.start()` идемпотентны по `started` флагу и правильно очищаются в cleanup (интервалы и слушатели не дублируются). В `screens.test.tsx` проверь пункт «Цели»: после создания цели `'Шаги'` по умолчанию цель видна в списке `GoalsView` и на экране `Day` — мы на экране «Цели», поэтому `getByText('Шаги')` одна. При редактировании `editTitle` и т.д. — кнопка `Сохранить изменения` есть в коде `GoalsView`. Хорошо.
Проверим тест `screens.test.tsx` на `RestoreDialog`: после клика «Полная замена» и «Подтвердить...» `confirmRestore('replace')` возвращает `ok: false` и `onResult(r.message)` вызывает `setResultText`, а `restoreInfo` не сбрасывается (`onClose` не вызван) — значит модалка остаётся открытой и сообщение `{resultText}` внутри модалки отображается (`role="dialog"` не мешает `findByText`); затем мы нажимаем `screen.getByRole('button', { name: 'Объединить с текущими' })` — эта кнопка внутри открытой модалки одна — `confirmRestore('merge')` выполняется и `onClose()` закрывает модалку. Сходится!

Также поправим в коде `src/ui/SettingsView.tsx` выше строку `<label>` кнопки файла: у `<input type="file">` поставить `style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}` вместо `display: 'none'` (записывая файл в проект, применить именно этот вариант `style`).

- [ ] **Step 3: Запустить все тесты, typecheck и сборку**

Run: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test && npm run typecheck && npm run build`
Expected: все тесты проекта зелёные (домен, хранилище, синхронизация, стор, UI экранов и App shell), `tsc --noEmit` без ошибок, `vite build` собирает `dist`. Предлагаемый коммит-текст: `feat(ui): complete week, goals, settings views, backup/choice dialogs and navigation`.

---

### Task 11: Иконки PWA, проверка сборки манифеста/service worker и визуальная проверка в браузере

**Files:**
- Create: `scripts/make-icons.mjs`
- Modify: `package.json` (добавить script `"icons": "node scripts/make-icons.mjs"`)
- Create (генерацией): `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/favicon.svg` (обновлённый)

**Interfaces:**
- Consumes: Node.js `fs`, `path`, `zlib` (встроенные модули Node, без установки `sharp`/`canvas`!).
- Produces: валидные RGBA PNG-файлы (8-бит, color type 6) размеров 192×192 и 512×512 с сигнатурой PNG и корректным CRC32; собранный `dist` с `manifest.webmanifest` (ссылки на `./icons/icon-192.png` и `./icons/icon-512.png`), `icons/*` и `sw.js`.

- [ ] **Step 1: Написать `scripts/make-icons.mjs` и добавить скрипт `icons`**

Скрипт рисует иконку в стиле макета: светлый фон `#F3F5F8`, скруглённая белая плитка, синий квадрат-маркер слева и три горизонтальные полосы прогресса справа (первая полная синяя, вторая частичная голубая, третья пустая серая — как мини-дашборд).

`scripts/make-icons.mjs`:
```js
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([len, typeAndData, crc]);
}

function makePng(size, rgbaAt) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let pos = 0;
  for (let y = 0; y < size; y++) {
    raw[pos++] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = rgbaAt(x, y, size);
      raw[pos++] = r; raw[pos++] = g; raw[pos++] = b; raw[pos++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function insideRoundedRect(x, y, left, top, right, bottom, radius) {
  if (x < left || x >= right || y < top || y >= bottom) return false;
  const cx = x < left + radius ? left + radius : x >= right - radius ? right - radius - 1 : x;
  const cy = y < top + radius ? top + radius : y >= bottom - radius ? bottom - radius - 1 : y;
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2 || (x >= left + radius && x < right - radius) || (y >= top + radius && y < bottom - radius);
}

function drawPixel(x, y, s) {
  const u = (v) => v * s;
  const bg = [243, 245, 248, 255];
  if (!insideRoundedRect(x, y, u(0.06), u(0.06), u(0.94), u(0.94), u(0.14))) return bg;
  const white = [255, 255, 255, 255];
  const border = [201, 210, 223, 255];
  if (!insideRoundedRect(x, y, u(0.065), u(0.065), u(0.935), u(0.935), u(0.135))) return border;
  if (!insideRoundedRect(x, y, u(0.08), u(0.08), u(0.92), u(0.92), u(0.12))) return white;

  const blue = [29, 78, 216, 255];
  const lightBlue = [56, 189, 248, 255];
  const track = [237, 241, 247, 255];
  if (x >= u(0.16) && x < u(0.31) && y >= u(0.2) && y < u(0.34)) return blue;

  if (x >= u(0.37) && x < u(0.82)) {
    if (y >= u(0.22) && y < u(0.31)) return blue;
  }
  if (x >= u(0.16) && x < u(0.82) && y >= u(0.44) && y < u(0.56)) {
    if (x < u(0.64)) return blue;
    return track;
  }
  if (x >= u(0.16) && x < u(0.82) && y >= u(0.65) && y < u(0.77)) {
    if (x < u(0.35)) return lightBlue;
    return track;
  }
  return white;
}

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), makePng(size, drawPixel));
  console.log(`generated icon-${size}.png`);
}

fs.writeFileSync('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#FFFFFF" stroke="#C9D2DF" stroke-width="3"/><rect x="10" y="12" width="12" height="11" rx="2" fill="#1D4ED8"/><rect x="26" y="14" width="28" height="7" rx="2" fill="#1D4ED8"/><rect x="10" y="28" width="44" height="8" rx="2" fill="#EDF1F7"/><rect x="10" y="28" width="32" height="8" rx="2" fill="#1D4ED8"/><rect x="10" y="43" width="44" height="8" rx="2" fill="#EDF1F7"/><rect x="10" y="43" width="15" height="8" rx="2" fill="#38BDF8"/></svg>\n`);
console.log('generated favicon.svg');
```
В `package.json` в объект `scripts` добавить строку `"icons": "node scripts/make-icons.mjs",` (сохранить остальные scripts как есть).

- [ ] **Step 2: Запустить генерацию и проверить сигнатуру PNG и размеры**

Run:
```bash
export PATH="/c/Program Files/nodejs:$PATH" && npm run icons && node -e "const fs=require('fs'); for (const s of [192,512]) { const b=fs.readFileSync('public/icons/icon-'+s+'.png'); const sig=[137,80,78,71,13,10,26,10]; if (!sig.every((v,i)=>b[i]===v)) throw new Error('bad png sig'); const w=b.readUInt32BE(16), h=b.readUInt32BE(20); if (w!==s||h!==s) throw new Error('bad size '+w); console.log('PNG OK', s, w, h); }"
```
Expected: `generated icon-192.png`, `generated icon-512.png`, `PNG OK 192 192 192`, `PNG OK 512 512 512`.

- [ ] **Step 3: Полный прогон тестов и сборки production, проверка содержимого `dist`**

Run:
```bash
export PATH="/c/Program Files/nodejs:$PATH" && npm run test && npm run build && ls dist dist/icons && grep -o "icon-192.png" dist/manifest.webmanifest && grep -o "precacheAndRoute" dist/sw.js | head -1
```
Expected: все тесты PASS, сборка успешна; в `dist` есть `index.html`, `manifest.webmanifest`, `sw.js`, `icons/icon-192.png`, `icons/icon-512.png`, `favicon.svg`; grep находит и `icon-192.png` в манифесте, и `precacheAndRoute` в `sw.js` (service worker precache сформирован). Предлагаемый коммит-текст: `feat(pwa): add offline icons and verify production PWA bundle`.

- [ ] **Step 4: Визуальная проверка собранного приложения в браузере (десктоп + мобильный вид)**

1. Запустить preview-сервер собранного `dist` в фоне:
   ```bash
   export PATH="/c/Program Files/nodejs:$PATH" && npm run preview -- --port 4173 --host 127.0.0.1 --strictPort
   ```
   (фоновая задача Bash с `run_in_background: true`, запомнить `task_id` и остановить её в конце шага через `TaskStop`).
2. Через инструмент браузера (`mcp__desktop_browser__run`, протокол `kimi.browser/1.0.0`):
   - `browser.create_tab` `http://127.0.0.1:4173/` → `browser.switch_tab` на эту вкладку;
   - `page.visual.snapshot` — убедиться, что открылся экран «ДЕНЬ» в светлом техно-минимализме (белые карточки, синий акцент, кольцо прогресса, полоса недели, блоки «Цели с прогрессом» и «Задачи на день»);
   - через `page.elements.snapshot` и `page.element.fill`/`click` добавить задачу «Проверить сборку» и отметить чекбокс, перейти на «Неделю», «Цели» — снять `page.visual.snapshot` и проверить отсутствие наложений/обрезаний;
   - применить `tab.set_device_mode` с параметрами `{"enabled":true,"profileId":"pixel-7","orientation":"portrait","scaleMode":"fit"}` и `tab.navigate` на `http://127.0.0.1:4173/`, снять `page.visual.snapshot` — проверить одноколоночную мобильную раскладку и видимую нижнюю навигацию (День / Неделя / Цели / Настройки); переключиться по кнопкам нижней навигации (через `page.element.click` по `aria-label` «Вкладка Цели» и обратно «Вкладка День»);
   - отключить эмуляцию: `tab.set_device_mode` с `{"enabled":false}`.
3. Остановить фоновый preview-сервер (`TaskStop`).

---

### Task 12: Живой стоп-тест записи на Яндекс.Диск с токеном пользователя (+ страховка записи при блокировке CORS)

**Files:**
- Create (только ветка fallback при блокировке записи): `workers/yandex-put-relay.js`, `workers/yandex-put-relay.d.ts`, `src/sync/yandexPutRelay.test.ts`

**Interfaces:**
- Consumes: рабочая сборка `dist` из Task 11, аккаунт Яндекса пользователя и OAuth-приложение пользователя с правом `cloud_api:disk.app_folder`.
- Produces: подтверждённый факт, что PWA пишет `app:/planner-data.json` на Яндекс.Диск напрямую из браузера и перечитывает его с `confirmed: true`; либо (если браузер блокирует PUT на uploader) реализованный и протестированный fallback-Worker. Функция Worker (для тестируемости): `handleRelay(request: Request, env?: { ALLOWED_ORIGINS?: string }, fetchImpl?: typeof fetch): Promise<Response>` и default export для Workers runtime.

- [ ] **Step 1: Запросить у пользователя регистрацию OAuth-приложения и `client_id` (токен в чат НЕ запрашивать!)**

В сообщении пользователю дать краткую точную инструкцию (одно сообщение в чате и ждать ответа):
1. Откройте https://oauth.yandex.ru → «Создать приложение» (войти в ваш Яндекс-аккаунт).
2. Название — например `ДЕНЬ планировщик`.
3. Права: найти раздел «Яндекс.Диск» и отметить только **«Доступ к папке приложения на Яндекс.Диске»** (`cloud_api:disk.app_folder`).
4. Redirect URI: `https://oauth.yandex.ru/verification_code` (если форма просит поле; для «Сервисного приложения» выбирать не нужно — тип «Для доступа к API или отладки»).
5. Сохранить и прислать в чат **только Client ID** (строка вида `a1b2c3...`). **Токен присылать в чат не нужно** — вы вставите его сами в открытом окне приложения.

Дождаться ответа пользователя с `client_id`.

- [ ] **Step 2: Поднять собранное приложение на `127.0.0.1:4173` и предзаполнить `Client ID`**

1. Запустить в фоне `npm run preview -- --port 4173 --host 127.0.0.1 --strictPort` (через `export PATH="/c/Program Files/nodejs:$PATH" &&`).
2. Открыть вкладку браузера `http://127.0.0.1:4173/`, перейти в «Настройки» (клик по `getByRole('button', { name: 'Настройки' })`), через `page.elements.snapshot` найти поле `Client ID Яндекса` и заполнить его присланным `client_id` (`page.element.fill`).
3. Попросить пользователя в открытой вкладке панели браузера (предварительно сделать `browser.switch_tab`, чтобы пользователь видел именно эту вкладку):
   - нажать на ссылку «Получить токен в Яндексе ↗»;
   - в открывшейся официальной странице Яндекса разрешить доступ и скопировать показанный токен (или скопировать адрес страницы из адресной строки, если токен в адресе);
   - вернуться во вкладку приложения, вставить скопированное в поле «Токен Яндекс.Диска» и нажать «Сохранить и проверить»;
   - написать в чат «готово».
4. После сообщения «готово» — снять `page.text.snapshot` (scope viewport или document) и/или `page.visual.snapshot` вкладки приложения и проверить:
   - в блоке статуса видно «Подключение работает: папка приложения на Яндекс.Диске доступна.» (если нет — прочитать текст ошибки: при «Нет доступа к папке приложения» проверить, что у OAuth-приложения стоит право `cloud_api:disk.app_folder` и что это именно приложение-Диск, а не Яндекс 360 для бизнеса; при ошибке прав повторить с новым токеном после проверки прав).

- [ ] **Step 3: Проверка реальной записи и перечитывания `planner-data.json`**

1. Перейти в «День» (клик по кнопке `День`), ввести задачу `Стоп-тест Диска` и нажать «Добавить» (через `page.element.fill` и `page.element.click`).
2. Подождать синхронизацию: `page.wait_for` с условием `{"kind":"text","text":"Я.Диск · синхронизировано","state":"present"}` (`timeoutMs: 30000`).
3. Проверить `page.text.snapshot` в Настройках — строка `Последняя подтверждённая синхронизация: HH:MM` присутствует.
   - Пояснение: наш клиент ставит зелёный статус только после фактического выполнения `resources/upload` → `PUT` → (при наличии `operation_id`) `success` → перечитывания файла с Диска и проверки, что наша задача там есть. Значит зелёный статус доказывает, что прямая запись из браузера работает и страховка не нужна!
   - Дополнительная независимая проверка (необязательная, если пользователь хочет убедиться глазами): веб-интерфейс `disk.yandex.ru` → «Приложения» → папка с названием приложения пользователя → файл `planner-data.json` существует.
4. Убрать тестовую задачу через кнопку `Удалить Стоп-тест Диска` и дождаться повторной зелёной синхронизации (проверяет удаление tombstone).
5. Остановить фоновый preview-сервер (`TaskStop`), если дальше не идём сразу в проверку публикации.

Если на Step 2 или Step 3 проверка подключения прошла (`verifyToken` 200), но запись файла стабильно падает с ошибкой «Не удалось записать файл на Яндекс.Диск (сеть/CORS)» или HTTP 500 на `PUT` — **прямая запись из браузера заблокирована Яндексом**. Тогда выполнить Step 4 (страховка записи), предварительно получив согласие пользователя в чате. Если же запись прошла — Step 4 пропускается целиком, файлы Worker в проект не добавляются.

- [ ] **Step 4 (только при блокировке прямой записи и с согласия пользователя): Страховочный Cloudflare Worker записи**

1. Предупредить пользователя: данные по-прежнему хранятся только на его устройствах и Яндекс.Диске; Worker — маленькая serverless-функция в **его** бесплатном аккаунте Cloudflare, которая только пересылает тело файла на временную подписанную ссылку Яндекса, **не видит OAuth-токен Яндекса** (клиент получает `href` у Яндекса сам) и ничего не хранит.

2. Написать `workers/yandex-put-relay.d.ts`:
```ts
export declare function isAllowedUploadUrl(rawUrl: string): boolean;
export declare function handleRelay(
  request: Request,
  env?: { ALLOWED_ORIGINS?: string },
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>
): Promise<Response>;
declare const _default: { fetch(request: Request, env?: { ALLOWED_ORIGINS?: string }): Promise<Response> };
export default _default;
```

3. Написать `workers/yandex-put-relay.js`:
```js
const MAX_BODY_CHARS = 5 * 1024 * 1024;

export function isAllowedUploadUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length > 4096) return false;
  let u;
  try { u = new URL(rawUrl); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  const h = u.hostname.toLowerCase();
  const isYandex = h.endsWith('.yandex.net') || h.endsWith('.yandex.ru') || h.endsWith('.yandex.com');
  return isYandex && (h.includes('uploader') || h.includes('disk'));
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowedRaw = (env && typeof env.ALLOWED_ORIGINS === 'string') ? env.ALLOWED_ORIGINS : '';
  const allowed = allowedRaw.split(',').map((s) => s.trim()).filter(Boolean);
  const allowOrigin = allowed.length === 0 ? (origin || '*') : (allowed.includes(origin) ? origin : '');
  const h = new Headers({
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
  });
  if (allowOrigin) h.set('Access-Control-Allow-Origin', allowOrigin);
  return h;
}

function jsonWithCors(obj, status, corsHdrs) {
  const h = new Headers(corsHdrs);
  h.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(obj), { status, headers: h });
}

export async function handleRelay(request, env = {}, fetchImpl = fetch) {
  const ch = corsHeaders(request, env);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
  if (request.method !== 'POST') return jsonWithCors({ error: 'Method Not Allowed' }, 405, ch);

  const origin = request.headers.get('Origin') || '';
  const allowedRaw = typeof env.ALLOWED_ORIGINS === 'string' ? env.ALLOWED_ORIGINS : '';
  const allowed = allowedRaw.split(',').map((s) => s.trim()).filter(Boolean);
  if (allowed.length > 0 && !allowed.includes(origin)) {
    return jsonWithCors({ error: 'Origin not allowed' }, 403, ch);
  }

  let payload;
  try { payload = await request.json(); } catch { return jsonWithCors({ error: 'Invalid JSON' }, 400, ch); }
  const href = payload && typeof payload.href === 'string' ? payload.href : '';
  const body = payload && typeof payload.body === 'string' ? payload.body : '';
  if (!isAllowedUploadUrl(href) || !body || body.length > MAX_BODY_CHARS) {
    return jsonWithCors({ error: 'Invalid target URL or body' }, 400, ch);
  }

  const upstream = await fetchImpl(href, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream' },
    body
  });
  return jsonWithCors({ status: upstream.status }, 200, ch);
}

export default {
  async fetch(request, env) {
    return handleRelay(request, env, (input, init) => fetch(input, init));
  }
};
```

4. Написать тест `src/sync/yandexPutRelay.test.ts`:
```ts
import { describe, it, expect, vi } from 'vitest';
import { handleRelay, isAllowedUploadUrl } from '../../workers/yandex-put-relay.js';

describe('yandex-put-relay worker', () => {
  it('isAllowedUploadUrl пропускает только https-хосты uploader/disk Яндекса', () => {
    expect(isAllowedUploadUrl('https://uploader5.disk.yandex.net/upload-target/abc')).toBe(true);
    expect(isAllowedUploadUrl('https://uploader1d.dst.yandex.net/upload-target/x')).toBe(true);
    expect(isAllowedUploadUrl('https://evil.com/?next=yandex.net')).toBe(false);
    expect(isAllowedUploadUrl('http://uploader5.disk.yandex.net/x')).toBe(false);
    expect(isAllowedUploadUrl('not-a-url')).toBe(false);
  });

  it('OPTIONS отвечает 204 с CORS', async () => {
    const res = await handleRelay(new Request('https://relay.workers.dev/relay', { method: 'OPTIONS', headers: { Origin: 'https://example.com' } }), {});
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://example.com');
  });

  it('при валидном href выполняет PUT без Origin и возвращает { status: 201 } с HTTP 200', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fakeFetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(null, { status: 201 });
    });
    const req = new Request('https://relay.workers.dev/relay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://user.github.io' },
      body: JSON.stringify({ href: 'https://uploader2.disk.yandex.net/upload-target/xyz', body: '{"a":1}' })
    });
    const res = await handleRelay(req, { ALLOWED_ORIGINS: 'https://user.github.io' }, fakeFetch);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 201 });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://user.github.io');
    expect(fakeFetch).toHaveBeenCalledTimes(1);
    expect(calls[0].init?.method).toBe('PUT');
    expect(calls[0].init?.body).toBe('{"a":1}');
    expect(new Headers(calls[0].init?.headers).get('Origin')).toBeNull();
  });

  it('блокирует чужой Origin и посторонние URL до обращения к fetch', async () => {
    const fakeFetch = vi.fn(async () => new Response(null, { status: 201 }));
    const badOrigin = await handleRelay(new Request('https://relay.workers.dev/relay', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.com' },
      body: JSON.stringify({ href: 'https://uploader2.disk.yandex.net/up/1', body: 'x' })
    }), { ALLOWED_ORIGINS: 'https://user.github.io' }, fakeFetch);
    expect(badOrigin.status).toBe(403);

    const badUrl = await handleRelay(new Request('https://relay.workers.dev/relay', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://user.github.io' },
      body: JSON.stringify({ href: 'https://evil.com/up/1', body: 'x' })
    }), { ALLOWED_ORIGINS: 'https://user.github.io' }, fakeFetch);
    expect(badUrl.status).toBe(400);
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});
```
Запустить: `export PATH="/c/Program Files/nodejs:$PATH" && npm run test -- src/sync/yandexPutRelay.test.ts && npm run typecheck` → ожидается PASS и чистый typecheck.

5. Деплой в аккаунт Cloudflare пользователя (только с его явным согласием):
   - `npx wrangler --version` — при первом запуске npx спросит скачать `wrangler` (`yes` на скачивание);
   - `npx wrangler login` — **пользователь подтверждает вход в Cloudflare в браузере** (авторизация Cloudflare — действие самого пользователя);
   - деплой с фиксацией разрешённых origin (`localhost` для текущего стоп-теста, плюс URL GitHub Pages/Cloudflare Pages из Task 13 через запятую — например `http://127.0.0.1:4173,http://localhost:4173`):
     `npx wrangler deploy workers/yandex-put-relay.js --name day-planner-put-relay --compatibility-date 2025-01-01 --var "ALLOWED_ORIGINS:http://127.0.0.1:4173,http://localhost:4173"`
   - полученный URL `https://day-planner-put-relay.<subdomain>.workers.dev/relay` ввести в настройках приложения («Прокси записи (обычно не нужен)» → поле `URL прокси записи` → «Сохранить адрес прокси»), перезагрузить вкладку и повторить Step 3 — дождаться зелёного «Я.Диск · синхронизировано».
   - После деплоя в Task 13 добавить публичный origin сайта в `ALLOWED_ORIGINS` и передеплоить командой с расширенным `--var "ALLOWED_ORIGINS:..."`.

---

### Task 13: Публикация кода на постоянный HTTPS-адрес и проверка синхронизации между устройствами

**Files:**
- Create (при выборе GitHub Pages): `.github/workflows/deploy.yml`
- Create: `README.md` (краткая памятка пользователя: что это за приложение, как подключить Яндекс.Диск и приложение «Тренировки», как сделать резервную копию, где лежат данные)

**Interfaces:**
- Consumes: протестированная сборка `dist`, выбор пользователя между GitHub Pages и Cloudflare Pages, явное согласие пользователя на создание репозитория/коммит/push (если GitHub Pages).
- Produces: публичный постоянный HTTPS URL приложения PWA, открывающийся с телефона независимо от ПК, и проверенная синхронизация двух раздельных хранилищ браузера через `app:/planner-data.json`.

- [ ] **Step 1: Спросить пользователя, какой бесплатный хостинг кода использовать**

Задать один вопрос в чате через `AskUserQuestion`:
- **GitHub Pages (Recommended, если есть GitHub-аккаунт)** — нужен вход через GitHub и явное согласие на `git init`, первый коммит и push публичного репозитория с кодом (в коде нет данных и токенов — проверено). Обновления сайта идут автоматически при push в `main` через GitHub Actions.
- **Cloudflare Pages** — развёртывание папки `dist` командой `npx wrangler pages deploy` (нужен вход в Cloudflare пользователя через браузер). Без Git-репозитория и коммитов.

Дождаться выбора пользователя.

- [ ] **Step 2: Написать `README.md` (в обоих вариантах) и `.github/workflows/deploy.yml` (только для GitHub Pages)**

`README.md` (на русском, практичный):
- разделы: «Что это», «Как устроены данные» (локально на устройстве + JSON-файл в папке приложения на Яндекс.Диске, никаких внешних БД), «Разовая настройка синхронизации» (регистрация OAuth-приложения с правом только `cloud_api:disk.app_folder`, Client ID одинаковый на всех устройствах, получение токена через кнопку в Настройках), «Подключение тренировок» (ссылка на раздел «Планировщик дня» в настройках Android-приложения «Тренировки»; планировщик читает только `workout-facts.json` и работает и без него), «Резервные копии» (кнопка «Скачать JSON», разница «Объединить» и «Полная замена»), «Разработка и сборка» (`npm install`, `npm run test`, `npm run build`, `npm run preview`).

`.github/workflows/deploy.yml` (только если выбран GitHub Pages):
```yaml
name: Deploy PWA to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run test
      - run: npm run build
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

Перед GitHub-операциями проверить `.gitignore` (уже содержит `node_modules`, `dist`, `.env*` — при необходимости добавить `.wrangler` и `.dev.vars` в `.gitignore`).

- [ ] **Step 3: Развёртывание на выбранный хостинг**

Вариант A — **GitHub Pages** (выполнять только после явного согласия пользователя на `git init`, коммит и push и выбора имени репозитория — по умолчанию `day-planner`):
1. Проверить `gh --version` и `gh auth status` в Git Bash. Если `gh` не установлен — спросить согласие и выполнить `cmd //c "winget install --id GitHub.cli --exact --accept-package-agreements --accept-source-agreements"`. Вход `gh auth login` (или вход через браузер `gh auth login --web --git-protocol https`) проходит сам пользователь интерактивно.
2. Настроить `git config --global user.name`/`user.email`, только если они не заданы (не менять существующие настройки пользователя: сначала прочитать `git config user.name` и `git config user.email`; если пусто — попросить пользователя указать имя и email или использовать GitHub noreply email).
3. Проверить, что `.github/workflows/deploy.yml` содержит `url: ${{ steps.deployment.outputs.page_url }}` корректно, `.gitignore` содержит `node_modules`, `dist`, `.env*`, и что в рабочей папке нет секретов.
4. Инициализация и публикация:
   ```bash
   cd "/c/Users/feoni/ClaudeBest/DayPlanner"
   git init -b main
   git add package.json package-lock.json tsconfig.json vite.config.ts index.html .gitignore public src scripts workers README.md docs .github
   git status --short
   ```
   Показать пользователю список файлов или убедиться, что в `git status` нет `.env`, токенов и `node_modules`. Затем после согласия:
   ```bash
   git commit -m "feat: Day Planner PWA with Yandex Disk sync and workouts integration"
   gh repo create day-planner --public --source=. --remote=origin --push
   ```
5. Включить GitHub Pages для репозитория с источником «GitHub Actions»:
   - `gh api repos/{owner}/{repo}/pages -X POST -f build_type=workflow` (если Pages уже включён — `gh api repos/{owner}/{repo}/pages -X PUT -f build_type=workflow`; проверить ответ кодом 200/201 или сообщением «already exists»).
6. Подождать завершения Actions: `gh run list --limit 1` → `gh run watch <run-id> --exit-status` (ожидание завершения сборки и деплоя, обычно 1–3 минуты). Если `npm run test` в CI упал — исправить по выводу логов `gh run view --log-failed` и повторить (коммит исправления — согласовать с пользователем, он уже дал согласие на публикацию работающего кода).
7. Получить итоговый URL: `gh api repos/{owner}/{repo}/pages --jq .html_url` (вида `https://<user>.github.io/day-planner/`).

Вариант B — **Cloudflare Pages** (если выбран Cloudflare):
1. `npx wrangler login` — выполняет/подтверждает пользователь в браузере.
2. `npm run build` — пересобрать `dist` свежим.
3. `npx wrangler pages project create day-planner --production-branch main` (если проект уже есть — пропустить при ошибке «already exists»).
4. `npx wrangler pages deploy dist --project-name day-planner --branch main` → в выводе получить URL вида `https://day-planner.pages.dev` (или последний деплой-URL `https://<hash>.day-planner.pages.dev` — основной рабочий URL `https://day-planner.pages.dev`).

- [ ] **Step 4: Проверка открытия на постоянном HTTPS URL и сквозной синхронизации «ПК ↔ второе окно/телефон»**

1. Открыть постоянный URL в браузере (`browser.create_tab` с URL из Step 3 → `browser.switch_tab`), снять `page.visual.snapshot` — приложение грузится по HTTPS, иконки/шрифты отображаются, полоса недели и «ДЕНЬ» на месте.
2. Подключить Яндекс.Диск на этом новом origin: поскольку `localStorage` привязан к origin, на новом домене нужно один раз ввести `Client ID` и токен (самим пользователем — как в Task 12 Step 2: открыть приложение в видимой вкладке, предзаполнить Client ID, пользователь вставляет токен и нажимает «Сохранить и проверить»). Убедиться по тексту/скриншоту, что статус стал «Я.Диск · синхронизировано».
3. Проверка синхронизации между двумя изолированными контекстами (привлекая пользователя — один простой шаг для него):
   - Попросить пользователя **на телефоне** открыть полученный HTTPS-адрес в браузере, перейти в «Настройки», ввести тот же `Client ID` (можно предварительно отправить ему client_id одним текстовым сообщением в мессенджер или сказать), получить/ввести свой токен Яндекса (можно тем же способом через «Получить токен» — на телефоне страница Яндекса покажет токен для копирования) и нажать «Сохранить и проверить».
   - Попросить пользователя написать «подключил телефон», затем через браузерный инструмент на ПК добавить задачу `Проверка связи с телефоном` и нажать «Синхронизировать сейчас» (или дождаться авто-отправки через 3 с), а пользователь на телефоне обновляет страницу/нажимает синхронизацию — **пользователь подтверждает, что видит задачу на телефоне**.
   - Попросить пользователя на телефоне отметить эту задачу выполненной (или добавить свою задачу с телефона) — проверить через браузерный инструмент на ПК, что изменение приехало в течение до 60 с (или сразу после кнопки «Синхронизировать сейчас» на ПК). Также проверить, что удалённая задача не вернулась обратно.
   - Если на телефоне неудобно вводить токен с первого раза — проверить через второй контекст браузера на ПК (например, окно приватного просмотра Edge/Chrome пользователя с тем же URL и токеном): логика раздельного `localStorage` и общей папки Диска идентична. При наличии реального телефона пользователя предпочесть проверку на телефоне.
4. Если использовался страховочный Worker записи (из Step 4 Task 12) — расширить `ALLOWED_ORIGINS` у Worker на новый HTTPS-origin (передеплоить `npx wrangler deploy ... --var "ALLOWED_ORIGINS:https://<итоговый-домен>,http://127.0.0.1:4173"`), проверить синхронизацию с этого домена и проверить, что на телефоне она тоже работает (обновить страницу на телефоне).
5. Проверка независимости от ПК: остановить все локальные `vite`/`preview` серверы, убедиться через `TaskList`, что активных фоновых серверов проекта не осталось. Попросить пользователя открыть URL на телефоне — приложение открывается по интернету и синхронизируется без какого-либо запущенного сервера на ПК.
6. Установка PWA:
   - На ПК в Chrome/Edge пользователя: меню браузера (⋮) → «Установить ДЕНЬ…» (или иконка установки в адресной строке) — проверить, что появилось отдельное окно приложения с иконкой и оно работает.
   - На телефоне Huawei (браузер): меню браузера → «Добавить на рабочий стол» — появляется ярлык «ДЕНЬ». (В браузере инструмента Kimi установка в ОС не делается — это ручное действие пользователя на его устройствах, отметить в отчёте как проверенное/подтверждённое пользователем.)

- [ ] **Step 5: Финальный отчёт по PWA и предложение коммит-сообщения (коммит не делать без согласия)**

Сводка пользователю:
- какие команды прогнаны и результаты (`npm run test` — количество тестов, `npm run build` — успешно, браузерные снимки);
- постоянный URL PWA;
- работала ли прямая запись на Яндекс.Диск (без посредника) или используется страховочный Worker (и где он развёрнут);
- что проверено с телефоном, а что осталось проверить на реальном телефоне (если не проверялось);
- напоминание, что доработка Android-приложения «Тренировки» для автовыгрузки `workout-facts.json` и кнопки deep link выполняется отдельным планом `2026-12-30-workout-facts-sync-android.md` (пока сводки нет — карточка тренировки в PWA скрыта и планировщик полноценно работает);
- предлагаемое коммит-сообщение текстом (коммит/push только с разрешения пользователя).
