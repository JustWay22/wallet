# Кошелёк — Telegram Mini App (Vercel + Supabase)

Структура:
- public/index.html — приложение
- api/*.js — серверные функции Vercel
- lib/common.js — проверка Telegram и работа с Supabase
- schema.sql — таблицы и функции для Supabase

## Шаги
1. Supabase: SQL Editor -> вставьте schema.sql -> Run.
   Project Settings -> API: скопируйте Project URL и service_role key (секретный!).
2. GitHub: создайте репозиторий и загрузите содержимое этой папки (.env не загружайте).
3. Vercel: Add New -> Project -> выберите репозиторий. Framework Preset: Other.
   Settings -> Environment Variables:
     BOT_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_KEY
   Deploy. Получите адрес https://ваш-проект.vercel.app
4. Telegram: @BotFather -> /newapp (или Bot Settings -> Menu Button) -> укажите адрес Vercel.
5. Откройте бота: вход автоматический. Админ — только Telegram ID 8124380580.
