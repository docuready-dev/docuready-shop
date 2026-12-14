import { ReactNode, useEffect, useState } from 'react';
import { LogOut, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { workspaceFetch } from '../api';
import { WorkspaceUser } from '../types';
import logoBlackImg from '../../assets/logo-black.webp';

interface WorkspaceShellProps {
  user?: WorkspaceUser | null;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  actions?: ReactNode;
  navBar?: ReactNode;
  bottomBar?: ReactNode;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  searchResults?: ReactNode;
  popOutSearch?: boolean;
}

export default function WorkspaceShell({
  user,
  title,
  subtitle,
  children,
  actions,
  navBar,
  bottomBar,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search leads, ref codes, notes...',
  searchResults,
  popOutSearch = false,
}: WorkspaceShellProps) {
  const navigate = useNavigate();
  const [searchPoppedOut, setSearchPoppedOut] = useState(false);

  useEffect(() => {
    if (!searchPoppedOut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchPoppedOut(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchPoppedOut]);

  // Inject Inter font + strict noindex, nofollow crawler exclusion strictly on /workspace/*
  useEffect(() => {
    const prevTitle = document.title;
    document.title = title ? `${title} | DocuReady Workspace` : 'DocuReady Internal Workspace';

    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const createdMeta = !meta;
    const prevContent = meta?.content || '';
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow, noarchive';

    let cacheMeta = document.querySelector('meta[http-equiv="Cache-Control"]') as HTMLMetaElement | null;
    const createdCacheMeta = !cacheMeta;
    const prevCacheContent = cacheMeta?.content || '';
    if (!cacheMeta) {
      cacheMeta = document.createElement('meta');
      cacheMeta.httpEquiv = 'Cache-Control';
      document.head.appendChild(cacheMeta);
    }
    cacheMeta.content = 'no-store, no-cache, must-revalidate, private';

    let fontLink = document.getElementById('ws-inter-font') as HTMLLinkElement | null;
    if (!fontLink) {
      fontLink = document.createElement('link');
      fontLink.id = 'ws-inter-font';
      fontLink.rel = 'stylesheet';
      fontLink.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap';
      document.head.appendChild(fontLink);
    }

    return () => {
      document.title = prevTitle;
      if (meta) {
        if (createdMeta) meta.remove();
        else meta.content = prevContent;
      }
      if (cacheMeta) {
        if (createdCacheMeta) cacheMeta.remove();
        else cacheMeta.content = prevCacheContent;
      }
    };
  }, [title]);

  const handleLogout = async () => {
    try {
      await workspaceFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    navigate('/workspace/login', { replace: true });
  };

  const istTime = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());

  return (
    <div
      className="min-h-screen bg-[#F3F6FA] text-[#181818] selection:bg-[#0176D3]/15 selection:text-[#014486] flex flex-col"
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
    >
      {user && (
        <header className="sticky top-0 z-40 bg-white border-b border-[#D8DDE6] print:hidden">
          <div className="max-w-[1480px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img src={logoBlackImg} alt="DocuReady Dev" className="h-7 w-auto object-contain shrink-0" />
              <div className="hidden sm:block h-4 w-px bg-[#D8DDE6]" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#181818] truncate">
                    {title || 'Internal CRM Workspace'}
                  </span>
                  <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold tracking-wide rounded bg-[#EEF4FF] text-[#0176D3] border border-[#B0C4DF]">
                    {user.role}
                  </span>
                </div>
                {subtitle && <p className="text-[11px] text-[#5C6773] truncate">{subtitle}</p>}
              </div>
            </div>

            {onSearchChange && (
              <div className="flex-1 max-w-md mx-2 relative">
                <div className="relative w-full">
                  <Search className="w-3.5 h-3.5 text-[#706E6B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchValue || ''}
                    readOnly={popOutSearch}
                    onFocus={(e) => {
                      if (popOutSearch) {
                        e.currentTarget.blur();
                        setSearchPoppedOut(true);
                      }
                    }}
                    onClick={() => {
                      if (popOutSearch) setSearchPoppedOut(true);
                    }}
                    onChange={(e) => {
                      if (!popOutSearch) onSearchChange(e.target.value);
                    }}
                    placeholder={searchPlaceholder}
                    className={`w-full h-8 pl-8 pr-7 bg-white border border-[#C9C7C5] focus:border-[#0176D3] rounded text-xs text-[#181818] placeholder-[#706E6B] focus:outline-none focus:ring-1 focus:ring-[#0176D3] ${
                      popOutSearch ? 'cursor-pointer' : ''
                    }`}
                  />
                  {searchValue && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSearchChange('');
                      }}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#706E6B] hover:text-[#181818]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {!popOutSearch && searchResults}
              </div>
            )}

            <div className="flex items-center gap-2.5 shrink-0">
              {actions}
              <span className="hidden xl:inline-block text-[11px] text-[#5C6773] tabular-nums">
                {istTime} IST
              </span>
              <div className="hidden lg:flex flex-col items-end text-right">
                <span className="text-xs font-medium text-[#181818]">{user.name}</span>
                <span className="text-[11px] text-[#5C6773] tabular-nums">+91 {user.mobile_number}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#444444] hover:text-[#181818] bg-white hover:bg-[#F3F6FA] border border-[#C9C7C5] rounded transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>

          {navBar && (
            <div className="border-t border-[#E5E7EB] bg-white">
              <div className="max-w-[1480px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 overflow-x-auto">
                {navBar}
              </div>
            </div>
          )}
        </header>
      )}

      <main className="max-w-[1480px] w-full mx-auto px-4 sm:px-6 py-5 flex-1">{children}</main>

      {popOutSearch && searchPoppedOut && onSearchChange && (
        <div
          onClick={() => setSearchPoppedOut(false)}
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white border border-[#D8DDE6] rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E5E7EB] bg-[#F9FAFB]">
              <Search className="w-4 h-4 text-[#0176D3] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchValue || ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="flex-1 bg-transparent text-sm text-[#181818] placeholder-[#706E6B] focus:outline-none"
              />
              {searchValue && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="px-2 py-1 text-[11px] font-medium text-[#5C6773] hover:text-[#181818] rounded hover:bg-gray-200/60"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchPoppedOut(false)}
                aria-label="Close search"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D8DDE6] bg-white text-[11px] font-medium text-[#5C6773] hover:text-[#181818]"
              >
                <X className="w-3.5 h-3.5" />
                <span>Esc</span>
              </button>
            </div>

            {searchResults ? (
              <div
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button, a')) {
                    setSearchPoppedOut(false);
                  }
                }}
              >
                {searchResults}
              </div>
            ) : (
              <div className="px-4 py-6 text-center text-xs text-[#5C6773]">
                Type a reference code (e.g. <code>DR-1020</code> or <code>1020</code>), business name, phone number, or employee name.
              </div>
            )}
          </div>
        </div>
      )}

      {bottomBar && (
        <div className="sticky bottom-0 z-30 border-t border-[#D8DDE6] bg-white px-4 sm:px-6 py-2 print:hidden">
          <div className="max-w-[1480px] mx-auto">{bottomBar}</div>
        </div>
      )}
    </div>
  );
}
