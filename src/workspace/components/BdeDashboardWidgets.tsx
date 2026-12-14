import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pin,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { STATUS_OPTIONS, WorkspaceLead } from '../types';
import { isWorkingDayIst } from '../utils';

export type WidgetId =
  | 'pipeline_chart'
  | 'quick_notes'
  | 'interactive_calendar'
  | 'todo_list'
  | 'earnings_snapshot'
  | 'recent_leads';

export interface WidgetCatalogItem {
  id: WidgetId;
  title: string;
  description: string;
}

export const WIDGET_CATALOG: WidgetCatalogItem[] = [
  {
    id: 'pipeline_chart',
    title: 'Pipeline Breakdown Chart',
    description: 'Interactive horizontal bar chart of your leads by status. Click any bar to filter.',
  },
  {
    id: 'quick_notes',
    title: 'Quick Notes & Scratchpad',
    description: 'Pin call scripts, client objections, and quick reminders during dialing.',
  },
  {
    id: 'interactive_calendar',
    title: 'Interactive Calendar & Callbacks',
    description: 'Click any date to schedule callbacks, follow-ups, and view IST working days.',
  },
  {
    id: 'todo_list',
    title: 'Daily To-Do List',
    description: 'Track daily action items and mark completed tasks.',
  },
  {
    id: 'earnings_snapshot',
    title: 'Earnings & Salary Snapshot',
    description: 'Clickable overview of Total Collected, Paid/Pending 20%, Attendance & Salary.',
  },
  {
    id: 'recent_leads',
    title: 'Priority & Recent Leads',
    description: 'Jump directly to any lead in your dialer queue with one click.',
  },
];

const DEFAULT_WIDGETS: WidgetId[] = [
  'pipeline_chart',
  'interactive_calendar',
  'quick_notes',
  'todo_list',
  'earnings_snapshot',
  'recent_leads',
];

interface QuickNote {
  id: string;
  text: string;
  pinned: boolean;
  updatedAt: string;
}

interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  done: boolean;
}

interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

interface BdeDashboardWidgetsProps {
  userId: string;
  leads: WorkspaceLead[];
  metrics: {
    called_today: number;
    quota: number;
    routed_today: number;
    self_sourced_today: number;
    cleared_commission: number;
    paid_commission?: number;
    unpaid_cleared_commission?: number;
    pending_pipeline_commission: number;
    total_collected?: number;
    monthly_attendance?: {
      month_ist: string;
      present_days: number;
      working_days: number;
      attendance_pct: number;
    };
    salary?: {
      effective_salary: number;
      is_overridden: boolean;
    };
    payout_cycle: string;
  } | null;
  searchQuery?: string;
  onJumpToDialer: (statusFilter?: string, scope?: 'today' | 'all') => void;
  onJumpToEarnings: (sectionId?: string) => void;
  onOpenSelfSource: () => void;
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export default function BdeDashboardWidgets({
  userId,
  leads,
  metrics,
  searchQuery = '',
  onJumpToDialer,
  onJumpToEarnings,
  onOpenSelfSource,
}: BdeDashboardWidgetsProps) {
  const widgetKey = `ws_widgets_${userId}`;
  const notesKey = `ws_notes_${userId}`;
  const calKey = `ws_cal_${userId}`;
  const todoKey = `ws_todos_${userId}`;

  const [activeWidgets, setActiveWidgets] = useState<WidgetId[]>(() =>
    readJsonStorage<WidgetId[]>(widgetKey, DEFAULT_WIDGETS)
  );
  const [showAddWidget, setShowAddWidget] = useState(false);

  // Quick Notes state
  const [notes, setNotes] = useState<QuickNote[]>(() => readJsonStorage<QuickNote[]>(notesKey, []));
  const [noteDraft, setNoteDraft] = useState('');
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);

