import { useEffect, useMemo, useRef, useState } from "react";

/* ─────────────────────────────────────────────────────────── */
/*                          TYPES                              */
/* ─────────────────────────────────────────────────────────── */

type WorkEntry = {
  date: string; // YYYY-MM-DD
  hours: number;
  note?: string;
  paid: boolean;
  updatedAt: number;
};

type StoredDataV2 = {
  version: 2;
  entries: Record<string, WorkEntry>;
};

type Theme = "light" | "dark";

type Toast = {
  kind: "success" | "error" | "info";
  message: string;
};

/* ─────────────────────────────────────────────────────────── */
/*                        CONSTANTS                            */
/* ─────────────────────────────────────────────────────────── */

const STORAGE_KEY = "workometer:data";
const THEME_KEY = "workometer:theme";

/* ─────────────────────────────────────────────────────────── */
/*                         HELPERS                             */
/* ─────────────────────────────────────────────────────────── */

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseIsoDate(iso: string) {
  const [y, m, d] = iso.split("-").map((v) => Number(v));
  return new Date(y, m - 1, d);
}

function clampHours(hours: number) {
  if (Number.isNaN(hours)) return 0;
  return Math.min(24, Math.max(0, Math.round(hours * 4) / 4));
}

function startOfWeekMonday(date: Date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function formatWeekRange(weekStart: Date) {
  const end = addDays(weekStart, 6);
  const opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" };
  return `${weekStart.toLocaleDateString(
    undefined,
    opts
  )} — ${end.toLocaleDateString(undefined, opts)}`;
}

function safeParseStoredData(raw: string | null): StoredDataV2 {
  if (!raw) return { version: 2, entries: {} };
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed?.version === 2 &&
      parsed.entries &&
      typeof parsed.entries === "object"
    ) {
      return {
        version: 2,
        entries: parsed.entries as Record<string, WorkEntry>,
      };
    }
    // Migrate v1 → v2
    if (parsed?.version === 1 && parsed.entries) {
      const migrated: Record<string, WorkEntry> = {};
      for (const [k, v] of Object.entries(parsed.entries)) {
        const e = v as Partial<WorkEntry>;
        migrated[k] = {
          date: k,
          hours: clampHours(Number(e.hours)),
          note: e.note?.trim() || undefined,
          paid: false,
          updatedAt: Number(e.updatedAt) || Date.now(),
        };
      }
      return { version: 2, entries: migrated };
    }
    return { version: 2, entries: {} };
  } catch {
    return { version: 2, entries: {} };
  }
}

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function prettyDayLabel(iso: string) {
  const d = parseIsoDate(iso);
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

/* ─────────────────────────────────────────────────────────── */
/*                       COMPONENTS                            */
/* ─────────────────────────────────────────────────────────── */

function StatCard({
  label,
  value,
  accent,
  icon,
}: {
  label: string;
  value: string;
  accent?: "emerald" | "amber" | "rose" | "sky";
  icon?: string;
}) {
  const bg =
    accent === "emerald"
      ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-800"
      : accent === "amber"
      ? "bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:border-amber-800"
      : accent === "rose"
      ? "bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:border-rose-800"
      : accent === "sky"
      ? "bg-sky-50 border-sky-200 dark:bg-sky-950/50 dark:border-sky-800"
      : "bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-700";

  const text =
    accent === "emerald"
      ? "text-emerald-700 dark:text-emerald-300"
      : accent === "amber"
      ? "text-amber-700 dark:text-amber-300"
      : accent === "rose"
      ? "text-rose-700 dark:text-rose-300"
      : accent === "sky"
      ? "text-sky-700 dark:text-sky-300"
      : "text-slate-900 dark:text-slate-50";

  const labelColor =
    accent === "emerald"
      ? "text-emerald-600 dark:text-emerald-400"
      : accent === "amber"
      ? "text-amber-600 dark:text-amber-400"
      : accent === "rose"
      ? "text-rose-600 dark:text-rose-400"
      : accent === "sky"
      ? "text-sky-600 dark:text-sky-400"
      : "text-slate-600 dark:text-slate-400";

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-3xl border-2 px-4 py-6 shadow-sm ${bg}`}
    >
      {icon && <span className="mb-1 text-2xl">{icon}</span>}
      <span className={`text-4xl font-black tracking-tight ${text}`}>
        {value}
      </span>
      <span
        className={`mt-2 text-sm font-semibold uppercase tracking-wide ${labelColor}`}
      >
        {label}
      </span>
    </div>
  );
}

function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <label className="group flex cursor-pointer items-center gap-2 select-none">
      <span
        role="checkbox"
        aria-checked={checked}
        tabIndex={0}
        onKeyDown={(e) => e.key === " " && onChange(!checked)}
        onClick={() => onChange(!checked)}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-all ${
          checked
            ? "border-emerald-500 bg-emerald-500 text-white dark:border-emerald-400 dark:bg-emerald-500"
            : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800"
        }`}
      >
        {checked && (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={3}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 13l4 4L19 7"
            />
          </svg>
        )}
      </span>
      {label && (
        <span className="text-sm text-slate-700 dark:text-slate-200">
          {label}
        </span>
      )}
    </label>
  );
}

