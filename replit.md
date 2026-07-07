# Kamski Trade — Telegram Mini App

A full-stack Telegram Mini App for PocketOption trading signals.

## Stack
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + Radix UI + wouter
- **Backend**: Express 5 + TypeScript (tsx)
- **Database**: SQLite (via better-sqlite3, `USE_LOCAL_DB=true`) — Firebase/Firestore is supported but bypassed locally
- **Auth**: Telegram WebApp identity + session (express-session)
- **Run**: `npm run dev` → Express serves on port 5000, Vite HMR bundled together

## How to run
```bash
npm install
npm run dev
```
App serves on **port 5000**.

## Key environment variables
Configured in `.env`. Most values are pre-filled. Missing optional values:
- `TELEGRAM_GATEWAY_BOT_TOKEN` — Telegram bot token for gateway features
- `TELEGRAM_WEBAPP_BOT_USERNAME` — bot username for Mini App deep link
- `FMP_API_KEY` — Financial Modeling Prep API (for Forex signals)

## Multilanguage (i18n)
- System: custom React context in `client/src/lib/i18n.tsx`
- Languages: **English** (default) and **Russian**
- Persisted in `localStorage` under key `app_language`
- Language switcher: **Profile page** → toggle between EN / RU
- Admin panel (`/admin`, `/admin/analytics`) always renders in Russian (forced via `LanguageProvider`)
- All non-admin pages use `useI18n()` / `t()` for user-visible strings

## User preferences
- Default language: English
