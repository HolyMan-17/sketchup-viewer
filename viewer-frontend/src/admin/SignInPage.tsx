import { ArrowRight } from 'lucide-react';
import { ButtonLink, Panel, Wordmark } from '../components/ui';

export function SignInPage() {
  return (
    <div className="min-h-[100dvh] bg-blueprint flex flex-col justify-between p-5 sm:p-8">
      <header>
        <Wordmark tone="dark" />
      </header>

      <main className="mx-auto w-full max-w-md py-10">
        <Panel tone="dark" className="p-6 sm:p-8 animate-rise">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-brass">
            Modo Prototipo
          </p>
          <h1 className="mt-2 font-display text-3xl tracking-tight text-fog-100">
            Espacio del Taller
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-steel-400">
            Modo prototipo — el inicio de sesión está desactivado; los datos se guardan en este
            navegador.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink to="/admin/quotes" tone="dark" variant="primary" size="touch">
              Entrar a Presupuestos
              <ArrowRight className="size-4" aria-hidden="true" />
            </ButtonLink>
            <ButtonLink to="/" tone="dark" variant="ghost" size="touch">
              Volver
            </ButtonLink>
          </div>
        </Panel>
      </main>

      <footer className="font-mono text-[11px] uppercase tracking-[0.06em] text-steel-500">
        Almacenamiento local del navegador
      </footer>
    </div>
  );
}
