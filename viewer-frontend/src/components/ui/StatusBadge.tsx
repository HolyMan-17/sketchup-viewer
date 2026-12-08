import type { LinkState, QuoteStatus } from '@sketchup-viewer/shared';
import { cx } from '../../lib/cx';
import { Badge, type BadgeSurface, type BadgeTone } from './Badge';

const QUOTE_STATUS_META: Record<QuoteStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pendiente', tone: 'steel' },
  approved: { label: 'Aprobado', tone: 'sage' },
  rejected: { label: 'Rechazado', tone: 'rust' },
};

export interface StatusBadgeProps {
  status: QuoteStatus;
  surface?: BadgeSurface;
}

export function StatusBadge({ status, surface = 'light' }: StatusBadgeProps) {
  const meta = QUOTE_STATUS_META[status];
  return (
    <Badge tone={meta.tone} surface={surface}>
      {meta.label}
    </Badge>
  );
}

export interface LinkStatusIndicatorProps {
  state: LinkState;
}

const LINK_STATE_LABEL: Record<LinkState, string> = {
  active: 'ENLACE ACTIVO',
  expired: 'ENLACE VENCIDO',
  revoked: 'ENLACE REVOCADO',
};

/** Indicador inline sin píldora (`ENLACE ACTIVO` / `ENLACE VENCIDO` / `ENLACE REVOCADO`). */
export function LinkStatusIndicator({ state }: LinkStatusIndicatorProps) {
  const isLive = state === 'active';
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-ink-800">
      <span
        className={cx('size-2 rounded-full shrink-0', isLive ? 'bg-sage' : 'bg-rust')}
        aria-hidden="true"
      />
      <span>{LINK_STATE_LABEL[state]}</span>
    </span>
  );
}
