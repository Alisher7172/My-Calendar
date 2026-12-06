"use client";

import { useEffect, useMemo, useRef, useState } from "react";

// ---------- Types ----------
type Kind = "habit" | "todo";
type Item = {
  id: string;
  kind: Kind;
  name: string;
  notes?: string;
  createdAt: string;
  completions: Record<string, true>;          // YYYY-MM-DD, done
  scheduled?: Record<string, true>;           // YYYY-MM-DD, planned (todos only)
};

// ---------- Date helpers ----------
const pad = (n: number) => n.toString().padStart(2, "0");
const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DOW = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

function daysInMonth(year: number, monthIdx: number) {
  return new Date(year, monthIdx + 1, 0).getDate();
}
function dowMondayIndexed(date: Date) {
  const d = date.getDay();
  return (d + 6) % 7;
}
function currentStreak(completions: Record<string, true>) {
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!completions[toKey(cursor)]) cursor.setDate(cursor.getDate() - 1);
  while (completions[toKey(cursor)]) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// ---------- Storage ----------
const STORAGE_KEY = "grid.v1";
type Store = { items: Item[] };
const emptyStore: Store = { items: [] };

function loadStore(): Store {
  if (typeof window === "undefined") return emptyStore;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return emptyStore;
    return parsed as Store;
  } catch {
    return emptyStore;
  }
}
function saveStore(s: Store) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

const uid = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36));

