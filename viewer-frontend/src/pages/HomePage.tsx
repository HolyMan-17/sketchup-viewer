import { ArrowRight } from 'lucide-react';
import { ButtonLink, Wordmark } from '../components/ui';

export function HomePage() {
  return (
    <div className="min-h-[100dvh] bg-blueprint flex flex-col justify-between px-6 py-7 sm:px-10 sm:py-9">
      <header className="flex items-center justify-between">
        <Wordmark tone="dark" />
        <ButtonLink to="/sign-in" tone="dark" variant="secondary" size="sm">
          Acceso al taller
        </ButtonLink>
      </header>

      <main className="mx-auto w-full max-w-3xl py-14">
        <p
          className="animate-rise font-mono text-xs uppercase tracking-[0.1em] text-steel-400"
          style={{ '--delay': '0ms' } as React.CSSProperties}
        >
          TALLER PRIVADO DE CARPINTERÍA 3D
        </p>

        <h1
          className="animate-rise mt-4 font-display text-5xl leading-[1.03] tracking-tight text-fog-100 sm:text-7xl"
          style={{ '--delay': '80ms' } as React.CSSProperties}
        >
          Muebles, <em className="italic text-fog-200">visualizados</em> antes de fabricarlos.
        </h1>

        <p
          className="animate-rise mt-5 max-w-xl text-base leading-relaxed text-steel-400 sm:text-lg"
          style={{ '--delay': '160ms' } as React.CSSProperties}
        >
          Cada cliente recibe un enlace privado y cifrado para revisar sus muebles y acabados en
          3D interactivo desde WhatsApp o computadora.
        </p>

        <div
          className="animate-rise mt-8 flex flex-wrap items-center gap-3"
          style={{ '--delay': '240ms' } as React.CSSProperties}
        >
          <ButtonLink to="/sign-in" tone="dark" variant="primary" size="touch">
            Acceso al taller
            <ArrowRight className="size-4" aria-hidden="true" />
          </ButtonLink>
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 font-mono text-[11px] uppercase tracking-[0.06em] text-steel-500">
        <span>Vista privada para clientes</span>
        <span>3D cifrado en navegador</span>
      </footer>
    </div>
  );
}
