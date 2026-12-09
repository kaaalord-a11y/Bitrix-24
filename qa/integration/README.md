# Интеграционные проверки

Скрипт проверяет сессии права и одновременную работу пользователей

## Что нужно

Node 20 или новее
PostgreSQL
Запущенный backend с маршрутами auth workspaces boards

## Шаги

1 Создать тестовую базу

```sql
CREATE DATABASE bitrix24_integration;
```

2 Применить схему

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d bitrix24_integration -f qa/integration/test-schema.sql
```

3 Настроить backend .env

```env
DATABASE_URL=postgresql://postgres:password@127.0.0.1:5432/bitrix24_integration
JWT_SECRET=длинная случайная строка
PORT=3000
FRONTEND_ORIGIN=http://localhost:5173
```

4 Запустить backend

```powershell
npm run build
npm start
```

5 Запустить проверки

```powershell
node qa/integration/session-tests.cjs
```

Результат печатается в консоль и пишется в qa/integration/results.json
Данные сессии пишутся в qa/integration/state.json

## Важно

test-schema.sql это тестовая схема
Она восстановлена по SQL запросам backend
Полная схема бд.sql в репозитории отсутствует
Для продакшена использовать настоящую схему

## Ручные проверки потери соединения

RECON-03 остановить backend и запустить снова
Старый токен должен продолжить работать

RECON-04 остановить PostgreSQL и запустить снова
Backend должен восстановить соединение без рестарта

RECON-05 запросить api health при остановленной базе
Должен быть 500 JSON без стека