// ---------- Component ----------
export default function Page() {
  const [items, setItems] = useState<Item[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<Kind>("habit");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [viewDate, setViewDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [yearView, setYearView] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const s = loadStore();
    setItems(s.items);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveStore({ items });
  }, [items, hydrated]);

  const filtered = useMemo(() => items.filter((i) => i.kind === tab), [items, tab]);
  const selected = useMemo(() => items.find((i) => i.id === selectedId) || null, [items, selectedId]);

  useEffect(() => {
    if (selected && selected.kind !== tab) setSelectedId(null);
  }, [tab, selected]);

  useEffect(() => {
    if (!selectedId && filtered.length > 0) setSelectedId(filtered[0].id);
  }, [filtered, selectedId]);

  // ---- Mutations ----
  function addItem() {
    const name = newName.trim();
    if (!name) return;
    const it: Item = {
      id: uid(), kind: tab, name, notes: "",
      createdAt: new Date().toISOString(),
      completions: {},
      ...(tab === "todo" ? { scheduled: {} } : {}),
    };
    setItems((prev) => [it, ...prev]);
    setSelectedId(it.id);
    setNewName("");
    setSidebarOpen(false);
  }

  function updateItem(id: string, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  function deleteItem(id: string) {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    if (!confirm(`Delete "${target.name}"? This cannot be undone.`)) return;
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  // Habit: toggle done. Todo: cycle empty → scheduled → done → empty.
  function cycleDate(id: string, key: string) {
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        if (i.kind === "habit") {
          const next = { ...i.completions };
          if (next[key]) delete next[key]; else next[key] = true;
          return { ...i, completions: next };
        }
        const scheduled = { ...(i.scheduled || {}) };
        const completions = { ...i.completions };
        const isDone = !!completions[key];
        const isPlanned = !!scheduled[key];
        if (!isPlanned && !isDone) {
          scheduled[key] = true;
        } else if (isPlanned && !isDone) {
          completions[key] = true;
        } else {
          delete scheduled[key];
          delete completions[key];
        }
        return { ...i, scheduled, completions };
      })
    );
  }

  // ---- Export / Import ----
  function doExport() {
    const blob = new Blob([JSON.stringify({ items }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `grid-backup-${toKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function doImport(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || !Array.isArray(data.items)) throw new Error("Invalid file");
        const valid: Item[] = data.items
          .filter((x: any) => x && typeof x.name === "string" && (x.kind === "habit" || x.kind === "todo"))
          .map((x: any) => ({
            id: typeof x.id === "string" ? x.id : uid(),
            kind: x.kind,
            name: x.name,
            notes: typeof x.notes === "string" ? x.notes : "",
            createdAt: typeof x.createdAt === "string" ? x.createdAt : new Date().toISOString(),
            completions: x.completions && typeof x.completions === "object" ? x.completions : {},
            scheduled: x.scheduled && typeof x.scheduled === "object" ? x.scheduled : (x.kind === "todo" ? {} : undefined),
          }));
        if (!confirm(`Import ${valid.length} items? This will replace your current data.`)) return;
        setItems(valid);
        setSelectedId(null);
      } catch {
        alert("Could not read file. Make sure it was exported from this app.");
      }
    };
    reader.readAsText(file);
  }

  function clearAll() {
    if (!confirm("Erase all habits and to-dos? This cannot be undone.")) return;
    setItems([]);
    setSelectedId(null);
  }

  return (
    <div className="min-h-screen bg-ink-950 text-ink-100">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-ink-800 bg-ink-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <button
              className="md:hidden rounded border border-ink-700 p-1.5 text-ink-300 hover:text-ink-100"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle list"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div className="flex items-center gap-2">
              <div className="h-5 w-5 rounded-[3px] bg-moss-500" />
              <h1 className="text-[15px] font-semibold tracking-tight">Grid</h1>
              <span className="hidden md:inline text-ink-400 text-[13px]">— habits & tasks, one square at a time</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSettingsOpen(true)}
              className="rounded border border-ink-700 px-2.5 py-1.5 text-[13px] text-ink-200 hover:border-ink-500 hover:bg-ink-800 transition"
            >
              Settings
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1400px] flex-col md:flex-row">
        {/* Sidebar */}
        <aside
          className={[
            "md:sticky md:top-[57px] md:h-[calc(100vh-57px)] md:w-[320px] md:flex-none md:border-r md:border-ink-800",
            "border-b border-ink-800 md:border-b-0",
            sidebarOpen ? "block" : "hidden md:block",
          ].join(" ")}
        >
          <div className="flex h-full flex-col">
            <div className="flex gap-1 p-3">
              {(["habit", "todo"] as const).map((k) => {
                const active = tab === k;
                return (
                  <button
                    key={k}
                    onClick={() => setTab(k)}
                    className={[
                      "flex-1 rounded border px-3 py-1.5 text-[13px] font-medium transition",
                      active
                        ? "border-moss-500/60 bg-moss-900/40 text-moss-400"
                        : "border-ink-700 text-ink-300 hover:bg-ink-800",
                    ].join(" ")}
                  >
                    {k === "habit" ? "Habits" : "To-dos"}
                    <span className="ml-2 font-mono text-[11px] text-ink-400">
                      {items.filter((i) => i.kind === k).length}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="px-3 pb-2">
              <form onSubmit={(e) => { e.preventDefault(); addItem(); }} className="flex gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={tab === "habit" ? "e.g. Run 3 km" : "e.g. Read 20 pages"}
                  className="flex-1 rounded border border-ink-700 bg-ink-900 px-2.5 py-1.5 text-[13px] placeholder:text-ink-400 focus:border-moss-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newName.trim()}
                  className="rounded border border-moss-500/60 bg-moss-900/40 px-3 text-[13px] font-medium text-moss-400 hover:bg-moss-900/70 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  Add
                </button>
              </form>
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-3">
              {filtered.length === 0 ? (
                <p className="px-2 py-6 text-center text-[13px] text-ink-400">
                  No {tab === "habit" ? "habits" : "to-dos"} yet. Add one above.
                </p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {filtered.map((it) => {
                    const active = selectedId === it.id;
                    const done = Object.keys(it.completions).length;
                    const scheduled = Object.keys(it.scheduled || {}).length;
                    const editing = editingId === it.id;
                    return (
                      <li key={it.id}>
                        <div
                          className={[
                            "group flex items-center gap-2 rounded border px-2 py-2 transition",
                            active ? "border-ink-600 bg-ink-800" : "border-transparent hover:bg-ink-850",
                          ].join(" ")}
                        >
                          {editing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const n = editingName.trim();
                                if (n) updateItem(it.id, { name: n });
                                setEditingId(null);
                              }}
                              className="flex-1"
                            >
                              <input
                                autoFocus
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onBlur={() => {
                                  const n = editingName.trim();
                                  if (n) updateItem(it.id, { name: n });
                                  setEditingId(null);
                                }}
                                className="w-full rounded border border-ink-600 bg-ink-900 px-2 py-1 text-[13px] focus:border-moss-500 focus:outline-none"
                              />
                            </form>
                          ) : (
                            <button
                              onClick={() => { setSelectedId(it.id); setSidebarOpen(false); }}
                              className="flex-1 min-w-0 text-left"
                            >
                              <div className="truncate text-[13px] text-ink-100">{it.name}</div>
                              <div className="font-mono text-[11px] text-ink-400">
                                {it.kind === "todo"
                                  ? `${done}/${scheduled || "—"} done`
                                  : `${done} day${done === 1 ? "" : "s"}`}
                              </div>
                            </button>
                          )}
                          <div className="flex items-center opacity-0 group-hover:opacity-100 transition">
                            <button
                              className="rounded p-1 text-ink-400 hover:text-ink-100 hover:bg-ink-700"
                              onClick={() => { setEditingId(it.id); setEditingName(it.name); }}
                              aria-label="Rename" title="Rename"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                              </svg>
                            </button>
                            <button
                              className="rounded p-1 text-ink-400 hover:text-red-400 hover:bg-ink-700"
                              onClick={() => deleteItem(it.id)}
                              aria-label="Delete" title="Delete"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </aside>

        <main className="flex-1 min-w-0">
          {!selected ? (
            <EmptyState tab={tab} />
          ) : (
            <Detail
              item={selected}
              viewDate={viewDate}
              setViewDate={setViewDate}
              yearView={yearView}
              setYearView={setYearView}
              onCycle={cycleDate}
              onUpdate={updateItem}
            />
          )}
        </main>
      </div>

      {settingsOpen && (
        <div
          className="fixed inset-0 z-40 flex items-start justify-center bg-black/60 p-4 pt-20"
          onClick={() => setSettingsOpen(false)}
        >
          <div className="w-full max-w-md rounded-lg border border-ink-700 bg-ink-900 p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Settings</h2>
              <button onClick={() => setSettingsOpen(false)} className="rounded p-1 text-ink-400 hover:text-ink-100 hover:bg-ink-800" aria-label="Close">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="space-y-4">
              <section>
                <h3 className="mb-2 text-[13px] font-medium text-ink-200">Backup</h3>
                <p className="mb-3 text-[12.5px] text-ink-400">
                  Your data lives only in this browser. Export a JSON file to back it up or move it.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button onClick={doExport} className="rounded border border-ink-700 bg-ink-800 px-3 py-1.5 text-[13px] hover:bg-ink-700 transition">
                    Export JSON
                  </button>
                  <button onClick={() => fileRef.current?.click()} className="rounded border border-ink-700 bg-ink-800 px-3 py-1.5 text-[13px] hover:bg-ink-700 transition">
                    Import JSON
                  </button>
                  <input
                    ref={fileRef} type="file" accept="application/json" className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) doImport(f);
                      e.target.value = "";
                    }}
                  />
                </div>
              </section>
              <section className="border-t border-ink-800 pt-4">
                <h3 className="mb-2 text-[13px] font-medium text-ink-200">Danger zone</h3>
                <button onClick={clearAll} className="rounded border border-red-900/60 bg-red-950/40 px-3 py-1.5 text-[13px] text-red-300 hover:bg-red-950/80 transition">
                  Erase all data
                </button>
              </section>
              <p className="pt-2 font-mono text-[11px] text-ink-400">
                {items.length} items · {items.reduce((n, i) => n + Object.keys(i.completions).length, 0)} completions stored locally
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyState({ tab }: { tab: Kind }) {
  return (
    <div className="flex h-[calc(100vh-57px)] items-center justify-center p-8">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-5 grid grid-cols-7 gap-1">
          {Array.from({ length: 28 }).map((_, i) => (
            <div
              key={i}
              className="h-3 w-3 rounded-[2px]"
              style={{ background: [2, 5, 8, 9, 13, 16, 20, 23, 24, 27].includes(i) ? "#2fb344" : "#1d1d20" }}
            />
          ))}
        </div>
        <h2 className="text-[15px] font-semibold text-ink-100">
          Pick {tab === "habit" ? "a habit" : "a to-do"} on the left
        </h2>
        <p className="mt-1 text-[13px] text-ink-400">
          {tab === "habit"
            ? "Or add a new one. Each square is a day you showed up."
            : "Or add a new one. Click days to plan, click again to mark done."}
        </p>
      </div>
    </div>
  );
}

function Detail({
  item, viewDate, setViewDate, yearView, setYearView, onCycle, onUpdate,
}: {
  item: Item;
  viewDate: Date;
  setViewDate: (d: Date) => void;
  yearView: boolean;
  setYearView: (v: boolean) => void;
  onCycle: (id: string, key: string) => void;
  onUpdate: (id: string, patch: Partial<Item>) => void;
}) {
  const year = viewDate.getFullYear();
  const monthIdx = viewDate.getMonth();
  const todayKey = toKey(new Date());
  const isTodo = item.kind === "todo";

  const monthStats = useMemo(() => {
    const total = daysInMonth(year, monthIdx);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let completed = 0, scheduled = 0, elapsed = 0;
    for (let d = 1; d <= total; d++) {
      const date = new Date(year, monthIdx, d);
      const key = toKey(date);
      if (item.completions[key]) completed++;
      if (item.scheduled && item.scheduled[key]) scheduled++;
      if (date <= today) elapsed++;
    }
    const habitDenom = elapsed > 0 ? elapsed : total;
    const habitPct = Math.round((completed / habitDenom) * 100);
    const todoDenom = scheduled || 1;
    const todoPct = scheduled > 0 ? Math.round((completed / todoDenom) * 100) : 0;
    return { total, completed, scheduled, elapsed, habitPct, todoPct };
  }, [item.completions, item.scheduled, year, monthIdx]);

  const streak = useMemo(() => currentStreak(item.completions), [item.completions]);
  const allTime = useMemo(() => Object.keys(item.completions).length, [item.completions]);

  // Local notes buffer with debounced save
  const [notesDraft, setNotesDraft] = useState(item.notes || "");
  useEffect(() => { setNotesDraft(item.notes || ""); }, [item.id, item.notes]);
  useEffect(() => {
    const t = setTimeout(() => {
      if ((item.notes || "") !== notesDraft) onUpdate(item.id, { notes: notesDraft });
    }, 400);
    return () => clearTimeout(t);
  }, [notesDraft, item.id, item.notes, onUpdate]);

  function prevMonth() { setViewDate(new Date(year, monthIdx - 1, 1)); }
  function nextMonth() { setViewDate(new Date(year, monthIdx + 1, 1)); }
  function thisMonth() {
    const d = new Date();
    setViewDate(new Date(d.getFullYear(), d.getMonth(), 1));
  }

  return (
    <div className="px-4 py-5 md:px-8 md:py-6">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium uppercase tracking-wider text-ink-400">
            {isTodo ? "To-do" : "Habit"}
          </div>
          <h2 className="truncate text-[22px] font-semibold tracking-tight text-ink-100">{item.name}</h2>
        </div>
        <div className="inline-flex rounded border border-ink-700 p-0.5">
          <button
            onClick={() => setYearView(false)}
            className={["rounded px-2.5 py-1 text-[12.5px] font-medium transition", !yearView ? "bg-ink-800 text-ink-100" : "text-ink-400 hover:text-ink-200"].join(" ")}
          >
            Month
          </button>
          <button
            onClick={() => setYearView(true)}
            className={["rounded px-2.5 py-1 text-[12.5px] font-medium transition", yearView ? "bg-ink-800 text-ink-100" : "text-ink-400 hover:text-ink-200"].join(" ")}
          >
            Year
          </button>
        </div>
      </div>

      {/* Notes */}
      <div className="mb-6">
        <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-ink-400">
          Notes
        </label>
        <textarea
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          placeholder={isTodo ? "Context, links, acceptance criteria…" : "Why this habit, cues, context…"}
          rows={2}
          className="w-full resize-y rounded border border-ink-800 bg-ink-900 px-3 py-2 text-[13px] text-ink-100 placeholder:text-ink-400 focus:border-moss-500 focus:outline-none"
        />
      </div>

      {/* Stats */}
      <div className="mb-6 grid grid-cols-3 gap-2 md:gap-3">
        <Stat label="Current streak" value={streak} unit={streak === 1 ? "day" : "days"} accent />
        {isTodo ? (
          <Stat
            label={`Done / planned (${MONTH_NAMES[monthIdx]})`}
            value={monthStats.completed}
            unit={`of ${monthStats.scheduled}`}
            sub={monthStats.scheduled > 0 ? `${monthStats.todoPct}% of plan` : "nothing scheduled"}
          />
        ) : (
          <Stat label="Total completed" value={allTime} unit={allTime === 1 ? "day" : "days"} />
        )}
        <Stat
          label={isTodo ? "% of plan this month" : "% this month"}
          value={isTodo ? monthStats.todoPct : monthStats.habitPct}
          unit="%"
          sub={isTodo
            ? `${monthStats.completed}/${monthStats.scheduled || 0}`
            : `${monthStats.completed}/${monthStats.elapsed || monthStats.total}`}
        />
      </div>

      {/* Nav */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {!yearView ? (
            <>
              <IconBtn onClick={prevMonth} label="Previous month" dir="left" />
              <h3 className="font-mono text-[14px] tabular-nums text-ink-100">{MONTH_NAMES[monthIdx]} {year}</h3>
              <IconBtn onClick={nextMonth} label="Next month" dir="right" />
            </>
          ) : (
            <>
              <IconBtn onClick={() => setViewDate(new Date(year - 1, monthIdx, 1))} label="Previous year" dir="left" />
              <h3 className="font-mono text-[14px] tabular-nums text-ink-100">{year}</h3>
              <IconBtn onClick={() => setViewDate(new Date(year + 1, monthIdx, 1))} label="Next year" dir="right" />
            </>
          )}
        </div>
        <button onClick={thisMonth} className="rounded border border-ink-700 px-2.5 py-1 text-[12.5px] text-ink-300 hover:bg-ink-800 transition">
          Today
        </button>
      </div>

      {yearView ? (
        <YearGrid
          year={year}
          item={item}
          todayKey={todayKey}
          onPickMonth={(m) => { setViewDate(new Date(year, m, 1)); setYearView(false); }}
          onCycle={(k) => onCycle(item.id, k)}
        />
      ) : (
        <MonthGrid
          year={year}
          monthIdx={monthIdx}
          item={item}
          todayKey={todayKey}
          onCycle={(k) => onCycle(item.id, k)}
        />
      )}

      {/* Legend */}
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-ink-400">
        {isTodo ? (
          <>
            <span>Click cycles: empty → planned → done → empty.</span>
            <Legend swatch="empty" />
            <Legend swatch="planned" />
            <Legend swatch="done" />
          </>
        ) : (
          <>
            <span>Click a tile to toggle.</span>
            <Legend swatch="empty" />
            <Legend swatch="done" />
          </>
        )}
      </div>
    </div>
  );
}

function IconBtn({ onClick, label, dir }: { onClick: () => void; label: string; dir: "left" | "right" }) {
  return (
    <button onClick={onClick} className="rounded border border-ink-700 p-1.5 text-ink-300 hover:bg-ink-800 transition" aria-label={label}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        {dir === "left"
          ? <polyline points="15 18 9 12 15 6" />
          : <polyline points="9 18 15 12 9 6" />}
      </svg>
    </button>
  );
}

function Legend({ swatch }: { swatch: "empty" | "planned" | "done" }) {
  const cls =
    swatch === "empty"
      ? "border-ink-700 bg-ink-850"
      : swatch === "planned"
      ? "border-moss-500/60 bg-transparent"
      : "border-moss-500/60 bg-moss-500";
  const label = swatch === "empty" ? "empty" : swatch === "planned" ? "planned" : "done";
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded-[2px] border ${cls}`} />
      {label}
    </span>
  );
}

function Stat({
  label, value, unit, sub, accent,
}: { label: string; value: number; unit?: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded border border-ink-800 bg-ink-900 px-3 py-3 md:px-4 md:py-3.5">
      <div className="text-[11.5px] text-ink-400">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <div className={["font-mono text-[22px] md:text-[26px] font-semibold tabular-nums leading-none", accent ? "text-moss-400" : "text-ink-100"].join(" ")}>
          {value}
        </div>
        {unit && <div className="text-[12px] text-ink-400">{unit}</div>}
      </div>
      {sub && <div className="mt-1 font-mono text-[11px] text-ink-400">{sub}</div>}
    </div>
  );
}

function tileState(item: Item, key: string): "done" | "planned" | "empty" {
  if (item.completions[key]) return "done";
  if (item.kind === "todo" && item.scheduled && item.scheduled[key]) return "planned";
  return "empty";
}

function MonthGrid({
  year, monthIdx, item, todayKey, onCycle,
}: {
  year: number; monthIdx: number;
  item: Item; todayKey: string;
  onCycle: (key: string) => void;
}) {
  const total = daysInMonth(year, monthIdx);
  const first = new Date(year, monthIdx, 1);
  const leading = dowMondayIndexed(first);
  const cells: Array<{ key: string; day: number } | null> = [];
  for (let i = 0; i < leading; i++) cells.push(null);
  for (let d = 1; d <= total; d++) {
    cells.push({ key: toKey(new Date(year, monthIdx, d)), day: d });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div>
      <div className="mb-2 grid grid-cols-7 gap-1.5 text-[10.5px] font-medium uppercase tracking-wider text-ink-400">
        {DOW.map((d) => <div key={d} className="text-center">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((c, i) => {
          if (!c) return <div key={i} className="aspect-square" />;
          const state = tileState(item, c.key);
          const isToday = c.key === todayKey;
          const isFuture = c.key > todayKey;
          const base = "group relative aspect-square rounded-[4px] border transition-all duration-150 flex flex-col items-start justify-between p-1.5 md:p-2 text-left";
          const stateCls =
            state === "done"
              ? "border-moss-500/60 bg-moss-500 text-ink-950 hover:brightness-110"
              : state === "planned"
              ? "border-moss-500/60 bg-moss-900/25 text-moss-400 hover:bg-moss-900/40"
              : "border-ink-800 bg-ink-850 text-ink-400 hover:border-ink-600 hover:bg-ink-800";
          const ring = isToday && state === "empty" ? "ring-1 ring-moss-500/50" : "";
          const future = isFuture && state === "empty" ? "opacity-70" : "";
          const topLabelCls =
            state === "done" ? "text-ink-950/80"
            : state === "planned" ? "text-moss-400/80"
            : "text-ink-400";
          const dayCls =
            state === "done" ? "text-ink-950"
            : state === "planned" ? "text-moss-400"
            : "text-ink-200";
          return (
            <button
              key={c.key}
              onClick={() => onCycle(c.key)}
              className={[base, stateCls, ring, future].join(" ")}
              aria-label={`${MONTH_NAMES[monthIdx]} ${c.day}, ${state}`}
              aria-pressed={state !== "empty"}
            >
              <span className={`font-mono text-[10px] md:text-[11px] leading-none ${topLabelCls}`}>
                {MONTH_NAMES[monthIdx]}
              </span>
              <span className={`font-mono text-[15px] md:text-[18px] font-semibold tabular-nums leading-none ${dayCls}`}>
                {pad(c.day)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function YearGrid({
  year, item, todayKey, onPickMonth, onCycle,
}: {
  year: number; item: Item; todayKey: string;
  onPickMonth: (m: number) => void;
  onCycle: (key: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {MONTH_NAMES.map((_, m) => (
        <MiniMonth
          key={m}
          year={year}
          monthIdx={m}
          item={item}
          todayKey={todayKey}
          onHeaderClick={() => onPickMonth(m)}
          onCycle={onCycle}
        />
      ))}
    </div>
  );
}

function MiniMonth({
  year, monthIdx, item, todayKey, onHeaderClick, onCycle,
}: {
  year: number; monthIdx: number;
  item: Item; todayKey: string;
  onHeaderClick: () => void;
  onCycle: (key: string) => void;
}) {
  const total = daysInMonth(year, monthIdx);
  const leading = dowMondayIndexed(new Date(year, monthIdx, 1));
  const cells: Array<{ key: string; day: number } | null> = [];
  for (let i = 0; i < leading; i++) cells.push(null);
  for (let d = 1; d <= total; d++) cells.push({ key: toKey(new Date(year, monthIdx, d)), day: d });
  while (cells.length % 7 !== 0) cells.push(null);

  const done = cells.filter((c) => c && item.completions[c.key]).length;
  const planned = item.kind === "todo"
    ? cells.filter((c) => c && item.scheduled && item.scheduled[c.key]).length
    : 0;

  return (
    <div className="rounded border border-ink-800 bg-ink-900 p-3">
      <button onClick={onHeaderClick} className="mb-2 flex w-full items-baseline justify-between text-left hover:text-moss-400 transition">
        <span className="text-[13px] font-semibold text-ink-100">{MONTH_NAMES[monthIdx]}</span>
        <span className="font-mono text-[11px] text-ink-400">
          {item.kind === "todo" ? `${done}/${planned || "—"}` : `${done}/${total}`}
        </span>
      </button>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((c, i) => {
          if (!c) return <div key={i} className="aspect-square" />;
          const state = tileState(item, c.key);
          const isToday = c.key === todayKey;
          const cls =
            state === "done"
              ? "border-moss-500/60 bg-moss-500"
              : state === "planned"
              ? "border-moss-500/60 bg-moss-900/40"
              : "border-ink-800 bg-ink-850 hover:border-ink-600";
          const ring = isToday && state === "empty" ? "ring-1 ring-moss-500/50" : "";
          return (
            <button
              key={c.key}
              onClick={() => onCycle(c.key)}
              className={`aspect-square rounded-[2px] border transition ${cls} ${ring}`}
              title={`${MONTH_NAMES[monthIdx]} ${c.day} — ${state}`}
              aria-label={`${MONTH_NAMES[monthIdx]} ${c.day}, ${state}`}
              aria-pressed={state !== "empty"}
            />
          );
        })}
      </div>
    </div>
  );
}
