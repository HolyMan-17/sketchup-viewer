import { X } from 'lucide-react';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { cx } from '../lib/cx';
import type { StudioBackdrop } from './ModelViewer3D';

export interface ViewerTutorialProps {
  backdrop: StudioBackdrop;
  onDismiss: () => void;
}

function DesktopMouseRotateSvg({ isLight }: { isLight: boolean }) {
  const stroke = isLight ? '#0D1A33' : '#DDDEE5';
  const accent = '#C9A15B';
  return (
    <svg viewBox="0 0 64 44" className="h-10 w-14 shrink-0" aria-hidden="true">
      <path
        d="M10 34 C 22 41, 42 41, 54 34"
        fill="none"
        stroke={accent}
        strokeWidth="1.5"
        strokeDasharray="3 3"
        strokeLinecap="round"
        opacity="0.7"
      />
      <g className="animate-tutorial-glide">
        <rect
          x="22"
          y="6"
          width="20"
          height="28"
          rx="10"
          fill="none"
          stroke={stroke}
          strokeWidth="1.6"
        />
        <path
          d="M22 16 V16 A10 10 0 0 1 32 6 V16 Z"
          fill={accent}
          opacity="0.85"
        />
        <line x1="32" y1="6" x2="32" y2="17" stroke={stroke} strokeWidth="1.4" />
        <line x1="22" y1="17" x2="42" y2="17" stroke={stroke} strokeWidth="1.4" />
      </g>
    </svg>
  );
}

function DesktopMouseZoomSvg({ isLight }: { isLight: boolean }) {
  const stroke = isLight ? '#0D1A33' : '#DDDEE5';
  const accent = '#C9A15B';
  return (
    <svg viewBox="0 0 64 44" className="h-10 w-14 shrink-0" aria-hidden="true">
      <rect
        x="22"
        y="7"
        width="20"
        height="30"
        rx="10"
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
      />
      <line x1="22" y1="18" x2="42" y2="18" stroke={stroke} strokeWidth="1.3" opacity="0.6" />
      <rect
        x="30"
        y="11"
        width="4"
        height="7"
        rx="2"
        fill={accent}
        className="animate-tutorial-wheel"
      />
      <path
        d="M49 15 L52 12 L55 15 M49 29 L52 32 L55 29"
        fill="none"
        stroke={accent}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-tutorial-wheel"
      />
    </svg>
  );
}

function DesktopMousePanSvg({ isLight }: { isLight: boolean }) {
  const stroke = isLight ? '#0D1A33' : '#DDDEE5';
  const accent = '#C9A15B';
  return (
    <svg viewBox="0 0 64 44" className="h-10 w-14 shrink-0" aria-hidden="true">
      <g className="animate-tutorial-pan">
        <rect
          x="22"
          y="7"
          width="20"
          height="28"
          rx="10"
          fill="none"
          stroke={stroke}
          strokeWidth="1.6"
        />
        <path
          d="M32 7 A10 10 0 0 1 42 17 H32 Z"
          fill={accent}
          opacity="0.85"
        />
        <line x1="32" y1="7" x2="32" y2="18" stroke={stroke} strokeWidth="1.4" />
        <line x1="22" y1="18" x2="42" y2="18" stroke={stroke} strokeWidth="1.4" />
      </g>
    </svg>
  );
}

