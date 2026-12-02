# Отчет smoke проверки

Дата 2026 12 02
Ветка feature backend Maya коммит a701499
Окружение Windows 11 Node 24 PostgreSQL 17 локальный порт 55432
Команда node qa smoke mjs
Адрес http localhost 3000 api

## Итог

7 из 17 проверок прошли

## Прошли

REG нет пароля в ответе
REG дубликат 409
REG неверный email 400
REG короткий пароль 400
AUTH неверный пароль 401
AUTH me без токена 401
BOARD несуществующий 404

## Провалы

| Проверка | Факт | Причина |
|---|---|---|
| ENV health | 404 HTML | маршрута api health нет |
| REG успех | 400 | backend ждет displayName вместо name |
| AUTH вход | 401 | пользователь не создан из за поля name |
| JWT три части | нет токена | следствие провала регистрации |
| AUTH me | 401 | нет токена |
| BOARD создание | 404 | маршрута api boards нет |
| BOARD список | 404 | маршрута api boards нет |
| BOARD по id | 404 | маршрута api boards нет |
| BOARD невалидный id | 404 HTML | нет маршрута и нет JSON 404 |
| BOARD без токена | 404 | нет маршрута |

## Ручная проверка auth

Регистрация с displayName работает
Вход работает
me с токеном работает
Токен 192 символа

## Отдельные расхождения

Формат ошибок message вместо error и message
CORS preflight отвечает 200 без Access-Control-Allow-Origin
404 отдается HTML вместо JSON
Маршрута api health нет
Маршрутов api boards нет

## Вывод

Auth логика в ветке Maya рабочая но контракт полей не совпадает
Boards и health не реализованы
Frontend с 5173 не сможет ходить в api из за CORS
Нужен один backend и один контракт