  // Interactive Calendar state
  const todayIst = useMemo(() => {
    const ist = new Date(Date.now() + 330 * 60 * 1000);
    return ist.toISOString().slice(0, 10);
  }, []);
  const [calMonth, setCalMonth] = useState(() => todayIst.slice(0, 7)); // YYYY-MM
  const [selectedDate, setSelectedDate] = useState(todayIst);
  const [calEvents, setCalEvents] = useState<CalendarEvent[]>(() =>
    readJsonStorage<CalendarEvent[]>(calKey, [])
  );
  const [eventDraft, setEventDraft] = useState('');

  // To-Do List state
  const [todos, setTodos] = useState<TodoItem[]>(() =>
    readJsonStorage<TodoItem[]>(todoKey, [
      { id: 't1', text: 'Clear all NEW leads before 6:30 PM IST', done: false },
      { id: 't2', text: 'Follow up on pending Mockup-First callbacks', done: false },
    ])
  );
  const [todoDraft, setTodoDraft] = useState('');

  useEffect(() => writeJsonStorage(widgetKey, activeWidgets), [widgetKey, activeWidgets]);
  useEffect(() => {
    writeJsonStorage(notesKey, notes);
    window.dispatchEvent(new CustomEvent('ws_sticky_sync', { detail: { userId, source: 'dashboard' } }));
  }, [notesKey, notes, userId]);
  useEffect(() => writeJsonStorage(calKey, calEvents), [calKey, calEvents]);
  useEffect(() => {
    writeJsonStorage(todoKey, todos);
    window.dispatchEvent(new CustomEvent('ws_sticky_sync', { detail: { userId, source: 'dashboard' } }));
  }, [todoKey, todos, userId]);

  useEffect(() => {
    const onSync = (e: Event) => {
      const custom = e as CustomEvent<{ userId?: string; source?: string }>;
      if (custom.detail?.source === 'dashboard') return;
      if (custom.detail?.userId && custom.detail.userId !== userId) return;
      setNotes(readJsonStorage<QuickNote[]>(notesKey, []));
      setTodos(readJsonStorage<TodoItem[]>(todoKey, []));
    };
    window.addEventListener('ws_sticky_sync', onSync);
    return () => window.removeEventListener('ws_sticky_sync', onSync);
  }, [userId, notesKey, todoKey]);

