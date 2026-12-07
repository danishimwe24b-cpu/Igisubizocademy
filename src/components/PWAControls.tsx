import React from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = React.useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) {
        setShowGuideModal(true);
      }
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{compact ? 'Install' : isInstallable ? 'Install App' : 'Get App'}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Install Igisubizo Academy App
                  </h3>
                  <p className="text-xs text-slate-500">
                    Works offline on Android, iOS, and Desktop
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-slate-600">
              {isIOS ? (
                <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-200">
                  <p className="font-semibold text-slate-900">
                    Install on iPhone or iPad (Safari)
                  </p>
                  <ol className="mt-2 list-decimal pl-4 space-y-1 text-xs">
                    <li>Tap the Share button in Safari toolbar.</li>
                    <li>Scroll down and choose Add to Home Screen.</li>
                    <li>Tap Add to launch Igisubizo Academy as a standalone app.</li>
                  </ol>
                </div>
              ) : (
                <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-200">
                  <p className="font-semibold text-slate-900">
                    Direct Free Install on Android & Desktop
                  </p>
                  <ol className="mt-2 list-decimal pl-4 space-y-1 text-xs">
                    <li>Open the browser menu (three dots in Chrome/Edge).</li>
                    <li>Select Install App or Add to Home Screen.</li>
                    <li>
                      To publish to Google Play Store for free, package this live
                      PWA URL using Google Bubblewrap or PWABuilder (Trusted Web
                      Activity).
                    </li>
                  </ol>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline Mode — Cached school data is active.</span>
    </div>
  );
};
