<p align="center">
  <img src="assets/branding/velo-icon.png" alt="Логотип VELO Browser" width="96" height="96" />
</p>

<h1 align="center">VELO Browser</h1>

<p align="center">
  <strong>Browse at your own pace.</strong><br/>
  <em>Быстрый. Плавный. Сфокусированный.</em>
</p>

VELO — лёгкий, минималистичный и приватный браузер для Windows 10 и Windows 11 (x64), созданный на Rust, Tauri 2, React, TypeScript, SQLite и Microsoft Edge WebView2.

> **Текущая версия:** `0.1.0-dev` (подготовленный к сборке исходный код; финальная компиляция, запуск на Windows и замеры производительности выполняются на Windows x64 — см. [TESTING.md](TESTING.md)).

## Принципы VELO
- **Без встроенного ИИ:** никаких ИИ-ассистентов, чат-ботов и фоновых ИИ-запросов.
- **Без рекламы и телеметрии:** нулевая аналитика, локальная база SQLite (`velo.db`).
- **Настоящие вкладки WebView2:** каждая внешняя вкладка — отдельный дочерний WebView2, а не `<iframe>`.
- **Полностью русскоязычный интерфейс** и три темы оформления: Светлая, Тёмная и Системная.

## Быстрый старт (Windows PowerShell)
Подробная пошаговая инструкция для новичков находится в файле **[INSTALLATION_RU.md](INSTALLATION_RU.md)**.

```powershell
.\scripts\check-env.ps1
npm install
npm run tauri:dev
```

Сборка установщика NSIS:
```powershell
.\scripts\build-windows.ps1
```

## Лицензия
MIT ([LICENSE](LICENSE)).
