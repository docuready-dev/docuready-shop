import { ReactNode, useEffect } from 'react';
import { LogOut } from 'lucide-react';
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
}

export default function WorkspaceShell({
  user,
  title,
  subtitle,
  children,
  actions,
}: WorkspaceShellProps) {
  const navigate = useNavigate();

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
      className="min-h-screen bg-[#FAFAFA] text-gray-900 selection:bg-gray-900/10 selection:text-gray-950"
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
    >
      {user && (
        <header className="sticky top-0 z-40 border-b border-gray-200 bg-white print:hidden">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <img src={logoBlackImg} alt="DocuReady Dev" className="h-7 w-auto object-contain shrink-0" />
              <div className="hidden sm:block h-4 w-px bg-gray-200" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-gray-900 truncate">
                    {title || 'Internal CRM Workspace'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium tracking-wide rounded bg-gray-100 text-gray-700 border border-gray-200">
                    {user.role}
                  </span>
                </div>
                {subtitle && <p className="text-xs text-gray-500 truncate">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {actions}
              <span className="hidden lg:inline-block text-xs text-gray-500 tabular-nums">
                {istTime} IST
              </span>
              <div className="hidden md:flex flex-col items-end text-right">
                <span className="text-xs font-medium text-gray-900">{user.name}</span>
                <span className="text-[11px] text-gray-500 tabular-nums">+91 {user.mobile_number}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-50 border border-gray-200 rounded-md transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </header>
      )}

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
}
