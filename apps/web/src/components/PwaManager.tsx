'use client';
import { createContext, useContext, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type PwaContextValue = {
  canPromptInstall: boolean;
  isStandalone: boolean;
  isOffline: boolean;
  openInstallModal: () => void;
};

const PwaContext = createContext<PwaContextValue>({
  canPromptInstall: false,
  isStandalone: false,
  isOffline: false,
  openInstallModal: () => undefined,
});

export function usePwa() {
  return useContext(PwaContext);
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [installStatus, setInstallStatus] = useState('');

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      if (process.env.NODE_ENV === 'development') {
        // Dev builds reuse chunk URLs whose contents change on every edit. A
        // caching service worker would serve stale JS and break hydration
        // ("Cannot read properties of undefined (reading 'call')"), so opt out
        // of the PWA cache entirely while developing, and clean up any worker
        // left behind by an earlier session.
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => undefined);
        if ('caches' in window) {
          caches
            .keys()
            .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
            .catch(() => undefined);
        }
      } else {
        // `?v=` forces browsers to replace an older registration, and
        // `updateViaCache: 'none'` bypasses the HTTP cache for sw.js itself so
        // fixes roll out promptly.
        const hadController = Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker
          .register('/sw.js?v=2', { updateViaCache: 'none' })
          .then((reg) => reg.update().catch(() => undefined))
          .catch(() => undefined);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          // An updated worker took over. Reload once so the page runs the new
          // JS chunks instead of ones from the previous build.
          if (hadController) window.location.reload();
        });
      }
    }

    const checkStandalone = () => {
      const nav = window.navigator as Navigator & { standalone?: boolean };
      const standalone = window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
      setIsStandalone(standalone);
    };
    checkStandalone();

    const updateOnline = () => setIsOffline(!navigator.onLine);
    updateOnline();

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setInstallStatus('Student Internship Portal has been installed on your device!');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  async function triggerInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallStatus('Installation started! Check your home screen or applications menu.');
      setDeferredPrompt(null);
    }
  }

  return (
    <PwaContext.Provider
      value={{
        canPromptInstall: Boolean(deferredPrompt),
        isStandalone,
        isOffline,
        openInstallModal: () => setModalOpen(true),
      }}
    >
      {isOffline && (
        <div
          role="status"
          style={{
            background: '#fef3c7',
            color: '#78350f',
            padding: '.45rem 1rem',
            textAlign: 'center',
            fontSize: '.875rem',
            fontWeight: 600,
            borderBottom: '1px solid #fde68a',
          }}
        >
          📡 You are offline. Saved form drafts remain safe on your device; reconnect to sync with NeonDB.
        </div>
      )}

      {children}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-pwa-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 100,
            padding: '1rem',
          }}
          onClick={() => setModalOpen(false)}
        >
          <div
            className="card stack"
            style={{ maxWidth: 480, width: '100%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 id="install-pwa-title" style={{ margin: 0, fontSize: '1.3rem' }}>Install Student Internship Portal</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} aria-label="Close">✕</button>
            </div>

            {isStandalone && (
              <div className="alert ok">✓ You are already running the installed standalone app!</div>
            )}
            {installStatus && <div className="alert ok">{installStatus}</div>}

            {deferredPrompt ? (
              <div className="stack">
                <p className="muted">
                  Install <strong>Internship Portal</strong> on your Android phone, tablet, or Windows PC for standalone full-screen access.
                </p>
                <button type="button" className="btn btn-primary btn-lg" onClick={triggerInstall}>
                  ⬇ Install App Now
                </button>
              </div>
            ) : (
              <div className="stack small">
                <div className="alert info">
                  Automatic browser prompt is not active right now. Follow the steps for your device:
                </div>

                <div>
                  <strong>🍎 iPhone / iPad (Safari):</strong>
                  <ol style={{ margin: '.35rem 0', paddingLeft: '1.25rem' }}>
                    <li>Open this portal in <strong>Safari</strong>.</li>
                    <li>Tap the <strong>Share</strong> icon (square with upward arrow).</li>
                    <li>Select <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> to confirm installation.</li>
                  </ol>
                </div>

                <div>
                  <strong>🤖 Android (Chrome / Edge):</strong>
                  <p className="muted" style={{ margin: '.25rem 0' }}>
                    Open browser menu (⋮) → tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </p>
                </div>

                <div>
                  <strong>💻 Windows (Chrome / Microsoft Edge):</strong>
                  <p className="muted" style={{ margin: '.25rem 0' }}>
                    Click the <strong>Install icon</strong> in the right side of your browser address bar, or open menu → <strong>Apps → Install this site as an app</strong>.
                  </p>
                </div>
              </div>
            )}

            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}
