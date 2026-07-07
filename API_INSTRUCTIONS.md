# PocketOption Signal Service — Инструкция по подключению

## Быстрый старт

### 1. Получить SSID из PocketOption

1. Зайдите на [pocketoption.com](https://pocketoption.com) и войдите в аккаунт
2. Откройте **DevTools** (F12) → вкладка **Network** → фильтр **WS**
3. Перезагрузите страницу, найдите WebSocket-соединение
4. Во вкладке **Messages** найдите сообщение начинающееся с `42["auth",`
5. Скопируйте **всё сообщение целиком**:

```
42["auth",{"session":"ваш_session_id","isDemo":1,"uid":12345678,"platform":1}]
```

### 2. Добавить SSID в .env

```env
SSID=42["auth",{"session":"ваш_session_id","isDemo":1,"uid":12345678,"platform":1}]
```

> ⚠️ `"isDemo":1` — демо-счёт, `"isDemo":0` — реальный счёт

### 3. Запустить сервис

```bash
python run_signals.py
```

---

## Поддерживаемые таймфреймы

| ID   | Секунд | Описание     |
|------|--------|--------------|
| S15  | 15     | 15 секунд    |
| S30  | 30     | 30 секунд    |
| M1   | 60     | 1 минута     |
| M2   | 120    | 2 минуты     |
| M3   | 180    | 3 минуты     |
| M4   | 240    | 4 минуты     |
| M5   | 300    | 5 минут      |

---

## REST API

### Базовый URL
```
https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev
```

### GET /health — проверка соединения

```bash
curl https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/health
```

```json
{
  "status": "ok",
  "po_connected": true
}
```

---

### GET /pairs — список всех пар

```bash
# Все пары
curl https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/pairs

# Только OTC
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/pairs?type=otc"

# Только обычные
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/pairs?type=regular"
```

```json
{
  "count": 121,
  "pairs": ["EURUSD", "EURUSD_otc", "GBPUSD_otc", ...],
  "otc_count": 66,
  "regular_count": 55
}
```

---

### GET /signal — сигнал по одной паре (запрос по требованию)

**Параметры:**
- `pair` — символ пары (обязательный)
- `timeframe` — таймфрейм (по умолчанию M1)

**Для OTC пары:**
```bash
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/signal?pair=EURUSD_otc&timeframe=M1"
```

**Для обычной Forex пары:**
```bash
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/signal?pair=EURUSD&timeframe=M5"
```

**Для золота:**
```bash
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/signal?pair=XAUUSD&timeframe=M3"
```

**Ответ:**
```json
{
  "pair": "EURUSD_otc",
  "timeframe": "M1",
  "direction": "CALL",
  "confidence": 70,
  "score": 7,
  "trend": "bullish",
  "rsi": 38.5,
  "price": 1.08542,
  "patterns": ["hammer", "bullish_engulfing"],
  "order_blocks": {
    "bullish_ob": { "high": 1.0860, "low": 1.0848, "index": 12 },
    "bearish_ob": null
  },
  "levels": {
    "support": [1.0840, 1.0820],
    "resistance": [1.0870, 1.0890]
  },
  "candles_used": 200,
  "generated_at": "2026-03-16T10:00:00+00:00",
  "expiry_seconds": 60
}
```

**Значения `direction`:**
- `CALL` — покупка (цена пойдёт вверх)
- `PUT` — продажа (цена пойдёт вниз)
- `WAIT` — нет чёткого сигнала, лучше подождать

---

### GET /signal/batch — сигналы для нескольких пар сразу

```bash
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/signal/batch?pairs=EURUSD_otc,GBPUSD_otc,USDJPY_otc&timeframe=M1"
```

```json
{
  "timeframe": "M1",
  "signals": [
    { "pair": "EURUSD_otc", "direction": "CALL", "confidence": 70 },
    { "pair": "GBPUSD_otc", "direction": "PUT",  "confidence": 60 },
    { "pair": "USDJPY_otc", "direction": "WAIT", "confidence": 30 }
  ]
}
```

---

### GET /signal/all_otc — сигналы по всем OTC парам

```bash
# Все OTC пары
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/signal/all_otc?timeframe=M1"

# Только CALL сигналы
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/signal/all_otc?timeframe=M1&direction_filter=CALL"

# Только PUT сигналы
curl "https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/signal/all_otc?timeframe=M1&direction_filter=PUT"
```

Результат отсортирован по убыванию `confidence`.

---

## WebSocket API — автопоставка сигналов

### Подключение

```
wss://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/ws/signals
```

### Протокол

Все сообщения — JSON.

**Клиент → Сервер:**

| action        | Параметры                    | Описание                  |
|---------------|------------------------------|---------------------------|
| `subscribe`   | `pair`, `timeframe`          | Подписаться на сигналы    |
| `unsubscribe` | `pair`, `timeframe`          | Отписаться                |
| `ping`        | —                            | Проверка соединения       |

**Сервер → Клиент:**

| type           | Описание                              |
|----------------|---------------------------------------|
| `subscribed`   | Подписка принята                      |
| `signal`       | Готовый сигнал (все поля как в REST)  |
| `unsubscribed` | Отписка принята                       |
| `error`        | Ошибка                                |
| `pong`         | Ответ на ping                         |

Сигналы приходят автоматически каждые N секунд, где N = `expiry_seconds` таймфрейма.

---

### Пример на JavaScript (браузер / Node.js)

```javascript
const ws = new WebSocket('wss://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/ws/signals');

ws.onopen = () => {
  // Подписаться на OTC пару EURUSD M1
  ws.send(JSON.stringify({
    action: 'subscribe',
    pair: 'EURUSD_otc',
    timeframe: 'M1'
  }));

  // Подписаться ещё на одну пару
  ws.send(JSON.stringify({
    action: 'subscribe',
    pair: 'GBPUSD_otc',
    timeframe: 'S30'
  }));
};

ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);

  if (msg.type === 'signal') {
    console.log(`[${msg.pair}/${msg.timeframe}] ${msg.direction} | conf: ${msg.confidence}%`);
    // Ставить ордер если direction != 'WAIT' и confidence > 60
    if (msg.direction !== 'WAIT' && msg.confidence >= 60) {
      placeOrder(msg.pair, msg.direction, msg.expiry_seconds);
    }
  }
};

ws.onerror = console.error;
```

---

### Пример на Python

```python
import asyncio
import json
import websockets

BASE_URL = "a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev"

async def receive_signals():
    uri = f"wss://{BASE_URL}/ws/signals"
    async with websockets.connect(uri) as ws:
        # Подписка
        await ws.send(json.dumps({
            "action": "subscribe",
            "pair": "EURUSD_otc",
            "timeframe": "M1"
        }))

        # Несколько пар
        for pair in ["GBPUSD_otc", "USDJPY_otc", "XAUUSD_otc"]:
            await ws.send(json.dumps({
                "action": "subscribe",
                "pair": pair,
                "timeframe": "M1"
            }))

        # Получение сигналов
        async for raw in ws:
            msg = json.loads(raw)
            if msg["type"] == "signal":
                print(f"{msg['pair']} | {msg['direction']} | conf={msg['confidence']}%")

asyncio.run(receive_signals())
```

---

## Логика анализа

Сигнал формируется по системе баллов, включающей:

### 1. Ордер-блоки (Order Blocks)
Зоны, где были совершены крупные институциональные ордера — последняя противоположная свеча перед сильным импульсом. При нахождении цены в зоне ордер-блока добавляется ±3 балла.

### 2. Паттерны свечей
Анализируются последние 3 свечи:
- **Бычьи:** Hammer, Bullish Engulfing, Morning Star, Three White Soldiers
- **Медвежьи:** Shooting Star, Bearish Engulfing, Evening Star, Three Black Crows, Doji

### 3. Ключевые уровни (Support & Resistance)
Локальные максимумы/минимумы с множественными касаниями. При нахождении цены вблизи уровня — ±2 балла.

### 4. Тренд (EMA 10 / EMA 30)
Направление краткосрочного тренда: bullish / bearish / neutral. ±2 балла.

### 5. RSI (14)
- RSI < 30 → перепроданность → +3 (CALL)
- RSI > 70 → перекупленность → −3 (PUT)

### Итоговый сигнал
| Сумма баллов | Сигнал |
|-------------|--------|
| ≥ +3        | CALL   |
| ≤ −3        | PUT    |
| от −2 до +2 | WAIT   |

---

## Swagger UI

Интерактивная документация:
```
https://a12886e8-49a6-4e58-b782-6c625fad3ab8-00-38iuatljvth4h.worf.replit.dev/docs
```
