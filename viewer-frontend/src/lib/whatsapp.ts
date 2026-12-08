import type { UnavailableReason } from '@sketchup-viewer/shared';
import { STUDIO_NAME } from './config';
import { formatDate } from './format';

export type ContactReason = UnavailableReason | 'not_found';

/** Elimina caracteres de formato de un teléfono y conserva dígitos para `wa.me/<digits>`. */
export function normalizeWhatsappPhone(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  const digits = phone.replace(/\D/g, '');
  return digits.length > 0 ? digits : null;
}

/** Construye una URL `wa.me` directa o con selector de contacto y mensaje codificado. */
export function buildWhatsappUrl(phone: string | null | undefined, message: string): string {
  const digits = normalizeWhatsappPhone(phone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export interface QuoteShareMessageInput {
  clientName: string;
  title: string;
  shareUrl: string;
  expiresAt: number;
}

/** Formatea el mensaje en español para compartir un enlace 3D por WhatsApp. */
export function buildQuoteShareMessage({
  clientName,
  title,
  shareUrl,
  expiresAt,
}: QuoteShareMessageInput): string {
  return (
    `Hola ${clientName}, aquí tienes la vista previa interactiva en 3D para "${title}" ` +
    `de ${STUDIO_NAME}: ${shareUrl} (disponible hasta el ${formatDate(expiresAt)}).`
  );
}

const CONTACT_REASON_LINES: Record<ContactReason, string> = {
  expired: 'mi enlace de vista previa 3D venció',
  revoked: 'mi enlace de vista previa 3D ya no está activo',
  rejected: 'quisiera retomar un presupuesto 3D cerrado',
  not_found: 'no pude abrir mi enlace de vista previa 3D',
};

/** Formatea el mensaje prellenado en español cuando el cliente escribe al taller. */
export function buildStudioContactMessage(reason: ContactReason): string {
  return `Hola ${STUDIO_NAME}, ${CONTACT_REASON_LINES[reason]}. ¿Podrían enviarme un nuevo enlace 3D?`;
}
