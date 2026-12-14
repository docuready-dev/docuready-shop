import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  GripHorizontal,
  Minus,
  Maximize2,
  Pin,
  Plus,
  Square,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';

export interface StickyQuickNote {
  id: string;
  text: string;
  createdAt: string;
  pinned?: boolean;
}

export interface StickyTodoItem {
  id: string;
  text: string;
  done: boolean;
}

type StickyThemeId = 'canary' | 'mint' | 'sky' | 'ivory';

interface ThemeStyle {
  id: StickyThemeId;
  label: string;
  swatch: string;
  bg: string;
  headerBg: string;
  border: string;
  itemBg: string;
  itemBorder: string;
  accent: string;
}

const STICKY_THEMES: Record<StickyThemeId, ThemeStyle> = {
  canary: {
    id: 'canary',
    label: 'Warm Canary',
    swatch: '#FACC15',
    bg: 'bg-[#FEF9C3]',
    headerBg: 'bg-[#FEF08A]/85',
    border: 'border-[#EAB308]/50',
    itemBg: 'bg-[#FEFCE8]/85',
    itemBorder: 'border-[#EAB308]/35',
    accent: 'text-[#854D0E]',
  },
  mint: {
    id: 'mint',
    label: 'Mint',
    swatch: '#34D399',
    bg: 'bg-[#ECFDF5]',
    headerBg: 'bg-[#D1FAE5]/85',
    border: 'border-[#10B981]/40',
    itemBg: 'bg-white/80',
    itemBorder: 'border-[#10B981]/30',
    accent: 'text-[#065F46]',
  },
  sky: {
    id: 'sky',
    label: 'Sky',
    swatch: '#38BDF8',
    bg: 'bg-[#F0F9FF]',
    headerBg: 'bg-[#E0F2FE]/90',
    border: 'border-[#0284C7]/35',
    itemBg: 'bg-white/80',
    itemBorder: 'border-[#0284C7]/25',
    accent: 'text-[#075985]',
  },
  ivory: {
    id: 'ivory',
    label: 'Clean Ivory',
    swatch: '#E5E7EB',
    bg: 'bg-white',
    headerBg: 'bg-[#F8FAFC]',
    border: 'border-[#CBD5E1]',
    itemBg: 'bg-[#F8FAFC]',
    itemBorder: 'border-[#E2E8F0]',
    accent: 'text-[#1E293B]',
  },
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

interface FloatingStickyNoteProps {
  userId: string;
  isOpen: boolean;
  onClose: () => void;
  defaultTodos?: StickyTodoItem[];
}

export default function FloatingStickyNote({
  userId,
  isOpen,
  onClose,
  defaultTodos = [
    { id: 't1', text: 'Clear all NEW leads before 6:30 PM IST', done: false },
    { id: 't2', text: 'Follow up on pending Mockup-First callbacks', done: false },
  ],
}: FloatingStickyNoteProps) {
  const notesKey = `ws_notes_${userId}`;
  const todoKey = `ws_todos_${userId}`;
  const posKey = `ws_sticky_pos_${userId}`;
  const sizeKey = `ws_sticky_size_${userId}`;
  const themeKey = `ws_sticky_theme_${userId}`;

  const [activeView, setActiveView] = useState<'notes' | 'todos'>('notes');
  const [themeId, setThemeId] = useState<StickyThemeId>(() =>
    readStorage<StickyThemeId>(themeKey, 'canary')
  );
  const [minimized, setMinimized] = useState(false);

  const [notes, setNotes] = useState<StickyQuickNote[]>(() =>
    readStorage<StickyQuickNote[]>(notesKey, [])
  );
  const [todos, setTodos] = useState<StickyTodoItem[]>(() =>
    readStorage<StickyTodoItem[]>(todoKey, defaultTodos)
  );

  const [noteDraft, setNoteDraft] = useState('');
  const [todoDraft, setTodoDraft] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [size, setSize] = useState<{ width: number; height: number }>(() =>
    readStorage(sizeKey, { width: 350, height: 420 })
  );

  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const saved = readStorage<{ x: number; y: number } | null>(posKey, null);
    if (saved) return saved;
    if (typeof window !== 'undefined') {
      return {
        x: Math.max(16, window.innerWidth - 380),
        y: Math.max(72, window.innerHeight - 480),
      };
    }
    return { x: 40, y: 100 };
  });

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const resizeRef = useRef<{
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Clamp inside viewport on mount/resize
  useEffect(() => {
    const clampToViewport = () => {
      setPos((prev) => ({
        x: Math.min(Math.max(8, prev.x), Math.max(8, window.innerWidth - 180)),
        y: Math.min(Math.max(8, prev.y), Math.max(8, window.innerHeight - 60)),
      }));
    };
    clampToViewport();
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, []);

  // Listen for external updates from Dashboard widgets
  useEffect(() => {
    const onSync = (e: Event) => {
      const custom = e as CustomEvent<{ userId?: string; source?: string }>;
      if (custom.detail?.source === 'floating') return;
      if (custom.detail?.userId && custom.detail.userId !== userId) return;
      setNotes(readStorage<StickyQuickNote[]>(notesKey, []));
      setTodos(readStorage<StickyTodoItem[]>(todoKey, defaultTodos));
    };
    window.addEventListener('ws_sticky_sync', onSync);
    return () => window.removeEventListener('ws_sticky_sync', onSync);
  }, [userId, notesKey, todoKey]);

  const persistNotes = (next: StickyQuickNote[]) => {
    setNotes(next);
    writeStorage(notesKey, next);
    window.dispatchEvent(
      new CustomEvent('ws_sticky_sync', { detail: { userId, source: 'floating' } })
    );
  };

  const persistTodos = (next: StickyTodoItem[]) => {
    setTodos(next);
    writeStorage(todoKey, next);
    window.dispatchEvent(
      new CustomEvent('ws_sticky_sync', { detail: { userId, source: 'floating' } })
    );
  };

  useEffect(() => {
    writeStorage(themeKey, themeId);
  }, [themeId, themeKey]);

  useEffect(() => {
    writeStorage(posKey, pos);
  }, [pos, posKey]);

  useEffect(() => {
    writeStorage(sizeKey, size);
  }, [size, sizeKey]);

  // Global pointer listeners for smooth drag & resize
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (dragRef.current) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        const maxX = Math.max(8, window.innerWidth - 160);
        const maxY = Math.max(8, window.innerHeight - 52);
        setPos({
          x: Math.min(Math.max(8, dragRef.current.origX + dx), maxX),
          y: Math.min(Math.max(8, dragRef.current.origY + dy), maxY),
        });
      } else if (resizeRef.current) {
        const dx = e.clientX - resizeRef.current.startX;
        const dy = e.clientY - resizeRef.current.startY;
        const maxW = Math.min(720, window.innerWidth - pos.x - 12);
        const maxH = Math.min(680, window.innerHeight - pos.y - 12);
        setSize({
          width: Math.min(Math.max(270, resizeRef.current.origW + dx), Math.max(270, maxW)),
          height: Math.min(Math.max(240, resizeRef.current.origH + dy), Math.max(240, maxH)),
        });
      }
    };

    const onPointerUp = () => {
      dragRef.current = null;
      resizeRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [pos.x, pos.y]);

  if (!isOpen) return null;

  const theme = STICKY_THEMES[themeId] || STICKY_THEMES.canary;
  const sortedNotes = [...notes].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  const pendingTodoCount = todos.filter((t) => !t.done).length;

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = noteDraft.trim();
    if (!text) return;
    persistNotes([
      {
        id: `n_${Date.now()}`,
        text,
        createdAt: new Date().toISOString(),
        pinned: false,
      },
      ...notes,
    ]);
    setNoteDraft('');
  };

  const handleSaveEditNote = (id: string) => {
    const trimmed = editingNoteText.trim();
    if (!trimmed) {
      persistNotes(notes.filter((n) => n.id !== id));
    } else {
      persistNotes(notes.map((n) => (n.id === id ? { ...n, text: trimmed } : n)));
    }
    setEditingNoteId(null);
    setEditingNoteText('');
  };

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const text = todoDraft.trim();
    if (!text) return;
    persistTodos([{ id: `t_${Date.now()}`, text, done: false }, ...todos]);
    setTodoDraft('');
  };

  return (
    <div
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: minimized ? '270px' : `${size.width}px`,
        height: minimized ? 'auto' : `${size.height}px`,
      }}
      className={`fixed z-[60] flex flex-col rounded-lg border shadow-2xl select-none transition-shadow ${theme.bg} ${theme.border}`}
    >
      {/* Draggable Header */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pos.x,
            origY: pos.y,
          };
        }}
        className={`flex items-center justify-between gap-2 px-3 py-2 border-b ${theme.border} ${theme.headerBg} rounded-t-lg cursor-grab active:cursor-grabbing`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className={`w-3.5 h-3.5 shrink-0 opacity-60 ${theme.accent}`} />
          <StickyNote className={`w-3.5 h-3.5 shrink-0 ${theme.accent}`} />
          <span className={`text-xs font-bold truncate ${theme.accent}`}>
            To Do &amp; Quick Notes
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Paper Tint Swatches */}
          {!minimized && (
            <div className="flex items-center gap-1 mr-1">
              {(Object.keys(STICKY_THEMES) as StickyThemeId[]).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  title={STICKY_THEMES[tid].label}
                  onClick={() => setThemeId(tid)}
                  style={{ backgroundColor: STICKY_THEMES[tid].swatch }}
                  className={`w-2.5 h-2.5 rounded-full border border-black/20 transition-transform ${
                    themeId === tid ? 'scale-125 ring-1 ring-black/40' : 'opacity-70 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            title={minimized ? 'Expand sticky note' : 'Minimize sticky note'}
            className="p-1 rounded hover:bg-black/10 text-[#3F3F46]"
          >
            {minimized ? <Maximize2 className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close sticky note"
            className="p-1 rounded hover:bg-black/10 text-[#3F3F46]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <>
          {/* Mode Switcher */}
          <div className={`flex items-center justify-between px-3 pt-2 pb-1.5 border-b ${theme.itemBorder}`}>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveView('notes')}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                  activeView === 'notes'
                    ? 'bg-[#18181B] text-white'
                    : 'text-[#3F3F46] hover:bg-black/5'
                }`}
              >
                Quick Notes ({notes.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveView('todos')}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                  activeView === 'todos'
                    ? 'bg-[#18181B] text-white'
                    : 'text-[#3F3F46] hover:bg-black/5'
                }`}
              >
                To-Do ({pendingTodoCount})
              </button>
            </div>

            {activeView === 'todos' && todos.some((t) => t.done) && (
              <button
                type="button"
                onClick={() => persistTodos(todos.filter((t) => !t.done))}
                className="text-[10px] font-medium text-[#52525B] hover:text-[#18181B] underline"
              >
                Clear done
              </button>
            )}
          </div>

          {/* Body Content */}
          <div className="flex-1 flex flex-col min-h-0 p-3 gap-2.5 select-text">
            {activeView === 'notes' ? (
              <>
                <form onSubmit={handleAddNote} className="flex gap-1.5 shrink-0">
                  <input
                    type="text"
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Jot down a quick note, number, or hook..."
                    className="flex-1 bg-white/90 border border-black/15 focus:border-[#18181B] rounded px-2.5 py-1.5 text-xs text-[#18181B] placeholder-[#71717A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                  {sortedNotes.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-3 py-6 text-xs text-[#52525B]">
                      <StickyNote className="w-5 h-5 mb-1.5 opacity-50" />
                      <p>Your sticky note is blank.</p>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        Drag header to move • Drag corner to resize
                      </p>
                    </div>
                  ) : (
                    sortedNotes.map((n) => (
                      <div
                        key={n.id}
                        className={`p-2 rounded border text-xs flex items-start justify-between gap-2 ${theme.itemBg} ${theme.itemBorder}`}
                      >
                        {editingNoteId === n.id ? (
                          <textarea
                            autoFocus
                            rows={2}
                            value={editingNoteText}
                            onChange={(e) => setEditingNoteText(e.target.value)}
                            onBlur={() => handleSaveEditNote(n.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSaveEditNote(n.id);
                              }
                            }}
                            className="flex-1 bg-white border border-[#18181B]/30 rounded px-2 py-1 text-xs text-[#18181B] focus:outline-none resize-none"
                          />
                        ) : (
                          <p
                            onClick={() => {
                              setEditingNoteId(n.id);
                              setEditingNoteText(n.text);
                            }}
                            title="Click to edit note"
                            className="text-[#18181B] whitespace-pre-wrap flex-1 cursor-text leading-relaxed"
                          >
                            {n.text}
                          </p>
                        )}

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              persistNotes(
                                notes.map((item) =>
                                  item.id === n.id ? { ...item, pinned: !item.pinned } : item
                                )
                              )
                            }
                            title={n.pinned ? 'Unpin note' : 'Pin note'}
                            className={`p-1 rounded hover:bg-black/5 ${
                              n.pinned ? 'text-[#0176D3]' : 'text-[#71717A] hover:text-[#18181B]'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(n.text);
                              setCopiedId(n.id);
                              setTimeout(() => setCopiedId(null), 1400);
                            }}
                            title="Copy note"
                            className="p-1 rounded hover:bg-black/5 text-[#71717A] hover:text-[#18181B]"
                          >
                            {copiedId === n.id ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => persistNotes(notes.filter((item) => item.id !== n.id))}
                            title="Delete note"
                            className="p-1 rounded hover:bg-black/5 text-[#71717A] hover:text-rose-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                <form onSubmit={handleAddTodo} className="flex gap-1.5 shrink-0">
                  <input
                    type="text"
                    value={todoDraft}
                    onChange={(e) => setTodoDraft(e.target.value)}
                    placeholder="Add a task or callback reminder..."
                    className="flex-1 bg-white/90 border border-black/15 focus:border-[#18181B] rounded px-2.5 py-1.5 text-xs text-[#18181B] placeholder-[#71717A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                  {todos.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-3 py-6 text-xs text-[#52525B]">
                      <CheckSquare className="w-5 h-5 mb-1.5 opacity-50" />
                      <p>All caught up! Add a task above.</p>
                    </div>
                  ) : (
                    todos.map((t) => (
                      <div
                        key={t.id}
                        className={`px-2.5 py-2 rounded border text-xs flex items-center justify-between gap-2 ${theme.itemBg} ${theme.itemBorder}`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            persistTodos(
                              todos.map((item) =>
                                item.id === t.id ? { ...item, done: !item.done } : item
                              )
                            )
                          }
                          className="flex items-start gap-2 text-left flex-1 min-w-0"
                        >
                          {t.done ? (
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-[#52525B] shrink-0 mt-0.5" />
                          )}
                          <span
                            className={`break-words ${
                              t.done ? 'line-through text-[#71717A]' : 'text-[#18181B]'
                            }`}
                          >
                            {t.text}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => persistTodos(todos.filter((item) => item.id !== t.id))}
                          title="Delete task"
                          className="p-1 rounded hover:bg-black/5 text-[#71717A] hover:text-rose-600 shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          {/* Bottom-Right Resize Grip Handle */}
          <div
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              resizeRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origW: size.width,
                origH: size.height,
              };
            }}
            title="Drag to resize"
            className="absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize flex items-end justify-end p-1 text-[#52525B]/60 hover:text-[#18181B]"
          >
            <svg viewBox="0 0 12 12" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M11 3L3 11M11 7L7 11" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
