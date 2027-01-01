# Новогодний угар — AI Show 2027

Телевикторина: один экран на телевизоре, ответы с телефонов.

| Где | Что |
|---|---|
| `src/lib/questions.ts` | Вопросы, ответы, шутки раундов. Первый вариант — верный, сервер перемешивает сам |
| `src/lib/engine.ts` | Правила, таймеры, баллы, реплики ведущего (только сервер) |
| `src/lib/store.ts` | Хранение комнат. Сейчас память сервера и файл, место для Supabase |
| `src/components/Tv.tsx` | Экран телевизора |
| `src/components/HostPanel.tsx` | Пульт хозяина |
| `src/components/Play.tsx` | Экран игрока |
| `src/app/globals.css` | Оформление |

## Запуск на компьютере
Нужен Node.js 20.9+. `npm install`, `npm run build`, `npm start`, затем http://localhost:3000

## Render
Build: `npm ci --include=dev && npm run build`. Start: `npm start`. План Free, один экземпляр. Секретные ключи не нужны.
Комнаты хранятся в памяти: перезапуск или новая публикация их стирает, не публикуйте во время игры.

## Игры на сайте
Викторина, «Блеф» (`src/lib/bluff.ts`, `facts.ts`), «Шпион» (`spy.ts`, `places.ts`), «Последний за столом» (`table.ts`, `tabletext.ts`).
Комнаты, вход, таймер и голос общие: `engine.ts`, `store.ts`, `client.ts`. После правки реплик запустите `scripts/voice.sh`.
