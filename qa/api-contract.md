# Контракт API Bitrix-24

Версия 1.0

Документ фиксирует единый контракт для frontend и backend
Основа для тест кейсов и Postman
Меняем только через PR

Базовый URL http://localhost:3000/api
Формат JSON
Заголовок Content-Type application/json
Авторизация Authorization Bearer token

## 1 Общие правила

Все ответы JSON
Все ошибки в едином формате
Пароль и хеш не возвращаются никогда
Даты в ISO 8601
Токен не пишем в URL и в логи

## 2 Формат ошибок

```json
{
  "error": "validation_error",
  "message": "Понятное описание ошибки"
}
```

Коды ошибок

| error | HTTP | Когда |
|---|---|---|
| validation_error | 400 | неверные или пустые данные |
| unauthorized | 401 | нет токена или токен неверный или истек |
| forbidden | 403 | нет прав на объект |
| not_found | 404 | объект не найден |
| conflict | 409 | email уже занят |
| too_many_requests | 429 | слишком много попыток входа |
| internal_error | 500 | ошибка сервера без стека и SQL |

## 3 Health

GET /api/health

Ответ 200

```json
{ "status": "ok" }
```

Если база недоступна 503

```json
{ "status": "error", "message": "database unavailable" }
```

## 4 Регистрация

POST /api/auth/register

```json
{
  "email": "user@example.com",
  "password": "Passw0rd123",
  "name": "Иван"
}
```

Правила
email корректный и уникальный без учета регистра
password минимум 8 символов
name от 1 до 160 символов
пробелы по краям обрезаем

Ответ 201

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "name": "Иван",
    "createdAt": "2026-12-02T10:00:00.000Z"
  }
}
```

Ошибки 400 validation_error 409 conflict

## 5 Вход

POST /api/auth/login

```json
{ "email": "user@example.com", "password": "Passw0rd123" }
```

Ответ 200

```json
{
  "token": "jwt",
  "user": { "id": "uuid", "email": "user@example.com", "name": "Иван" }
}
```

Ошибки 400 401 429

При неверной паре email и пароль ответ один и тот же
Не раскрываем существует ли пользователь

## 6 Текущий пользователь

GET /api/auth/me

Заголовок Authorization Bearer token

Ответ 200

```json
{ "user": { "id": "uuid", "email": "user@example.com", "name": "Иван", "createdAt": "..." } }
```

Ошибки 401

## 7 Токен

JWT в заголовке Authorization Bearer token
Payload содержит sub id пользователя и exp
Срок жизни 24 часа
Алгоритм HS256
Секрет только в переменной JWT_SECRET
Без токена защищенные маршруты возвращают 401

## 8 Доски

Поля доски
id uuid
title строка от 1 до 200 символов
ownerId uuid
createdAt updatedAt ISO 8601

### GET /api/boards

Список досок текущего пользователя

Ответ 200

```json
{
  "boards": [
    { "id": "uuid", "title": "Моя доска", "ownerId": "uuid", "createdAt": "...", "updatedAt": "..." }
  ]
}
```

Пустой список это 200 и пустой массив

### POST /api/boards

```json
{ "title": "Моя доска" }
```

Ответ 201

```json
{ "board": { "id": "uuid", "title": "Моя доска", "ownerId": "uuid", "createdAt": "...", "updatedAt": "..." } }
```

Ошибки 400 401

### GET /api/boards/:id

Ответ 200

```json
{
  "board": { "id": "uuid", "title": "Моя доска", "ownerId": "uuid" },
  "objects": []
}
```

Правила
невалидный id это 400
несуществующая доска это 404
чужая доска это 404 без раскрытия данных
объекты возвращаем массивом даже если пусто

## 9 CORS

Разрешенный источник берем из FRONTEND_ORIGIN
По умолчанию http://localhost:5173
Разрешаем методы GET POST PATCH DELETE OPTIONS
Разрешаем заголовки Authorization и Content-Type
Preflight OPTIONS отвечает 204

## 10 Переменные окружения

```env
PORT=3000
DATABASE_URL=postgresql://user:password@localhost:5432/bitrix24_mvp
JWT_SECRET=длинная случайная строка
JWT_EXPIRES_IN=24h
FRONTEND_ORIGIN=http://localhost:5173
```

Файл env в репозиторий не попадает
В репозитории только env example

## 11 Чек лист согласования

- [ ] один backend и одна база
- [ ] поля name и title
- [ ] поле token в ответе логина
- [ ] единый формат ошибок
- [ ] health отвечает 200
- [ ] CORS настроен на 5173
- [ ] миграции применяются на пустой базе
- [ ] frontend и backend согласовали статусы
