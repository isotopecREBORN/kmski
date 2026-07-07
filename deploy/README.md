# Production Domain Setup

To make `https://app.kamski.pro/` open this project, you need server routing outside the app itself.

## 1. Point the domain to the server

Create a DNS `A` record:

- Host: `app`
- Value: your server IP (e.g. `144.31.236.29`)

## 2. Deploy the project (not from `/root` alone)

**Important:** `shared/routes.ts` is only API paths + Zod schemas (~677 lines). It must start with `import { z } from 'zod'`.  
`server/routes.ts` is the Express app (~1529 lines) and starts with `import type { Express } from "express"`.

If `shared/routes.ts` has 1500+ lines and `firebase` — it was overwritten by `server/routes.ts`. Fix:

```bash
cd /root   # каталог проекта
bash deploy/fix-shared-routes.sh
# или: scp с ПК файл shared/routes.ts и deploy/shared-routes.ts
npm run build
```

Clone or upload the repo, then work **inside the project folder**:

```bash
cd /var/www/Kamski-Trade-Gateway   # путь может отличаться — главное: каталог с package.json
npm install
cp .env.example .env               # и заполните секреты на сервере
npm run build                      # создаёт dist/index.cjs и фронт в dist/public
```

Проверка перед запуском:

```bash
ls -la dist/index.cjs              # файл должен существовать
```

Ручной запуск (для проверки):

```bash
cd /var/www/Kamski-Trade-Gateway
PORT=5000 NODE_ENV=production node dist/index.cjs
```

Не запускайте `npm run start` из `/root` — там нет `dist/index.cjs`, будет `MODULE_NOT_FOUND`.

## 3. Run with systemd

The app listens on `127.0.0.1:5000` (Nginx proxies to it).

```bash
sudo cp deploy/systemd/kamski-trade-gateway.service /etc/systemd/system/
sudo chown -R www-data:www-data /var/www/Kamski-Trade-Gateway
sudo systemctl daemon-reload
sudo systemctl enable kamski-trade-gateway
sudo systemctl restart kamski-trade-gateway
sudo systemctl status kamski-trade-gateway
```

Logs on failure:

```bash
journalctl -u kamski-trade-gateway -n 80 --no-pager
```

## 4. Put Nginx in front of the app

```bash
sudo cp deploy/nginx/app.kamski.pro.conf /etc/nginx/sites-available/app.kamski.pro.conf
sudo ln -sf /etc/nginx/sites-available/app.kamski.pro.conf /etc/nginx/sites-enabled/app.kamski.pro.conf
```

## 5. Issue HTTPS certificates

```bash
sudo apt update
sudo apt install nginx certbot python3-certbot-nginx
sudo certbot --nginx -d app.kamski.pro
```

## 6. Reload Nginx

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 502 Bad Gateway

Usually means Node is not listening on port 5000:

1. `dist/index.cjs` missing → run `npm run build` in the project directory.
2. Service started from wrong folder → fix `WorkingDirectory` in systemd.
3. `PORT` not set and old build used port 80 → set `PORT=5000` in `.env` or systemd.
4. Crash on startup (Firebase `.json`, `.env`) → check `journalctl -u kamski-trade-gateway`.

After that, `https://app.kamski.pro/` proxies to the app on port `5000`.
