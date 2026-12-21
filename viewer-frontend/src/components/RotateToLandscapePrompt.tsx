import type { StudioBackdrop } from './ModelViewer3D';

interface RotateToLandscapePromptProps {
  backdrop: StudioBackdrop;
  onSkip: () => void;
}

export function RotateToLandscapePrompt({
  backdrop,
  onSkip,
}: RotateToLandscapePromptProps) {
  const isLight = backdrop === 'light';

  return (
    <div
      data-testid="rotate-landscape-prompt"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotate-landscape-title"
      aria-describedby="rotate-landscape-desc"
      className={`fixed inset-0 z-40 flex items-center justify-center p-5 backdrop-blur-md animate-rise ${
        isLight ? 'bg-[#F8F9FB]/90 text-ink-950' : 'bg-[#29353C]/92 text-sky-100'
      }`}
    >
      <div
        className={`w-full max-w-[330px] rounded-3xl border px-6 py-7 text-center shadow-[0_24px_60px_-20px_rgba(41,53,60,0.35)] ${
          isLight
            ? 'border-sky-400/90 bg-white/95'
            : 'border-steel-500/40 bg-[#33424E]/95'
        }`}
      >
        <p
          className={`font-mono text-[11px] font-medium uppercase tracking-[0.14em] ${
            isLight ? 'text-ink-700' : 'text-sky-500'
          }`}
        >
          Mejor experiencia 3D
        </p>

        {/* Big unmistakable portrait -> landscape animated phone */}
        <div
          className="mx-auto my-4 flex h-[176px] w-[176px] items-center justify-center"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 200 200"
            className="h-full w-full overflow-visible"
            fill="none"
          >
            {/* Subtle dashed target landscape outline */}
            <rect
              x="28"
              y="60"
              width="144"
              height="80"
              rx="16"
              stroke={isLight ? '#AAC7D8' : '#768A96'}
              strokeWidth="2"
              strokeDasharray="6 6"
              opacity="0.55"
            />

            {/* Curved gold rotation arrow (top-left arc showing counterclockwise 90deg turn) */}
            <g className="animate-phone-rotate-arc">
              <path
                d="M 70 24 A 78 78 0 0 0 24 76"
                stroke="#E09F3E"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M 16 64 L 24 80 L 37 68"
                stroke="#E09F3E"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 130 176 A 78 78 0 0 0 176 124"
                stroke="#E09F3E"
                strokeWidth="4.5"
                strokeLinecap="round"
                opacity="0.7"
              />
              <path
                d="M 184 136 L 176 120 L 163 132"
                stroke="#E09F3E"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.7"
              />
            </g>

            {/* Animated phone rotating from portrait (0deg) to landscape (-90deg) */}
            <g className="animate-phone-rotate">
              {/* Outer phone body */}
              <rect
                x="60"
                y="28"
                width="80"
                height="144"
                rx="16"
                fill={isLight ? '#29353C' : '#F6F8FA'}
                stroke={isLight ? '#44576D' : '#AAC7D8'}
                strokeWidth="3"
              />
              {/* Inner screen */}
              <rect
                x="67"
                y="40"
                width="66"
                height="118"
                rx="9"
                fill={isLight ? '#F6F8FA' : '#29353C'}
              />
              {/* Top speaker pill */}
              <rect
                x="88"
                y="33"
                width="24"
                height="3.5"
                rx="1.75"
                fill={isLight ? '#768A96' : '#5B6E7D'}
              />
              {/* Mini 3D isometric cube inside screen */}
              <g
                stroke={isLight ? '#44576D' : '#DFEBF6'}
                strokeWidth="2.2"
                strokeLinejoin="round"
              >
                <polygon
                  points="100,74 120,85 100,96 80,85"
                  fill={isLight ? '#DFEBF6' : '#44576D'}
                />
                <polygon
                  points="80,85 100,96 100,119 80,108"
                  fill={isLight ? '#AAC7D8' : '#33424E'}
                />
                <polygon
                  points="120,85 100,96 100,119 120,108"
                  fill={isLight ? '#768A96' : '#5B6E7D'}
                />
              </g>
              {/* Bottom home indicator */}
              <rect
                x="88"
                y="163"
                width="24"
                height="3.5"
                rx="1.75"
                fill={isLight ? '#768A96' : '#5B6E7D'}
              />
            </g>
          </svg>
        </div>

        <h2
          id="rotate-landscape-title"
          className="font-display text-[30px] leading-tight tracking-[-0.01em]"
        >
          Gira tu teléfono
        </h2>

        <p
          id="rotate-landscape-desc"
          className={`mt-2 text-sm leading-relaxed ${
            isLight ? 'text-ink-700' : 'text-sky-400/90'
          }`}
        >
          Pon la pantalla en horizontal para ver el modelo 3D con mayor amplitud y comodidad.
        </p>

        <button
          type="button"
          onClick={onSkip}
          className={`mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
            isLight
              ? 'border-sky-400 bg-sky-200/70 text-ink-900 hover:bg-sky-400/60 active:bg-sky-400'
              : 'border-steel-500/50 bg-[#29353C]/80 text-sky-100 hover:bg-[#29353C]'
          }`}
        >
          Continuar en vertical
        </button>
      </div>
    </div>
  );
}
