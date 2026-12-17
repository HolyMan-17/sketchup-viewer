import { ArrowRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import { HeroToolsBanner } from '../components/home/HeroToolsBanner';
import { ButtonLink, Wordmark } from '../components/ui';

export function HomePage() {
  return (
    <div className="relative min-h-[100dvh] overflow-x-clip bg-blueprint flex flex-col justify-between px-5 py-6 sm:px-10 sm:py-8">
      {/* Frosted architectural atmospheric wash over #E6E6E6 plaster canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 74% 38%, rgb(223 235 246 / 0.95), transparent 58%), radial-gradient(circle at 18% 85%, rgb(170 199 216 / 0.25), transparent 56%)',
        }}
      />

      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center">
        <Wordmark tone="light" />
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-8 py-8 lg:grid-cols-12 lg:gap-10 lg:py-10">
        <div className="order-1 lg:col-span-5">
          <div
            className="animate-rise inline-flex items-center gap-2.5"
            style={{ '--delay': '0ms' } as CSSProperties}
          >
            <span className="h-px w-6 bg-ink-800" aria-hidden="true" />
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-800">
              Taller privado de carpintería 3D
            </p>
          </div>

          <h1
            className="animate-rise mt-4 font-display text-[2.75rem] leading-[1.02] tracking-tight text-ink-950 sm:text-6xl xl:text-[4rem]"
            style={{ '--delay': '80ms' } as CSSProperties}
          >
            Muebles, <em className="italic text-ink-800">visualizados</em> antes de fabricarlos.
          </h1>

          <p
            className="animate-rise mt-5 max-w-lg text-base leading-relaxed text-ink-800 sm:text-lg"
            style={{ '--delay': '160ms' } as CSSProperties}
          >
            Cada cliente recibe un enlace privado y cifrado para revisar sus muebles y acabados
            en 3D interactivo desde WhatsApp o computadora.
          </p>

          <div
            className="animate-rise mt-8 flex items-center"
            style={{ '--delay': '240ms' } as CSSProperties}
          >
            <ButtonLink to="/sign-in" tone="light" variant="primary" size="lg">
              Acceso al taller
              <ArrowRight className="size-5" aria-hidden="true" />
            </ButtonLink>
          </div>
        </div>

        <div
          className="animate-rise order-2 lg:col-span-7"
          style={{ '--delay': '140ms' } as CSSProperties}
        >
          <HeroToolsBanner />
        </div>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-7xl items-center border-t border-sky-500/70 pt-4 font-mono text-[11px] uppercase tracking-[0.06em] text-ink-700">
        <span>Vista privada para clientes</span>
      </footer>
    </div>
  );
}
