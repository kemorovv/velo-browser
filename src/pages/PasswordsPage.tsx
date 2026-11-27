import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  KeyRound,
  Lock,
  Unlock,
  Plus,
  Copy,
  Eye,
  EyeOff,
  Trash2,
  ShieldCheck,
  Search,
  AlertTriangle,
} from "lucide-react";
import type { CredentialSummary, VaultStatus } from "../types/browser";
import { api } from "../services/tauriApi";
import { useToast } from "../components/ui/Toast";

/** Local-only password strength heuristic: length plus character-class variety. */
function scorePassword(pw: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (!pw) return { score: 0, label: "Введите пароль" };
  let variety = 0;
  if (/[a-z]/.test(pw)) variety++;
  if (/[A-Z]/.test(pw)) variety++;
  if (/[0-9]/.test(pw)) variety++;
  if (/[^A-Za-z0-9]/.test(pw)) variety++;

  // 3 is the 0-based index of the "good" band, matching the three CSS segments.
  const byLength = pw.length < 8 ? 0 : pw.length < 12 ? 1 : pw.length < 16 ? 2 : 3;
  const raw = pw.length < 8 ? 0 : Math.min(3, Math.floor((variety + byLength) / 2));

  const score = raw as 0 | 1 | 2 | 3;
  const label = score <= 1 ? "Слабый" : score === 2 ? "Средний" : "Надёжный";
  return { score, label };
}

function StrengthMeter({ password }: { password: string }) {
  const { score, label } = scorePassword(password);
  const bandClass = score <= 1 ? "is-on-weak" : score === 2 ? "is-on-fair" : "is-on-good";
  return (
    <div>
      <div className="velo-strength" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`velo-strength-seg ${i < Math.max(score, 1) ? bandClass : ""}`}
          />
        ))}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--velo-text-secondary)", marginTop: 4 }}>
        Надёжность: {label}
      </div>
    </div>
  );
}

function hostOf(origin: string): string {
  try {
    return new URL(origin).hostname;
  } catch {
    return origin;
  }
}

