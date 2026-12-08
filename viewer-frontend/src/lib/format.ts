const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WARNING_WINDOW_MS = 4 * HOUR_MS;

export type ExpiryTone = 'calm' | 'warning' | 'expired';

export interface FormattedExpiry {
  label: string;
  tone: ExpiryTone;
}

/** Formatea el tiempo restante de un enlace en etiqueta concisa y tono de urgencia. */
export function formatExpiry(expiresAt: number, now: number = Date.now()): FormattedExpiry {
  const remaining = expiresAt - now;
  if (remaining <= 0) {
    return { label: 'Vencido', tone: 'expired' };
  }

  const tone: ExpiryTone = remaining < WARNING_WINDOW_MS ? 'warning' : 'calm';

  if (remaining >= DAY_MS) {
    const days = Math.floor(remaining / DAY_MS);
    const hours = Math.floor((remaining % DAY_MS) / HOUR_MS);
    return { label: `Vence en ${days}d ${hours}h`, tone };
  }

  if (remaining >= HOUR_MS) {
    const hours = Math.floor(remaining / HOUR_MS);
    const minutes = Math.floor((remaining % HOUR_MS) / MINUTE_MS);
    return {
      label: `Vence en ${hours}h ${String(minutes).padStart(2, '0')}m`,
      tone,
    };
  }

  const minutes = Math.max(1, Math.floor(remaining / MINUTE_MS));
  return { label: `Vence en ${minutes}m`, tone };
}

const shortDateFormatter = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Formatea una marca de tiempo UTC (ms) en fecha corta legible en español. */
export function formatDate(ms: number): string {
  return shortDateFormatter.format(ms);
}
