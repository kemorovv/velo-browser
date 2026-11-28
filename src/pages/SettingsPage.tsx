import React, { useEffect, useState } from "react";
import type { BrowserSettings, RuntimeInfo } from "../types/browser";
import { api } from "../services/tauriApi";
import veloIcon from "../assets/velo-icon.png";

interface SettingsPageProps {
  settings: BrowserSettings;
  onUpdate: (next: BrowserSettings) => Promise<void>;
  onReset: () => Promise<void>;
}

type SectionId = "general" | "appearance" | "privacy" | "downloads" | "advanced" | "about";

const SECTIONS: { id: SectionId; label: string }[] = [
  { id: "general", label: "Общие" },
  { id: "appearance", label: "Внешний вид" },
  { id: "privacy", label: "Приватность" },
  { id: "downloads", label: "Загрузки" },
  { id: "advanced", label: "Дополнительно" },
  { id: "about", label: "О VELO" },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({ settings, onUpdate, onReset }) => {
  const [section, setSection] = useState<SectionId>("general");
  const [runtime, setRuntime] = useState<RuntimeInfo | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [update, setUpdate] = useState<{ currentVersion: string; latestVersion: string; updateAvailable: boolean; releaseUrl: string; installerSize: number; publishedAt: string | null } | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [diagnostics, setDiagnostics] = useState<{ host: string; localFilterBlocked: boolean; webview2Version: string; regularStorage: boolean; recommendation: string } | null>(null);

  useEffect(() => {
    api.getRuntimeInfo().then(setRuntime).catch(() => {});
  }, []);

  const patch = async (partial: Partial<BrowserSettings>) => {
    await onUpdate({ ...settings, ...partial });
    setNotice("Настройки сохранены.");
    setTimeout(() => setNotice(null), 1800);
  };

  return (
    <div className="velo-page-viewport">
      <div className="velo-container">
        <h1 style={{ margin: "0 0 20px", fontSize: 22 }}>Настройки VELO</h1>

        <div style={{ display: "grid", gridTemplateColumns: "210px 1fr", gap: 20 }}>
          <aside className="velo-card" style={{ padding: 10, height: "fit-content" }}>
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "9px 12px",
                  borderRadius: 8,
                  marginBottom: 2,
                  background: section === s.id ? "var(--velo-surface-secondary)" : "transparent",
                  fontWeight: section === s.id ? 600 : 400,
                }}
              >
                {s.label}
              </button>
            ))}
          </aside>

          <main className="velo-card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {notice && (
              <div style={{ fontSize: 12.5, color: "var(--velo-accent)", fontWeight: 600 }}>
                {notice}
              </div>
            )}

            {section === "general" && (
              <>
                <h2 style={{ margin: 0, fontSize: 17 }}>Общие</h2>
                <label>
                  <div style={{ fontWeight: 500, marginBottom: 6 }}>При запуске VELO</div>
                  <select
                    className="velo-input"
                    value={settings.startupBehavior}
                    onChange={(e) => patch({ startupBehavior: e.target.value as "newtab" | "homepage" })}
                  >
                    <option value="newtab">Открывать стартовую страницу VELO</option>
                    <option value="homepage">Открывать домашнюю страницу</option>
                  </select>
                </label>

                <label>
                  <div style={{ fontWeight: 500, marginBottom: 6 }}>Домашняя страница</div>
                  <input
                    className="velo-input"
                    value={settings.homepage}
                    onChange={(e) => patch({ homepage: e.target.value })}
                  />
                </label>

                <label>
                  <div style={{ fontWeight: 500, marginBottom: 6 }}>Поисковая система по умолчанию</div>
                  <select
                    className="velo-input"
                    value={settings.searchEngine}
                    onChange={(e) =>
                      patch({ searchEngine: e.target.value as BrowserSettings["searchEngine"] })
                    }
                  >
                    <option value="google">Google</option>
                    <option value="bing">Bing</option>
                    <option value="duckduckgo">DuckDuckGo</option>
                    <option value="startpage">Startpage</option>
                  </select>
                </label>
              </>
            )}

            {section === "appearance" && (
              <>
                <h2 style={{ margin: 0, fontSize: 17 }}>Внешний вид</h2>
                <label>
                  <div style={{ fontWeight: 500, marginBottom: 6 }}>Тема оформления</div>
                  <select
                    className="velo-input"
                    value={settings.theme}
                    onChange={(e) => patch({ theme: e.target.value as BrowserSettings["theme"] })}
                  >
                    <option value="system">Системная (как в Windows)</option>
                    <option value="light">Светлая</option>
                    <option value="dark">Тёмная</option>
                    <option value="cream">Кремовая</option>
                    <option value="black">Black (OLED)</option>
                  </select>
                </label>

                <label>
                  <div style={{ fontWeight: 500, marginBottom: 6 }}>Плотность интерфейса</div>
                  <select
                    className="velo-input"
                    value={settings.density}
                    onChange={(e) => patch({ density: e.target.value as BrowserSettings["density"] })}
                  >
                    <option value="comfortable">Стандартная</option>
                    <option value="compact">Компактная</option>
                  </select>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={settings.showBookmarkBar}
                    onChange={(e) => patch({ showBookmarkBar: e.target.checked })}
                  />
                  <span>Показывать панель закладок</span>
                </label>
              </>
            )}

            {section === "privacy" && (
              <>
                <h2 style={{ margin: 0, fontSize: 17 }}>Приватность и безопасность</h2>
                <p style={{ margin: 0, fontSize: 13, color: "var(--velo-text-secondary)" }}>
                  VELO не содержит встроенного ИИ, рекламы, аналитики и телеметрии. Все данные
                  хранятся локально в SQLite.
                </p>

                <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={settings.blockPopups}
                    onChange={(e) => patch({ blockPopups: e.target.checked })}
                  />
                  <span>Блокировать всплывающие окна</span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={settings.blockThirdPartyCookies}
                    onChange={(e) => patch({ blockThirdPartyCookies: e.target.checked })}
                  />
                  <span>Ограничивать сторонние файлы cookie</span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={settings.enableLocalFilter}
                    onChange={(e) => patch({ enableLocalFilter: e.target.checked })}
                  />
                  <span>
                    Включить локальный фильтр доменов (правил: {runtime?.filterRulesCount ?? 0},
                    без фоновых сетевых запросов)
                  </span>
                </label>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: "var(--velo-surface-secondary)",
                    fontSize: 12.5,
                    color: "var(--velo-text-secondary)",
                  }}
                >
                  <div style={{ fontWeight: 600, color: "var(--velo-text)", marginBottom: 4 }}>
                    Хранилище паролей
                  </div>
                  Пароли шифруются AES-256-GCM; ключ выводится из мастер-пароля через Argon2id и
                  никогда не записывается на диск. Управление — на странице{" "}
                  <strong>Пароли</strong> (Ctrl+Shift+P).
                </div>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: "var(--velo-surface-secondary)",
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>Офлайн-профиль</div>
                  <div style={{ color: "var(--velo-text-secondary)", marginBottom: 10 }}>
                    Экспорт создаёт зашифрованный файл с настройками, закладками, историей,
                    быстрым доступом и зашифрованными данными vault. Пароль экспорта не сохраняется.
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      className="velo-btn-secondary"
                      onClick={async () => {
                        const password = window.prompt("Пароль для файла экспорта (не менее 8 символов):");
                        if (!password) return;
                        try {
                          const bundle = await api.exportProfileBundle(password);
                          const blob = new Blob([bundle], { type: "application/json" });
                          const url = URL.createObjectURL(blob);
                          const link = document.createElement("a");
                          link.href = url;
                          link.download = "velo-profile.vault.json";
                          link.click();
                          URL.revokeObjectURL(url);
                          setNotice("Зашифрованный профиль экспортирован.");
                        } catch (e) {
                          setNotice(`Ошибка экспорта: ${String(e)}`);
                        }
                      }}
                    >
                      Экспортировать профиль
                    </button>
                    <label className="velo-btn-secondary" style={{ cursor: "pointer" }}>
                      Импортировать профиль
                      <input
                        type="file"
                        accept=".json,.vault.json,application/json"
                        style={{ display: "none" }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const password = window.prompt("Пароль файла экспорта:");
                          if (!password) return;
                          try {
                            const bundle = await file.text();
                            const result = await api.importProfileBundle(password, bundle, false);
                            setNotice(`Импортировано: закладок ${result.importedBookmarks}, паролей ${result.importedCredentials}.`);
                          } catch (err) {
                            setNotice(`Ошибка импорта: ${String(err)}`);
                          }
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: "var(--velo-surface-secondary)",
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>Проверка Pinterest</div>
                  <div style={{ color: "var(--velo-text-secondary)", marginBottom: 8 }}>
                    Показывает профиль WebView2, локальный фильтр и версию движка. Сетевые ограничения
                    проверяются только текущей сетью и не обходятся автоматически.
                  </div>
                  <button
                    className="velo-btn-secondary"
                    onClick={async () => {
                      try {
                        setDiagnostics(await api.getSiteDiagnostics("www.pinterest.com"));
                        setNotice("Диагностика Pinterest готова.");
                      } catch (e) {
                        setNotice(`Ошибка диагностики: ${String(e)}`);
                      }
                    }}
                  >
                    Проверить Pinterest
                  </button>
                  {diagnostics && (
                    <div style={{ marginTop: 10, color: "var(--velo-text-secondary)" }}>
                      <div>WebView2: <strong>{diagnostics.webview2Version}</strong></div>
                      <div>Постоянное хранилище: <strong>{diagnostics.regularStorage ? "включено" : "выключено"}</strong></div>
                      <div>Локальный фильтр: <strong>{diagnostics.localFilterBlocked ? "блокирует" : "не блокирует"}</strong></div>
                      <div style={{ marginTop: 5 }}>{diagnostics.recommendation}</div>
                    </div>
                  )}
                </div>

                <div>
                  <button
                    className="velo-btn-secondary"
                    onClick={async () => {
                      await api.clearHistory("all");
                      setNotice("История посещений полностью очищена.");
                    }}
                  >
                    Очистить историю посещений
                  </button>
                </div>
              </>
            )}

            {section === "downloads" && (
              <>
                <h2 style={{ margin: 0, fontSize: 17 }}>Загрузки</h2>
                <label>
                  <div style={{ fontWeight: 500, marginBottom: 6 }}>Папка для сохранения файлов</div>
                  <input
                    className="velo-input"
                    value={settings.downloadDir}
                    onChange={(e) => patch({ downloadDir: e.target.value })}
                  />
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={settings.askWhereToSave}
                    onChange={(e) => patch({ askWhereToSave: e.target.checked })}
                  />
                  <span>Запрашивать место сохранения перед загрузкой</span>
                </label>
              </>
            )}

            {section === "advanced" && (
              <>
                <h2 style={{ margin: 0, fontSize: 17 }}>Дополнительно</h2>
                <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={settings.hardwareAcceleration}
                    onChange={(e) => patch({ hardwareAcceleration: e.target.checked })}
                  />
                  <span>Использовать аппаратное ускорение WebView2 (требуется перезапуск)</span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={settings.suspendInactiveTabs}
                    onChange={(e) => patch({ suspendInactiveTabs: e.target.checked })}
                  />
                  <span>Приостанавливать неактивные фоновые вкладки для экономии ОЗУ</span>
                </label>

                <div style={{ fontSize: 13, color: "var(--velo-text-secondary)" }}>
                  Среда WebView2: <strong>{runtime?.webview2Version ?? "Определяется..."}</strong>
                </div>

                <div>
                  <button
                    className="velo-btn-secondary"
                    onClick={async () => {
                      await onReset();
                      setNotice("Настройки сброшены к значениям по умолчанию.");
                    }}
                  >
                    Сбросить настройки по умолчанию
                  </button>
                </div>
              </>
            )}

            {section === "about" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <img src={veloIcon} alt="VELO" style={{ width: 56, height: 56, borderRadius: 14 }} />
                  <div>
                    <h2 style={{ margin: 0, fontSize: 20 }}>VELO Browser</h2>
                    <div style={{ fontSize: 13, color: "var(--velo-text-secondary)" }}>
                      Browse at your own pace. · Fast. Fluid. Focused.
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: "var(--velo-surface-secondary)",
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>Обновления</div>
                  <div style={{ color: "var(--velo-text-secondary)", marginBottom: 10 }}>
                    VELO проверяет только официальный стабильный релиз GitHub. Проверка запускается вручную.
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <button
                      className="velo-btn-secondary"
                      disabled={updateBusy}
                      onClick={async () => {
                        setUpdateBusy(true);
                        try {
                          const info = await api.checkForUpdates();
                          setUpdate(info);
                          setNotice(info.updateAvailable ? `Доступна версия ${info.latestVersion}.` : "Установлена последняя версия.");
                        } catch (e) {
                          setNotice(`Ошибка проверки обновлений: ${String(e)}`);
                        } finally {
                          setUpdateBusy(false);
                        }
                      }}
                    >
                      {updateBusy ? "Проверяем…" : "Проверить обновления"}
                    </button>
                    {update?.updateAvailable && (
                      <button
                        className="velo-btn-primary"
                        disabled={updateBusy}
                        onClick={async () => {
                          setUpdateBusy(true);
                          try {
                            await api.installUpdate();
                            setNotice("Установщик скачан и запущен. Следуйте его инструкциям.");
                          } catch (e) {
                            setNotice(`Ошибка установки обновления: ${String(e)}`);
                          } finally {
                            setUpdateBusy(false);
                          }
                        }}
                      >
                        Установить {update.latestVersion}
                      </button>
                    )}
                    {update && (
                      <span style={{ color: "var(--velo-text-secondary)" }}>
                        {update.updateAvailable ? `Новая версия: ${update.latestVersion}` : `Версия ${update.currentVersion} актуальна`}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ fontSize: 13.5 }}>
                  <div>Версия: <strong>{runtime?.appVersion ?? "1.2.0"}</strong></div>
                  <div>Сборка: <strong>{runtime?.buildNumber ?? "2026.11.28"}</strong></div>
                  <div>WebView2 Runtime: <strong>{runtime?.webview2Version ?? "—"}</strong></div>
                  <div>Платформа: <strong>{runtime?.platform ?? "Windows x64"}</strong></div>
                  <div>Лицензия: <strong>MIT</strong></div>
                  <div>
                    Репозиторий:{" "}
                    <strong>https://github.com/kemorovv/velo-browser</strong>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
