import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { workspaceFetch } from '../api';
import { WorkspaceUser } from '../types';
import WorkspaceShell from '../components/WorkspaceShell';

export default function WorkspaceGatePage() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await workspaceFetch<{ user: WorkspaceUser; must_change_pin: boolean }>('/api/auth/me');
        if (!active) return;
        if (res.must_change_pin || res.user.must_change_pin) {
          navigate('/workspace/login?setup=1', { replace: true });
          return;
        }
        if (res.user.role === 'CALLER') {
          navigate('/workspace/dialer', { replace: true });
        } else {
          navigate('/workspace/admin', { replace: true });
        }
      } catch {
        if (active) navigate('/workspace/login', { replace: true });
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <WorkspaceShell>
      <div className="min-h-[80vh] flex flex-col items-center justify-center gap-3">
        <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-medium tracking-wider uppercase text-slate-500">Verifying workspace session...</p>
      </div>
    </WorkspaceShell>
  );
}