function MobileTouchRotateSvg({ isLight }: { isLight: boolean }) {
  const stroke = isLight ? '#0D1A33' : '#DDDEE5';
  const accent = '#C9A15B';
  return (
    <svg viewBox="0 0 56 44" className="h-9 w-12 shrink-0" aria-hidden="true">
      <path
        d="M10 16 C 20 9, 36 9, 46 16"
        fill="none"
        stroke={accent}
        strokeWidth="1.5"
        strokeDasharray="3 3"
        strokeLinecap="round"
        opacity="0.75"
      />
      <g className="animate-tutorial-glide">
        <circle
          cx="28"
          cy="17"
          r="5"
          fill={accent}
          opacity="0.3"
          className="animate-tutorial-pulse"
        />
        <path
          d="M28 15 V30 C28 33 25 35 23 35 H33 C36 35 37 32 37 29 V24 C37 22.5 35.5 22 34.5 23 V25 M34.5 23 V22 C34.5 20.5 32.5 20.5 32 22 V24 M32 22 V21 C32 19.5 30 19.5 29.5 21 V23 M28 15 C28 13.5 26 13.5 26 15 V26 L23.5 24 C22.5 23 21 24 22 25.5 L25.5 31"
          fill="none"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

function MobileTouchPinchSvg({ isLight }: { isLight: boolean }) {
  const stroke = isLight ? '#0D1A33' : '#DDDEE5';
  const accent = '#C9A15B';
  return (
    <svg viewBox="0 0 56 44" className="h-9 w-12 shrink-0" aria-hidden="true">
      <g className="animate-tutorial-pinch-a">
        <circle cx="21" cy="15" r="5" fill={accent} opacity="0.28" />
        <circle cx="21" cy="15" r="2.6" fill={accent} />
        <path
          d="M17 11 L13 7 M13 7 H17 M13 7 V11"
          fill="none"
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g className="animate-tutorial-pinch-b">
        <circle cx="35" cy="29" r="5" fill={accent} opacity="0.28" />
        <circle cx="35" cy="29" r="2.6" fill={accent} />
        <path
          d="M39 33 L43 37 M43 37 H39 M43 37 V33"
          fill="none"
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

function MobileTouchPanSvg({ isLight }: { isLight: boolean }) {
  const stroke = isLight ? '#0D1A33' : '#DDDEE5';
  const accent = '#C9A15B';
  return (
    <svg viewBox="0 0 56 44" className="h-9 w-12 shrink-0" aria-hidden="true">
      <g className="animate-tutorial-pan">
        <circle cx="22" cy="16" r="4" fill={accent} opacity="0.3" />
        <circle cx="34" cy="16" r="4" fill={accent} opacity="0.3" />
        <path
          d="M22 16 V32 M34 16 V32 M19 32 H37"
          fill="none"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="22" cy="16" r="2" fill={accent} />
        <circle cx="34" cy="16" r="2" fill={accent} />
      </g>
    </svg>
  );
}

/**
 * Animated navigation tutorial adapted to viewport:
 * - Desktop (`>= 768px`): mouse drag, scroll wheel zoom, right-click pan.
 * - Mobile (`< 768px`): 1-finger rotate, 2-finger pinch zoom, 2-finger pan.
 */
export function ViewerTutorial({ backdrop, onDismiss }: ViewerTutorialProps) {
  const isDesktop = useIsDesktop();
  const isLight = backdrop === 'light';
  const mode = isDesktop ? 'desktop' : 'mobile';

  return (
    <div
      data-testid="viewer-tutorial"
      data-tutorial-mode={mode}
      className="mt-3 flex justify-center animate-rise"
    >
      <div
        className={cx(
          'pointer-events-auto relative flex flex-col gap-2.5 rounded-xl border px-3.5 py-3 shadow-lg backdrop-blur-md sm:px-4',
          isLight
            ? 'border-ink-900/15 bg-paper/90 text-ink-950'
            : 'border-white/15 bg-ink-900/90 text-fog-100',
        )}
      >
        <div className="flex items-center justify-between gap-4">
          <p
            className={cx(
              'font-mono text-[10px] uppercase tracking-[0.08em]',
              isLight ? 'text-ink-700' : 'text-brass',
            )}
          >
            Cómo explorar el modelo 3D
          </p>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar guía"
            className={cx(
              '-mr-2 -my-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2',
              isLight
                ? 'text-ink-700 hover:bg-ink-900/8 focus-visible:outline-ink-700'
                : 'text-steel-400 hover:bg-white/10 hover:text-fog-100 focus-visible:outline-fog-100',
            )}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {isDesktop ? (
          <div
            data-testid="tutorial-desktop-mouse"
            className="grid grid-cols-3 gap-3 text-center"
          >
            <div className="flex flex-col items-center gap-1">
              <DesktopMouseRotateSvg isLight={isLight} />
              <span className="font-mono text-[10px] uppercase tracking-[0.05em]">
                Arrastra para rotar
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <DesktopMouseZoomSvg isLight={isLight} />
              <span className="font-mono text-[10px] uppercase tracking-[0.05em]">
                Rueda para acercar
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <DesktopMousePanSvg isLight={isLight} />
              <span className="font-mono text-[10px] uppercase tracking-[0.05em]">
                Clic derecho para mover
              </span>
            </div>
          </div>
        ) : (
          <div
            data-testid="tutorial-mobile-touch"
            className="grid grid-cols-3 gap-2 text-center"
          >
            <div className="flex flex-col items-center gap-1">
              <MobileTouchRotateSvg isLight={isLight} />
              <span className="font-mono text-[10px] uppercase tracking-[0.04em] leading-tight">
                Arrastra para rotar
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <MobileTouchPinchSvg isLight={isLight} />
              <span className="font-mono text-[10px] uppercase tracking-[0.04em] leading-tight">
                Pellizca para acercar
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <MobileTouchPanSvg isLight={isLight} />
              <span className="font-mono text-[10px] uppercase tracking-[0.04em] leading-tight">
                Dos dedos para mover
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