export const PasswordsPage: React.FC = () => {
  const toast = useToast();
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [credentials, setCredentials] = useState<CredentialSummary[]>([]);
  const [master, setMaster] = useState("");
  const [confirmMaster, setConfirmMaster] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [newOrigin, setNewOrigin] = useState("");
  const [newUser, setNewUser] = useState("");
  const [newPass, setNewPass] = useState("");

  const loadStatus = useCallback(async () => {
    try {
      const s = await api.vaultStatus();
      setStatus(s);
      if (s.unlocked) {
        setCredentials(await api.listCredentials());
      } else {
        setCredentials([]);
        setRevealed({});
      }
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = () =>
    run(async () => {
      if (master !== confirmMaster) {
        setError("Пароли не совпадают. Проверьте ввод.");
        return;
      }
      await api.vaultCreate(master);
      setMaster("");
      setConfirmMaster("");
      toast.success("Хранилище паролей создано.");
      await loadStatus();
    });

  const handleUnlock = () =>
    run(async () => {
      await api.vaultUnlock(master);
      setMaster("");
      toast.success("Хранилище разблокировано.");
      await loadStatus();
    });

  const handleLock = () =>
    run(async () => {
      await api.vaultLock();
      toast.show("Хранилище заблокировано.");
      await loadStatus();
    });

  const handleReveal = async (id: string) => {
    if (revealed[id]) {
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    try {
      const pw = await api.revealCredential(id);
      setRevealed((prev) => ({ ...prev, [id]: pw }));
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleCopy = async (id: string) => {
    try {
      const pw = revealed[id] ?? (await api.revealCredential(id));
      await navigator.clipboard.writeText(pw);
      toast.success("Пароль скопирован в буфер обмена.");
      // Clear the clipboard shortly after, but only if the user has not already
      // replaced its contents with something else.
      window.setTimeout(async () => {
        try {
          const current = await navigator.clipboard.readText();
          if (current === pw) await navigator.clipboard.writeText("");
        } catch {
          /* clipboard read may be denied; nothing to do */
        }
      }, 30000);
    } catch (e) {
      toast.error(`Не удалось скопировать: ${e}`);
    }
  };

  const handleSave = () =>
    run(async () => {
      if (!newOrigin.trim() || !newPass) {
        setError("Заполните адрес сайта и пароль.");
        return;
      }
      await api.saveCredential(newOrigin.trim(), newUser.trim(), newPass);
      setNewOrigin("");
      setNewUser("");
      setNewPass("");
      setAdding(false);
      toast.success("Запись сохранена.");
      await loadStatus();
    });

  const handleDelete = async (id: string) => {
    try {
      await api.deleteCredential(id);
      toast.show("Запись удалена.");
      await loadStatus();
    } catch (e) {
      toast.error(String(e));
    }
  };

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return credentials;
    return credentials.filter(
      (c) =>
        c.origin.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        hostOf(c.origin).toLowerCase().includes(q)
    );
  }, [credentials, filter]);

  const viewport = (children: React.ReactNode) => (
    <div className="velo-page-viewport velo-page-enter">
      <div className="velo-container" style={{ maxWidth: 780 }}>
        {children}
      </div>
    </div>
  );

  if (!status) {
    return viewport(<div className="velo-card">Загрузка хранилища…</div>);
  }

  // --- Not created yet ---
  if (!status.initialized) {
    return viewport(
      <div className="velo-card velo-vault-hero">
        <span className="velo-vault-avatar">
          <ShieldCheck size={26} />
        </span>
        <h1 style={{ margin: 0, fontSize: 21 }}>Создайте мастер-пароль</h1>
        <p style={{ margin: 0, fontSize: 13, color: "var(--velo-text-secondary)", maxWidth: 460 }}>
          Пароли сохраняются только на этом компьютере и шифруются алгоритмом AES-256-GCM.
          Ключ выводится из мастер-пароля через Argon2id и никогда не записывается на диск.
          Восстановить забытый мастер-пароль невозможно.
        </p>

        <div style={{ width: "100%", maxWidth: 360, display: "grid", gap: 10, marginTop: 8 }}>
          <input
            className="velo-input"
            type="password"
            placeholder="Мастер-пароль (не менее 8 символов)"
            value={master}
            onChange={(e) => setMaster(e.target.value)}
            autoComplete="new-password"
          />
          <StrengthMeter password={master} />
          <input
            className="velo-input"
            type="password"
            placeholder="Повторите мастер-пароль"
            value={confirmMaster}
            onChange={(e) => setConfirmMaster(e.target.value)}
            autoComplete="new-password"
          />
          {error && (
            <div style={{ color: "var(--velo-danger)", fontSize: 12.5, display: "flex", gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}
          <button className="velo-btn-primary" disabled={busy} onClick={handleCreate}>
            {busy ? "Создаём…" : "Создать хранилище"}
          </button>
        </div>
      </div>
    );
  }

  // --- Locked ---
  if (!status.unlocked) {
    return viewport(
      <div className="velo-card velo-vault-hero">
        <span className="velo-vault-avatar">
          <Lock size={26} />
        </span>
        <h1 style={{ margin: 0, fontSize: 21 }}>Хранилище заблокировано</h1>
        <p style={{ margin: 0, fontSize: 13, color: "var(--velo-text-secondary)" }}>
          Сохранено записей: {status.credentialCount}. Введите мастер-пароль, чтобы получить доступ.
        </p>

        <div style={{ width: "100%", maxWidth: 340, display: "grid", gap: 10, marginTop: 8 }}>
          <input
            className="velo-input"
            type="password"
            placeholder="Мастер-пароль"
            value={master}
            onChange={(e) => setMaster(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleUnlock();
            }}
            autoComplete="current-password"
            autoFocus
          />
          {error && (
            <div style={{ color: "var(--velo-danger)", fontSize: 12.5, display: "flex", gap: 6 }}>
              <AlertTriangle size={14} /> {error}
            </div>
          )}
          <button className="velo-btn-primary" disabled={busy} onClick={handleUnlock}>
            {busy ? "Проверяем…" : "Разблокировать"}
          </button>
        </div>
      </div>
    );
  }

  // --- Unlocked ---
  return viewport(
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 18,
          gap: 12,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Пароли</h1>
          <div style={{ fontSize: 12.5, color: "var(--velo-text-secondary)" }}>
            Записей: {credentials.length} · хранилище расшифровано в памяти
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="velo-btn-secondary" onClick={() => setAdding((v) => !v)}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Plus size={14} /> Добавить
            </span>
          </button>
          <button className="velo-btn-secondary" onClick={handleLock}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Lock size={14} /> Заблокировать
            </span>
          </button>
        </div>
      </div>

      {adding && (
        <div className="velo-card velo-page-enter" style={{ marginBottom: 16, display: "grid", gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>Новая запись</div>
          <input
            className="velo-input"
            placeholder="Сайт, например https://github.com"
            value={newOrigin}
            onChange={(e) => setNewOrigin(e.target.value)}
          />
          <input
            className="velo-input"
            placeholder="Логин"
            value={newUser}
            onChange={(e) => setNewUser(e.target.value)}
          />
          <input
            className="velo-input"
            type="password"
            placeholder="Пароль"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            autoComplete="new-password"
          />
          <StrengthMeter password={newPass} />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="velo-btn-primary" disabled={busy} onClick={handleSave}>
              Сохранить
            </button>
            <button className="velo-btn-secondary" onClick={() => setAdding(false)}>
              Отмена
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="velo-card" style={{ marginBottom: 14, color: "var(--velo-danger)", fontSize: 13 }}>
          {error}
        </div>
      )}

      <div className="velo-card" style={{ marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
        <Search size={15} color="var(--velo-text-secondary)" />
        <input
          className="velo-address-input"
          placeholder="Поиск по сайту или логину…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="velo-card" style={{ color: "var(--velo-text-secondary)", fontSize: 13 }}>
          {credentials.length === 0
            ? "Хранилище пусто. Нажмите «Добавить», чтобы сохранить первую запись."
            : "Ничего не найдено."}
        </div>
      ) : (
        <div className="velo-stagger" style={{ display: "grid", gap: 8 }}>
          {filtered.map((cred) => (
            <div key={cred.id} className="velo-cred-row">
              <span className="velo-vault-avatar" style={{ width: 34, height: 34, borderRadius: 10 }}>
                <KeyRound size={16} />
              </span>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {hostOf(cred.origin)}
                </div>
                <div style={{ fontSize: 12, color: "var(--velo-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {cred.username || "без логина"}
                  {revealed[cred.id] ? (
                    <>
                      {" · "}
                      <span className="velo-mono">{revealed[cred.id]}</span>
                    </>
                  ) : null}
                </div>
              </div>

              <button
                className="velo-icon-btn"
                title={revealed[cred.id] ? "Скрыть пароль" : "Показать пароль"}
                onClick={() => handleReveal(cred.id)}
              >
                {revealed[cred.id] ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
              <button className="velo-icon-btn" title="Скопировать пароль" onClick={() => handleCopy(cred.id)}>
                <Copy size={15} />
              </button>
              <button
                className="velo-icon-btn"
                title="Удалить запись"
                onClick={() => handleDelete(cred.id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          marginTop: 18,
          fontSize: 12,
          color: "var(--velo-text-secondary)",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <Unlock size={13} />
        Шифрование AES-256-GCM · ключ Argon2id ({(status.kdfMCost / 1024).toFixed(0)} МиБ памяти).
        Данные не покидают этот компьютер.
      </div>
    </>
  );
};
