import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getFirestoreDb } from './firebase';
import { PoolRunwayForecast } from './utils';

const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const DEFAULT_OWNER_EMAIL = 'ashleyghose28@gmail.com';

let gsiScriptPromise: Promise<void> | null = null;
let cachedAccessToken: { token: string; expiresAt: number } | null = null;

export function getGoogleCalendarClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CALENDAR_CLIENT_ID || '').trim();
}

export function isGoogleCalendarConnected(): boolean {
  return Boolean(cachedAccessToken && Date.now() < cachedAccessToken.expiresAt - 60_000);
}

function loadGsiScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser window required for Google Calendar sync.'));
  }
  if ((window as any).google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (!gsiScriptPromise) {
    gsiScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Unable to load Google Identity Services script.'));
      document.head.appendChild(script);
    });
  }
  return gsiScriptPromise;
}

/**
 * Requests an OAuth2 access token from ashleyghose28@gmail.com via Google Identity Services
 * when VITE_GOOGLE_CALENDAR_CLIENT_ID is configured.
 */
export async function connectOwnerGoogleCalendar(
  ownerEmail = DEFAULT_OWNER_EMAIL,
  interactive = true
): Promise<string> {
  const clientId = getGoogleCalendarClientId();
  if (!clientId) {
    throw new Error(
      'Set VITE_GOOGLE_CALENDAR_CLIENT_ID in .env to enable silent background Google Calendar updates, or use the 1-click Google Calendar link / .ics reminder below.'
    );
  }
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAt - 60_000) {
    return cachedAccessToken.token;
  }

  await loadGsiScript();
  const oauth2 = (window as any).google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth client failed to initialize.');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_CALENDAR_SCOPE,
      hint: ownerEmail,
      callback: (resp: any) => {
        if (resp?.error || !resp?.access_token) {
          reject(new Error(resp?.error_description || resp?.error || 'Google Calendar authorization declined.'));
          return;
        }
        const expiresSec = Number(resp.expires_in || 3500);
        cachedAccessToken = {
          token: resp.access_token,
          expiresAt: Date.now() + expiresSec * 1000,
        };
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: interactive ? 'select_account' : '' });
  });
}

/**
 * Upserts a single idempotent Google Calendar refill reminder on the Superadmin's
 * primary calendar (ashleyghose28@gmail.com) whenever pool runway changes.
 */
export async function syncRunwayReminderToGoogleCalendar(
  forecast: PoolRunwayForecast,
  opts: { interactive?: boolean; ownerEmail?: string } = {}
): Promise<{ synced: boolean; htmlLink?: string; eventId?: string }> {
  const ownerEmail = opts.ownerEmail || DEFAULT_OWNER_EMAIL;
  const token =
    cachedAccessToken && Date.now() < cachedAccessToken.expiresAt - 60_000
      ? cachedAccessToken.token
      : opts.interactive
        ? await connectOwnerGoogleCalendar(ownerEmail, true)
        : null;

  if (!token) {
    return { synced: false };
  }

  const db = getFirestoreDb();
  const metaRef = doc(db, 'system_meta', 'pool_calendar');
  const existingSnap = await getDoc(metaRef);
  const existingEventId = existingSnap.exists() ? String(existingSnap.data()?.gcal_event_id || '') : '';

  const payload = {
    summary: forecast.eventSummary,
    description: forecast.eventDescription,
    location: 'https://docuready.space/workspace/admin',
    start: {
      dateTime: `${forecast.refillReminderDateIst}T17:00:00+05:30`,
      timeZone: 'Asia/Kolkata',
    },
    end: {
      dateTime: `${forecast.refillReminderDateIst}T17:30:00+05:30`,
      timeZone: 'Asia/Kolkata',
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 15 },
        { method: 'email', minutes: 60 },
      ],
    },
  };

  let eventResp: any = null;
  if (existingEventId) {
    const patchRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(existingEventId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
    if (patchRes.ok) {
      eventResp = await patchRes.json();
    }
  }

  if (!eventResp) {
    const createRes = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
    if (!createRes.ok) {
      const errBody = await createRes.text();
      if (createRes.status === 401) {
        cachedAccessToken = null;
      }
      throw new Error(`Google Calendar sync error: ${errBody}`);
    }
    eventResp = await createRes.json();
  }

  await setDoc(
    metaRef,
    {
      gcal_event_id: eventResp.id,
      refill_reminder_date_ist: forecast.refillReminderDateIst,
      unassigned_pool_count: forecast.unassignedPoolCount,
      owner_email: ownerEmail,
      html_link: eventResp.htmlLink || null,
      updated_at: new Date().toISOString(),
    },
    { merge: true }
  );

  return {
    synced: true,
    htmlLink: eventResp.htmlLink,
    eventId: eventResp.id,
  };
}

export function downloadRunwayIcsFile(forecast: PoolRunwayForecast) {
  const blob = new Blob([forecast.icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `docuready-lead-refill-${forecast.refillReminderDateIst}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
