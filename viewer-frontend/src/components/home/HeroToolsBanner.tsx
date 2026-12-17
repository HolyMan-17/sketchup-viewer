import { useEffect, useRef, useState } from 'react';
import studioLogo from '../../assets/logo.png';
import { mountHeroToolsRuntime } from '../three/heroToolsRuntime';
import { Spinner } from '../ui';

function WorkshopFallbackEmblem() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
      <img
        src={studioLogo}
        alt=""
        aria-hidden="true"
        width={64}
        height={64}
        className="h-16 w-16 object-contain opacity-90"
      />
      <div>
        <p className="font-display text-2xl tracking-tight text-ink-950">
          Banco de carpintería
        </p>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-700">
          Piezas, ensambles y acabados preparados con precisión de taller antes de fabricar.
        </p>
      </div>
    </div>
  );
}

/**
 * White-studio 3D welcome showcase displaying the optimized woodworking bench & tools
 * with mobile-first GPU budgeting, zero viewer HUD clutter, and WebGL-safe fallback.
 */
export function HeroToolsBanner() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) {
      return;
    }

    try {
      const runtime = mountHeroToolsRuntime(container, {
        onReady: () => setReady(true),
        onError: () => setFailed(true),
      });
      return () => {
        runtime.dispose();
      };
    } catch {
      setFailed(true);
      return;
    }
  }, []);

  return (
    <section
      aria-label="Exhibición 3D del banco de carpintería"
      className="relative overflow-hidden rounded-xl border border-sky-500/80 bg-white shadow-[0_24px_56px_-24px_rgb(41_53_60/0.18)]"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-3 z-10 h-3 w-3 border-t border-l border-ink-950/20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-3 right-3 z-10 h-3 w-3 border-t border-r border-ink-950/20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-3 z-10 h-3 w-3 border-b border-l border-ink-950/20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 right-3 z-10 h-3 w-3 border-b border-r border-ink-950/20"
      />

      <div className="relative h-[280px] w-full sm:h-[360px] lg:h-[460px]">
        <div ref={hostRef} className="h-full w-full" />

        {!ready && !failed && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3">
            <Spinner label="Cargando banco de taller 3D" tone="light" />
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-700">
              Cargando banco de taller 3D...
            </span>
          </div>
        )}

        {failed && (
          <div className="absolute inset-0">
            <WorkshopFallbackEmblem />
          </div>
        )}
      </div>
    </section>
  );
}
