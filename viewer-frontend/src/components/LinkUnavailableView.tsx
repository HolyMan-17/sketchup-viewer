import { MessageCircle } from 'lucide-react';
import type { UnavailableReason } from '@sketchup-viewer/shared';
import { STUDIO_WHATSAPP_PHONE } from '../lib/config';
import { buildStudioContactMessage, buildWhatsappUrl } from '../lib/whatsapp';
import { buttonClassName, Panel, Wordmark } from './ui';

export type LinkUnavailableKind = UnavailableReason | 'not_found';

const COPY_BY_REASON: Record<LinkUnavailableKind, { title: string; body: string }> = {
  expired: {
    title: 'Esta vista previa ha vencido.',
    body: 'Por seguridad y control de agenda del taller, los enlaces 3D privados tienen vigencia limitada. Escríbenos para reactivar tu vista previa de inmediato.',
  },
  revoked: {
    title: 'Este enlace ya no está activo.',
    body: 'El taller cerró este enlace o lo reemplazó por una versión más reciente. Contáctanos para solicitar el enlace actualizado.',
  },
  rejected: {
    title: 'Este presupuesto fue cerrado.',
    body: 'El modelo 3D asociado a este presupuesto fue retirado. Escríbenos si deseas retomarlo o solicitar una nueva propuesta.',
  },
  not_found: {
    title: 'No encontramos este enlace.',
    body: 'Verifica el enlace recibido en tu mensaje o solicita una nueva invitación al taller.',
  },
};

export interface LinkUnavailableViewProps {
  reason: LinkUnavailableKind;
}

export function LinkUnavailableView({ reason }: LinkUnavailableViewProps) {
  const copy = COPY_BY_REASON[reason];
  const whatsappUrl = buildWhatsappUrl(
    STUDIO_WHATSAPP_PHONE,
    buildStudioContactMessage(reason),
  );

  return (
    <div className="min-h-[100dvh] bg-blueprint flex flex-col justify-between p-5 sm:p-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header>
        <Wordmark tone="dark" />
      </header>

      <main className="mx-auto w-full max-w-lg py-10">
        <Panel tone="dark" className="p-6 sm:p-8 animate-rise">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-steel-400">
            Vista previa no disponible
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl tracking-tight text-fog-100">
            {copy.title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-steel-400">{copy.body}</p>

          <div className="mt-6">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClassName({ variant: 'secondary', size: 'touch', tone: 'dark' })}
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Escribir al taller por WhatsApp
            </a>
          </div>
        </Panel>
      </main>

      <footer className="font-mono text-[11px] uppercase tracking-[0.06em] text-steel-500">
        Vista privada para clientes
      </footer>
    </div>
  );
}