function HourStepper({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  function bump(delta: number) {
    onChange(String(clampHours(Number(value) + delta)));
  }
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => bump(-0.25)}
        className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-lg font-bold text-slate-600 transition hover:bg-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
        aria-label="Restar 15 min"
      >
        −
      </button>
      <input
        inputMode="decimal"
        type="number"
        min={0}
        max={24}
        step={0.25}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        className="h-12 w-20 rounded-xl border-0 bg-slate-100 text-center text-lg font-semibold text-slate-900 outline-none ring-2 ring-transparent transition focus:ring-sky-400 dark:bg-slate-800 dark:text-slate-100"
      />
      <button
        type="button"
        onClick={() => bump(0.25)}
        className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-lg font-bold text-slate-600 transition hover:bg-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
        aria-label="Sumar 15 min"
      >
        +
      </button>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */
/*                           APP                               */
/* ─────────────────────────────────────────────────────────── */

function App() {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [data, setData] = useState<StoredDataV2>(() =>
    safeParseStoredData(localStorage.getItem(STORAGE_KEY))
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [hoursInput, setHoursInput] = useState<string>(() => {
    const e = data.entries[todayIso];
    return e ? String(e.hours) : "0";
  });
  const [note, setNote] = useState<string>(
    () => data.entries[todayIso]?.note ?? ""
  );
  const [paidInput, setPaidInput] = useState<boolean>(
    () => data.entries[todayIso]?.paid ?? false
  );

  const [weekAnchorIso, setWeekAnchorIso] = useState<string>(todayIso);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
    return "light"; // Default to light mode
  });

  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  function showToast(next: Toast) {
    setToast(next);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }

  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  useEffect(() => {
    const e = data.entries[selectedDate];
    setHoursInput(e ? String(e.hours) : "0");
    setNote(e?.note ?? "");
    setPaidInput(e?.paid ?? false);
  }, [data.entries, selectedDate]);

  /* ── Derived ─────────────────────────────────────────────── */

  const weekStart = useMemo(
    () => startOfWeekMonday(parseIsoDate(weekAnchorIso)),
    [weekAnchorIso]
  );
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => toIsoDate(addDays(weekStart, i))),
    [weekStart]
  );

  const weekStats = useMemo(() => {
    let total = 0;
    let paid = 0;
    for (const iso of weekDays) {
      const e = data.entries[iso];
      if (e) {
        total += e.hours;
        if (e.paid) paid += e.hours;
      }
    }
    return { total, paid, unpaid: total - paid };
  }, [data.entries, weekDays]);

  const globalStats = useMemo(() => {
    let total = 0;
    let paid = 0;
    for (const e of Object.values(data.entries)) {
      total += e.hours;
      if (e.paid) paid += e.hours;
    }
    return { total, paid, unpaid: total - paid };
  }, [data.entries]);

  const selectedEntry = data.entries[selectedDate];
  const hasSavedEntry = Boolean(selectedEntry);

  /* ── Actions ─────────────────────────────────────────────── */

  function upsertSelected() {
    const hours = clampHours(Number(hoursInput));
    setData((prev) => ({
      version: 2,
      entries: {
        ...prev.entries,
        [selectedDate]: {
          date: selectedDate,
          hours,
          note: note.trim() || undefined,
          paid: paidInput,
          updatedAt: Date.now(),
        },
      },
    }));
    showToast({
      kind: "success",
      message: hasSavedEntry ? "Actualizado" : "Guardado",
    });
  }

  function deleteSelected() {
    setData((prev) => {
      const { [selectedDate]: _, ...rest } = prev.entries;
      return { version: 2, entries: rest };
    });
    showToast({ kind: "info", message: "Registro eliminado" });
  }

  function togglePaid(iso: string) {
    setData((prev) => {
      const e = prev.entries[iso];
      if (!e) return prev;
      return {
        version: 2,
        entries: {
          ...prev.entries,
          [iso]: { ...e, paid: !e.paid, updatedAt: Date.now() },
        },
      };
    });
  }

  function markWeekPaid(paid: boolean) {
    setData((prev) => {
      const copy = { ...prev.entries };
      for (const iso of weekDays) {
        if (copy[iso])
          copy[iso] = { ...copy[iso], paid, updatedAt: Date.now() };
      }
      return { version: 2, entries: copy };
    });
    showToast({
      kind: "success",
      message: paid ? "Semana marcada como pagada" : "Semana desmarcada",
    });
  }

  function exportJson() {
    downloadText(
      `workometer-backup-${toIsoDate(new Date())}.json`,
      JSON.stringify(data, null, 2)
    );
    showToast({ kind: "success", message: "Backup exportado" });
  }

  async function onImportFile(file: File) {
    const text = await file.text();
    let parsed: StoredDataV2;
    try {
      parsed = JSON.parse(text);
    } catch {
      showToast({ kind: "error", message: "JSON inválido" });
      return;
    }

    if (
      !parsed ||
      (parsed.version !== 2 && (parsed as { version: number }).version !== 1)
    ) {
      showToast({ kind: "error", message: "Formato no reconocido" });
      return;
    }

    const base = safeParseStoredData(JSON.stringify(parsed));
    const merged = { ...data.entries, ...base.entries };
    setData({ version: 2, entries: merged });
    showToast({ kind: "success", message: "Importación completada" });
  }

  /* ── Render ──────────────────────────────────────────────── */

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-white to-slate-50 text-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 dark:text-slate-50">
      {/* ─── HEADER ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-slate-200/60 bg-white/70 backdrop-blur-lg dark:border-slate-800/60 dark:bg-slate-950/70">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-lg font-black text-white shadow-lg shadow-sky-500/30">
              W
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Workometer</h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Time Tracker
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              aria-label="Cambiar tema"
            >
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
            <button
              type="button"
              onClick={exportJson}
              className="hidden h-9 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 sm:flex dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Exportar
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) void onImportFile(f);
                e.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="hidden h-9 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 sm:flex dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Importar
            </button>
          </div>
        </div>

        {/* toast */}
        {toast && (
          <div className="mx-auto max-w-4xl px-4 pb-3">
            <div
              className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium shadow ${
                toast.kind === "success"
                  ? "bg-emerald-500 text-white"
                  : toast.kind === "error"
                  ? "bg-rose-500 text-white"
                  : "bg-sky-500 text-white"
              }`}
            >
              {toast.message}
              <button
                type="button"
                onClick={() => setToast(null)}
                className="rounded-lg bg-white/20 px-2 py-0.5 text-xs hover:bg-white/30"
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ─── MAIN ───────────────────────────────────────────── */}
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        {/* ── STAT CARDS ───────────────────────────────────── */}
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard
            label="Total"
            value={`${globalStats.total}h`}
            accent="sky"
            icon="⏱️"
          />
          <StatCard
            label="Pagadas"
            value={`${globalStats.paid}h`}
            accent="emerald"
            icon="✅"
          />
          <StatCard
            label="Pendientes"
            value={`${globalStats.unpaid}h`}
            accent="amber"
            icon="💰"
          />
          <StatCard
            label="Esta semana"
            value={`${weekStats.total}h`}
            icon="📅"
          />
        </section>

        {/* ── INPUT CARD ───────────────────────────────────── */}
        <section className="rounded-3xl border border-slate-200/80 bg-white/80 p-5 shadow-xl shadow-slate-200/40 backdrop-blur dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-slate-900/30">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Fecha
              </label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.currentTarget.value)}
                  className="h-12 rounded-xl border-0 bg-slate-100 px-3 text-sm font-medium text-slate-900 outline-none ring-2 ring-transparent transition focus:ring-sky-400 dark:bg-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(todayIso);
                    setWeekAnchorIso(todayIso);
                  }}
                  className="h-12 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Hoy
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Horas
              </label>
              <HourStepper value={hoursInput} onChange={setHoursInput} />
            </div>
          </div>

          <div className="mb-4">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Nota (opcional)
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.currentTarget.value)}
              placeholder="Ej: soporte, reuniones…"
              rows={2}
              className="mt-1 w-full resize-none rounded-xl border-0 bg-slate-100 px-3 py-2 text-sm text-slate-900 outline-none ring-2 ring-transparent transition placeholder:text-slate-400 focus:ring-sky-400 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="mb-5">
            <Checkbox
              checked={paidInput}
              onChange={setPaidInput}
              label="Marcar como pagado"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-slate-500 dark:text-slate-400">
              {hasSavedEntry ? (
                <>
                  Guardado:{" "}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {selectedEntry.hours}h
                  </span>
                  {selectedEntry.paid && (
                    <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      Pagado
                    </span>
                  )}
                </>
              ) : (
                "Sin registro"
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={upsertSelected}
                className="h-11 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 px-5 text-sm font-bold text-white shadow-lg shadow-sky-500/30 transition hover:shadow-xl hover:shadow-sky-500/40 active:scale-95"
              >
                {hasSavedEntry ? "Actualizar" : "Guardar"}
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                disabled={!hasSavedEntry}
                className="h-11 rounded-2xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Borrar
              </button>
            </div>
          </div>
        </section>

        {/* ── WEEK LIST ────────────────────────────────────── */}
        <section className="rounded-3xl border border-slate-200/80 bg-white/80 p-5 shadow-xl shadow-slate-200/40 backdrop-blur dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-slate-900/30">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Semana
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {formatWeekRange(weekStart)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setWeekAnchorIso(
                    toIsoDate(addDays(parseIsoDate(weekAnchorIso), -7))
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => setWeekAnchorIso(todayIso)}
                className="h-9 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Esta
              </button>
              <button
                type="button"
                onClick={() =>
                  setWeekAnchorIso(
                    toIsoDate(addDays(parseIsoDate(weekAnchorIso), 7))
                  )
                }
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                ›
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
            {weekDays.map((iso) => {
              const e = data.entries[iso];
              const isSelected = iso === selectedDate;
              const isToday = iso === todayIso;
              return (
                <div
                  key={iso}
                  className={`flex items-center gap-3 border-b border-slate-100 px-4 py-3 transition last:border-b-0 dark:border-slate-800 ${
                    isSelected
                      ? "bg-sky-50 dark:bg-sky-950/30"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  {/* checkbox */}
                  <button
                    type="button"
                    disabled={!e}
                    onClick={() => togglePaid(iso)}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                      e?.paid
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : e
                        ? "border-slate-300 bg-white hover:border-emerald-400 dark:border-slate-600 dark:bg-slate-800"
                        : "border-slate-200 bg-slate-100 opacity-40 dark:border-slate-700 dark:bg-slate-800"
                    }`}
                    aria-label={e?.paid ? "Desmarcar pagado" : "Marcar pagado"}
                  >
                    {e?.paid && (
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={3}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    )}
                  </button>

                  {/* day info */}
                  <button
                    type="button"
                    onClick={() => setSelectedDate(iso)}
                    className="flex flex-1 items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {prettyDayLabel(iso)}
                        </span>
                        {isToday && (
                          <span className="rounded-full bg-sky-500 px-2 py-0.5 text-[10px] font-bold text-white">
                            HOY
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {e?.note ?? "—"}
                      </div>
                    </div>
                    <span
                      className={`text-sm font-bold ${
                        e
                          ? "text-slate-900 dark:text-slate-100"
                          : "text-slate-300 dark:text-slate-600"
                      }`}
                    >
                      {e ? `${e.hours}h` : "0h"}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* week summary */}
          <div className="mt-5 rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
            <div className="mb-3 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-white p-3 shadow-sm dark:bg-slate-900">
                <div className="text-2xl font-black text-slate-900 dark:text-slate-50">
                  {weekStats.total}h
                </div>
                <div className="text-xs font-semibold uppercase text-slate-500">
                  Total
                </div>
              </div>
              <div className="rounded-xl bg-emerald-100 p-3 shadow-sm dark:bg-emerald-900/40">
                <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                  {weekStats.paid}h
                </div>
                <div className="text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                  Pagadas
                </div>
              </div>
              <div className="rounded-xl bg-amber-100 p-3 shadow-sm dark:bg-amber-900/40">
                <div className="text-2xl font-black text-amber-700 dark:text-amber-300">
                  {weekStats.unpaid}h
                </div>
                <div className="text-xs font-semibold uppercase text-amber-600 dark:text-amber-400">
                  Pendientes
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => markWeekPaid(true)}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                ✅ Pagar semana
              </button>
              <button
                type="button"
                onClick={() => markWeekPaid(false)}
                className="rounded-xl bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
              >
                Desmarcar
              </button>
            </div>
          </div>
        </section>

        {/* mobile export/import */}
        <div className="flex justify-center gap-3 sm:hidden">
          <button
            type="button"
            onClick={exportJson}
            className="h-10 rounded-2xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Exportar
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="h-10 rounded-2xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Importar
          </button>
        </div>
      </main>

      {/* ─── FOOTER ─────────────────────────────────────────── */}
      <footer className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
        Sin cuenta · Sin servidor · Sin DB · 100% local
      </footer>
    </div>
  );
}

export default App;