  // Pipeline breakdown counts
  const statusCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of STATUS_OPTIONS) counts.set(s.key, 0);
    for (const l of leads) {
      counts.set(l.status, (counts.get(l.status) || 0) + 1);
    }
    return STATUS_OPTIONS.map((s) => ({
      key: s.key,
      label: s.label,
      count: counts.get(s.key) || 0,
    }));
  }, [leads]);

  const maxStatusCount = Math.max(1, ...statusCounts.map((s) => s.count));

  // Calendar grid days
  const calendarDays = useMemo(() => {
    const [yStr, mStr] = calMonth.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const firstDay = new Date(Date.UTC(year, monthIdx, 1));
    const startWeekday = firstDay.getUTCDay(); // 0=Sun
    const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
    const cells: { date: string | null; day: number | null; working: boolean }[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ date: null, day: null, working: false });
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calMonth}-${String(d).padStart(2, '0')}`;
      const noonIst = new Date(`${dateStr}T06:30:00.000Z`);
      cells.push({ date: dateStr, day: d, working: isWorkingDayIst(noonIst) });
    }
    return cells;
  }, [calMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of calEvents) {
      const arr = map.get(ev.date) || [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    return map;
  }, [calEvents]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? leads.filter(
          (l) =>
            l.business_name.toLowerCase().includes(q) ||
            l.reference_code.toLowerCase().includes(q) ||
            l.contact_person.toLowerCase().includes(q)
        )
      : leads;
    return base.slice(0, 6);
  }, [leads, searchQuery]);

  const toggleWidget = (id: WidgetId) => {
    setActiveWidgets((prev) => (prev.includes(id) ? prev.filter((w) => w !== id) : [...prev, id]));
  };

  const moveWidget = (id: WidgetId, dir: -1 | 1) => {
    setActiveWidgets((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = noteDraft.trim();
    if (!text) return;
    setNotes((prev) => [
      { id: `note_${Date.now()}`, text, pinned: false, updatedAt: new Date().toISOString() },
      ...prev,
    ]);
    setNoteDraft('');
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const title = eventDraft.trim();
    if (!title) return;
    setCalEvents((prev) => [...prev, { id: `ev_${Date.now()}`, date: selectedDate, title, done: false }]);
    setEventDraft('');
  };

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const text = todoDraft.trim();
    if (!text) return;
    setTodos((prev) => [{ id: `todo_${Date.now()}`, text, done: false }, ...prev]);
    setTodoDraft('');
  };

  const shiftMonth = (delta: number) => {
    const [y, m] = calMonth.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setCalMonth(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  const renderWidgetHeader = (id: WidgetId, title: string, extra?: React.ReactNode) => (
    <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#E5E7EB] bg-[#F9FAFB]">
      <h3 className="text-xs font-semibold text-[#181818]">{title}</h3>
      <div className="flex items-center gap-1">
        {extra}
        <button
          type="button"
          onClick={() => moveWidget(id, -1)}
          title="Move up"
          className="p-1 text-[#706E6B] hover:text-[#181818] rounded hover:bg-[#E5E7EB]/60"
        >
          <ArrowUp className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => moveWidget(id, 1)}
          title="Move down"
          className="p-1 text-[#706E6B] hover:text-[#181818] rounded hover:bg-[#E5E7EB]/60"
        >
          <ArrowDown className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => toggleWidget(id)}
          title="Remove widget"
          className="p-1 text-[#706E6B] hover:text-red-600 rounded hover:bg-red-50"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="bg-white border border-[#D8DDE6] rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#181818]">My Sales Workspace</h2>
          <p className="text-[11px] text-[#5C6773]">
            Click any metric, bar, date, or lead to jump directly to action. Customize your widgets anytime.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onJumpToDialer('ALL', 'today')}
            className="px-3 py-1.5 text-xs font-medium text-[#0176D3] bg-white hover:bg-[#EEF4FF] border border-[#0176D3] rounded transition-colors"
          >
            Open Dialer Queue ({metrics?.called_today ?? 0}/{metrics?.quota ?? 40})
          </button>
          <button
            type="button"
            onClick={onOpenSelfSource}
            className="px-3 py-1.5 text-xs font-medium text-[#444444] bg-white hover:bg-[#F3F6FA] border border-[#C9C7C5] rounded transition-colors"
          >
            + Self-Source Lead
          </button>
          <button
            type="button"
            onClick={() => setShowAddWidget(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0176D3] hover:bg-[#014486] rounded transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add / Manage Widgets</span>
          </button>
        </div>
      </div>

      {/* Responsive Clickable Top KPI Ribbon */}
      {metrics && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => onJumpToDialer('ALL', 'today')}
            className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-medium text-[#5C6773]">Today's Calls</p>
            <p className="mt-1 text-xl font-semibold text-[#181818] tabular-nums">
              {metrics.called_today} <span className="text-xs font-normal text-[#706E6B]">/ {metrics.quota}</span>
            </p>
          </button>

          <button
            type="button"
            onClick={() => onJumpToDialer('INTERESTED_WA', 'all')}
            className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-medium text-[#5C6773]">Routed Today</p>
            <p className="mt-1 text-xl font-semibold text-[#0176D3] tabular-nums">{metrics.routed_today}</p>
          </button>

          <button
            type="button"
            onClick={onOpenSelfSource}
            className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-medium text-[#5C6773]">Self-Sourced Today</p>
            <p className="mt-1 text-xl font-semibold text-[#181818] tabular-nums">{metrics.self_sourced_today}</p>
          </button>

          <button
            type="button"
            onClick={() => onJumpToEarnings('ws-commission-history')}
            className="text-left bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-medium text-[#5C6773]">Cleared 20% Comm.</p>
            <p className="mt-1 text-xl font-semibold text-emerald-700 tabular-nums">
              ₹{metrics.cleared_commission.toLocaleString('en-IN')}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onJumpToEarnings('ws-earnings-calc')}
            className="text-left col-span-2 lg:col-span-1 bg-white hover:bg-[#F8FAFC] border border-[#D8DDE6] hover:border-[#0176D3] rounded p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-medium text-[#5C6773]">Monthly Salary</p>
            <p className="mt-1 text-xl font-semibold text-[#181818] tabular-nums">
              ₹{(metrics.salary?.effective_salary ?? 5000).toLocaleString('en-IN')}
            </p>
          </button>
        </div>
      )}

      {/* Customizable 2-Column Widget Grid */}
      {activeWidgets.length === 0 ? (
        <div className="bg-white border border-dashed border-[#C9C7C5] rounded p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[#181818]">No widgets on your dashboard yet.</p>
          <button
            type="button"
            onClick={() => setShowAddWidget(true)}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0176D3] hover:bg-[#014486] rounded"
          >
            + Add Widgets
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {activeWidgets.map((wid) => {
            if (wid === 'pipeline_chart') {
              return (
                <div key={wid} className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
                  {renderWidgetHeader(
                    wid,
                    'Pipeline & Lead Status Breakdown',
                    <button
                      type="button"
                      onClick={() => onJumpToDialer('ALL', 'all')}
                      className="text-[11px] font-medium text-[#0176D3] hover:underline mr-1"
                    >
                      View All
                    </button>
                  )}
                  <div className="p-4 space-y-2.5">
                    {statusCounts.map((s) => {
                      const pct = Math.round((s.count / maxStatusCount) * 100);
                      return (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => onJumpToDialer(s.key, 'all')}
                          className="w-full text-left group flex items-center gap-3 hover:bg-[#F3F6FA] p-1 rounded transition-colors cursor-pointer"
                        >
                          <span className="w-36 shrink-0 text-[11px] font-medium text-[#444444] group-hover:text-[#0176D3] truncate">
                            {s.label}
                          </span>
                          <div className="flex-1 h-5 bg-[#EEF1F6] rounded-sm overflow-hidden flex items-center">
                            <div
                              className="h-full bg-[#1B96FF] group-hover:bg-[#0176D3] transition-all flex items-center justify-end pr-1.5"
                              style={{ width: `${s.count > 0 ? Math.max(8, pct) : 0}%` }}
                            />
                          </div>
                          <span className="w-8 text-right text-xs font-semibold text-[#181818] tabular-nums">
                            {s.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            }

            if (wid === 'interactive_calendar') {
              const selectedEvents = eventsByDate.get(selectedDate) || [];
              return (
                <div key={wid} className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
                  {renderWidgetHeader(
                    wid,
                    'Interactive Calendar & Callbacks',
                    <div className="flex items-center gap-1 mr-1">
                      <button
                        type="button"
                        onClick={() => shiftMonth(-1)}
                        className="p-1 text-[#5C6773] hover:text-[#181818] rounded hover:bg-[#E5E7EB]/60"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-semibold text-[#181818] tabular-nums px-1">
                        {calMonth}
                      </span>
                      <button
                        type="button"
                        onClick={() => shiftMonth(1)}
                        className="p-1 text-[#5C6773] hover:text-[#181818] rounded hover:bg-[#E5E7EB]/60"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="p-4 space-y-3">
                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#706E6B]">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                        <div key={d} className="py-1">
                          {d}
                        </div>
                      ))}
                      {calendarDays.map((cell, idx) => {
                        if (!cell.date) return <div key={`empty_${idx}`} />;
                        const isSelected = cell.date === selectedDate;
                        const isToday = cell.date === todayIst;
                        const dayEvents = eventsByDate.get(cell.date) || [];
                        return (
                          <button
                            key={cell.date}
                            type="button"
                            onClick={() => setSelectedDate(cell.date!)}
                            className={`relative py-1.5 rounded text-xs tabular-nums transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#0176D3] text-white font-semibold'
                                : isToday
                                  ? 'bg-[#EEF4FF] text-[#0176D3] font-semibold border border-[#B0C4DF]'
                                  : cell.working
                                    ? 'hover:bg-[#F3F6FA] text-[#181818]'
                                    : 'text-[#9CA3AF] bg-[#F9FAFB] hover:bg-[#F3F6FA]'
                            }`}
                          >
                            {cell.day}
                            {dayEvents.length > 0 && (
                              <span
                                className={`block mx-auto mt-0.5 w-1 h-1 rounded-full ${
                                  isSelected ? 'bg-white' : 'bg-[#0176D3]'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="border-t border-[#E5E7EB] pt-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#444444]">
                        <span className="inline-flex items-center gap-1">
                          <CalendarIcon className="w-3 h-3 text-[#0176D3]" />
                          Reminders for {selectedDate}
                        </span>
                        <span className="text-[10px] font-normal text-[#706E6B]">
                          {isWorkingDayIst(new Date(`${selectedDate}T06:30:00.000Z`)) ? 'Working Day' : 'Holiday / Off'}
                        </span>
                      </div>

                      <form onSubmit={handleAddEvent} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={eventDraft}
                          onChange={(e) => setEventDraft(e.target.value)}
                          placeholder="Add callback / follow-up reminder..."
                          className="flex-1 bg-white border border-[#C9C7C5] focus:border-[#0176D3] rounded px-2.5 py-1.5 text-xs text-[#181818] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#0176D3] hover:bg-[#014486] rounded"
                        >
                          Add
                        </button>
                      </form>

                      {selectedEvents.length > 0 && (
                        <div className="space-y-1 max-h-28 overflow-y-auto">
                          {selectedEvents.map((ev) => (
                            <div
                              key={ev.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#F9FAFB] border border-[#E5E7EB] rounded text-xs"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setCalEvents((prev) =>
                                    prev.map((item) => (item.id === ev.id ? { ...item, done: !item.done } : item))
                                  )
                                }
                                className={`flex-1 text-left ${ev.done ? 'line-through text-[#706E6B]' : 'text-[#181818]'}`}
                              >
                                {ev.title}
                              </button>
                              <button
                                type="button"
                                onClick={() => setCalEvents((prev) => prev.filter((item) => item.id !== ev.id))}
                                className="text-[#706E6B] hover:text-red-600"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            if (wid === 'quick_notes') {
              const sortedNotes = [...notes]
                .filter((n) => !searchQuery.trim() || n.text.toLowerCase().includes(searchQuery.toLowerCase()))
                .sort((a, b) => Number(b.pinned) - Number(a.pinned));
              return (
                <div key={wid} className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
                  {renderWidgetHeader(
                    wid,
                    'Quick Notes & Scratchpad',
                    <StickyNote className="w-3.5 h-3.5 text-[#0176D3] mr-1" />
                  )}
                  <div className="p-4 space-y-3">
                    <form onSubmit={handleAddNote} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Jot down a quick call note, pitch hook, or reminder..."
                        className="flex-1 bg-white border border-[#C9C7C5] focus:border-[#0176D3] rounded px-2.5 py-1.5 text-xs text-[#181818] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#0176D3] hover:bg-[#014486] rounded"
                      >
                        Save
                      </button>
                    </form>

                    {sortedNotes.length === 0 ? (
                      <p className="text-xs text-[#706E6B] py-2">No quick notes yet. Add one above.</p>
                    ) : (
                      <div className="space-y-2 max-h-56 overflow-y-auto">
                        {sortedNotes.map((n) => (
                          <div
                            key={n.id}
                            className={`p-2.5 rounded border text-xs flex items-start justify-between gap-2 ${
                              n.pinned ? 'bg-[#EEF4FF] border-[#B0C4DF]' : 'bg-[#F9FAFB] border-[#E5E7EB]'
                            }`}
                          >
                            <p className="text-[#181818] whitespace-pre-wrap flex-1">{n.text}</p>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setNotes((prev) =>
                                    prev.map((item) => (item.id === n.id ? { ...item, pinned: !item.pinned } : item))
                                  )
                                }
                                title="Pin note"
                                className={`p-1 rounded ${n.pinned ? 'text-[#0176D3]' : 'text-[#706E6B] hover:text-[#181818]'}`}
                              >
                                <Pin className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(n.text);
                                  setCopiedNoteId(n.id);
                                  setTimeout(() => setCopiedNoteId(null), 1500);
                                }}
                                title="Copy note"
                                className="p-1 text-[#706E6B] hover:text-[#181818] rounded"
                              >
                                {copiedNoteId === n.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => setNotes((prev) => prev.filter((item) => item.id !== n.id))}
                                title="Delete note"
                                className="p-1 text-[#706E6B] hover:text-red-600 rounded"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            if (wid === 'todo_list') {
              return (
                <div key={wid} className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
                  {renderWidgetHeader(
                    wid,
                    'Daily To-Do List',
                    <CheckSquare className="w-3.5 h-3.5 text-[#0176D3] mr-1" />
                  )}
                  <div className="p-4 space-y-3">
                    <form onSubmit={handleAddTodo} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={todoDraft}
                        onChange={(e) => setTodoDraft(e.target.value)}
                        placeholder="Add a daily task..."
                        className="flex-1 bg-white border border-[#C9C7C5] focus:border-[#0176D3] rounded px-2.5 py-1.5 text-xs text-[#181818] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#0176D3] hover:bg-[#014486] rounded"
                      >
                        Add
                      </button>
                    </form>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto">
                      {todos.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#F9FAFB] border border-[#E5E7EB] rounded text-xs"
                        >
                          <label className="flex items-center gap-2 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={t.done}
                              onChange={() =>
                                setTodos((prev) =>
                                  prev.map((item) => (item.id === t.id ? { ...item, done: !item.done } : item))
                                )
                              }
                              className="rounded border-[#C9C7C5] text-[#0176D3] focus:ring-[#0176D3]"
                            />
                            <span className={t.done ? 'line-through text-[#706E6B]' : 'text-[#181818]'}>
                              {t.text}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setTodos((prev) => prev.filter((item) => item.id !== t.id))}
                            className="text-[#706E6B] hover:text-red-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            }

            if (wid === 'earnings_snapshot') {
              return (
                <div key={wid} className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
                  {renderWidgetHeader(
                    wid,
                    'Earnings & Salary Snapshot',
                    <button
                      type="button"
                      onClick={() => onJumpToEarnings()}
                      className="text-[11px] font-medium text-[#0176D3] hover:underline mr-1"
                    >
                      Open Calculator
                    </button>
                  )}
                  <div className="p-4 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => onJumpToEarnings()}
                      className="text-left p-3 bg-[#F9FAFB] hover:bg-[#EEF4FF] border border-[#E5E7EB] rounded transition-colors cursor-pointer"
                    >
                      <p className="text-[11px] text-[#5C6773]">Total Collected</p>
                      <p className="mt-1 text-base font-semibold text-[#181818] tabular-nums">
                        ₹{(metrics?.total_collected || 0).toLocaleString('en-IN')}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToEarnings('ws-commission-history')}
                      className="text-left p-3 bg-[#F9FAFB] hover:bg-[#EEF4FF] border border-[#E5E7EB] rounded transition-colors cursor-pointer"
                    >
                      <p className="text-[11px] text-[#5C6773]">Paid / Pending 20%</p>
                      <p className="mt-1 text-xs font-semibold text-emerald-700 tabular-nums">
                        ₹{(metrics?.paid_commission || 0).toLocaleString('en-IN')}{' '}
                        <span className="text-amber-700 font-medium">
                          / ₹{(metrics?.unpaid_cleared_commission || 0).toLocaleString('en-IN')}
                        </span>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToEarnings()}
                      className="text-left p-3 bg-[#F9FAFB] hover:bg-[#EEF4FF] border border-[#E5E7EB] rounded transition-colors cursor-pointer"
                    >
                      <p className="text-[11px] text-[#5C6773]">Monthly Attendance</p>
                      <p className="mt-1 text-base font-semibold text-[#181818] tabular-nums">
                        {metrics?.monthly_attendance?.present_days ?? 0}/{metrics?.monthly_attendance?.working_days ?? 0}{' '}
                        <span className="text-xs font-normal text-[#5C6773]">
                          ({metrics?.monthly_attendance?.attendance_pct ?? 100}%)
                        </span>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToEarnings('ws-earnings-calc')}
                      className="text-left p-3 bg-[#F9FAFB] hover:bg-[#EEF4FF] border border-[#E5E7EB] rounded transition-colors cursor-pointer"
                    >
                      <p className="text-[11px] text-[#5C6773]">Monthly Salary</p>
                      <p className="mt-1 text-base font-semibold text-[#181818] tabular-nums">
                        ₹{(metrics?.salary?.effective_salary ?? 5000).toLocaleString('en-IN')}
                      </p>
                    </button>
                  </div>
                </div>
              );
            }

            if (wid === 'recent_leads') {
              return (
                <div key={wid} className="bg-white border border-[#D8DDE6] rounded overflow-hidden">
                  {renderWidgetHeader(
                    wid,
                    'Priority & Recent Leads',
                    <button
                      type="button"
                      onClick={() => onJumpToDialer('ALL', 'all')}
                      className="text-[11px] font-medium text-[#0176D3] hover:underline mr-1"
                    >
                      Open Queue
                    </button>
                  )}
                  <div className="divide-y divide-[#E5E7EB]">
                    {filteredLeads.length === 0 ? (
                      <p className="p-4 text-xs text-[#706E6B]">No leads assigned yet.</p>
                    ) : (
                      filteredLeads.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => onJumpToDialer(l.status, 'all')}
                          className="w-full text-left px-4 py-2.5 hover:bg-[#F3F6FA] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0176D3] truncate">
                              {l.reference_code} • {l.business_name}
                            </p>
                            <p className="text-[11px] text-[#5C6773] truncate">
                              {l.contact_person} • {l.city}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-[#EEF4FF] text-[#0176D3] border border-[#B0C4DF] text-[10px] font-medium shrink-0">
                            {l.status}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            }

            return null;
          })}
        </div>
      )}

      {/* Add / Manage Widgets Modal */}
      {showAddWidget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-[#D8DDE6] rounded-lg p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#181818]">Customize Dashboard Widgets</h3>
                <p className="text-xs text-[#5C6773]">Toggle widgets to show or hide on your Sales Workspace.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddWidget(false)}
                className="p-1 text-[#706E6B] hover:text-[#181818]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {WIDGET_CATALOG.map((item) => {
                const enabled = activeWidgets.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleWidget(item.id)}
                    className={`w-full text-left p-3 rounded border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      enabled
                        ? 'bg-[#EEF4FF] border-[#0176D3]'
                        : 'bg-white hover:bg-[#F9FAFB] border-[#D8DDE6]'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#181818]">{item.title}</p>
                      <p className="text-[11px] text-[#5C6773] mt-0.5">{item.description}</p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded text-[11px] font-medium shrink-0 ${
                        enabled ? 'bg-[#0176D3] text-white' : 'bg-[#F3F6FA] text-[#444444] border border-[#C9C7C5]'
                      }`}
                    >
                      {enabled ? 'Added' : '+ Add'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => setActiveWidgets(DEFAULT_WIDGETS)}
                className="text-xs font-medium text-[#0176D3] hover:underline"
              >
                Reset to Default Layout
              </button>
              <button
                type="button"
                onClick={() => setShowAddWidget(false)}
                className="px-4 py-1.5 text-xs font-medium bg-[#0176D3] hover:bg-[#014486] text-white rounded"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
