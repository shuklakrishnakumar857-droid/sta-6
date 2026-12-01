import React, { useState } from 'react';
import { Check, Copy, Download, Laptop, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isEmbedded, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setGuideOpen(true);
  };

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const copyAppUrl = async () => {
    if (!appUrl || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard errors in restricted frames
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void handleClick()}
        className={`flex items-center justify-center gap-1.5 font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] ${
          isInstallable
            ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 border border-emerald-300'
            : 'bg-zinc-900/95 hover:bg-zinc-800 text-zinc-100 border border-zinc-600'
        } ${compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-sm'} ${className}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? 'Install App' : isIOS ? 'Install iOS' : 'Install App'}</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Install Los Solis VI on Your Device"
          data-testid="pwa-install-guide"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-md border border-zinc-700 bg-zinc-950 p-5 sm:p-6 text-zinc-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono-hud uppercase tracking-wider text-amber-400">
                  Cross-Device App Install
                </div>
                <h3 className="font-display text-2xl font-extrabold text-white mt-0.5">
                  Install Los Solis VI
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install instructions"
                className="w-9 h-9 flex items-center justify-center border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-300 mt-2 leading-relaxed">
              Install as a standalone full-screen app with offline caching and touch controls on Android, iPhone/iPad, Windows, Mac, and Chromebooks.
            </p>

            {isEmbedded && (
              <div className="mt-3 p-3 border border-amber-500/40 bg-amber-950/30 text-xs text-amber-200 leading-relaxed">
                You are viewing inside an embedded preview frame. Open the app URL directly in your phone or desktop browser tab to trigger native installation.
              </div>
            )}

            <div className="mt-4 space-y-2.5 text-xs">
              <div
                className={`p-3 border ${
                  isIOS ? 'border-amber-400/70 bg-amber-950/20' : 'border-zinc-800 bg-zinc-900/70'
                }`}
              >
                <div className="font-bold text-zinc-100 flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5 text-sky-400" />
                  <span>iPhone &amp; iPad (Safari)</span>
                </div>
                <p className="text-zinc-300 mt-1 leading-relaxed">
                  Tap <strong>Share</strong> in Safari, scroll down, and choose{' '}
                  <strong>Add to Home Screen</strong>.
                </p>
              </div>

              <div
                className={`p-3 border ${
                  isAndroid
                    ? 'border-emerald-400/70 bg-emerald-950/20'
                    : 'border-zinc-800 bg-zinc-900/70'
                }`}
              >
                <div className="font-bold text-zinc-100 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Android (Chrome / Samsung / Edge)</span>
                </div>
                <p className="text-zinc-300 mt-1 leading-relaxed">
                  Tap the browser <strong>⋮ Menu</strong> and select{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
              </div>

              <div
                className={`p-3 border ${
                  !isIOS && !isAndroid
                    ? 'border-sky-400/60 bg-sky-950/15'
                    : 'border-zinc-800 bg-zinc-900/70'
                }`}
              >
                <div className="font-bold text-zinc-100 flex items-center gap-1.5">
                  <Laptop className="w-3.5 h-3.5 text-amber-400" />
                  <span>Desktop (Chrome / Edge / macOS / Windows)</span>
                </div>
                <p className="text-zinc-300 mt-1 leading-relaxed">
                  Click the <strong>Install</strong> icon on the right side of the browser address bar or choose <strong>Install Los Solis V</strong> from the browser menu.
                </p>
              </div>
            </div>

            {appUrl && (
              <div className="mt-4 flex items-center gap-2">
                <div className="flex-1 min-w-0 px-3 py-2 border border-zinc-800 bg-zinc-900 text-[11px] font-mono-hud text-zinc-300 truncate">
                  {appUrl}
                </div>
                <button
                  type="button"
                  onClick={() => void copyAppUrl()}
                  className="px-3 py-2 border border-zinc-600 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 min-h-[38px]"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-4 w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
