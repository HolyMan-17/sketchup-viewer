// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildQuoteShareMessage,
  buildStudioContactMessage,
  buildWhatsappUrl,
  normalizeWhatsappPhone,
} from './whatsapp';

describe('whatsapp utilities', () => {
  it('normalizes phone strings to digits and returns null for empty inputs', () => {
    expect(normalizeWhatsappPhone('+58 414-666-703')).toBe('58414666703');
    expect(normalizeWhatsappPhone('+58414666703')).toBe('58414666703');
    expect(normalizeWhatsappPhone('   ')).toBeNull();
    expect(normalizeWhatsappPhone(null)).toBeNull();
    expect(normalizeWhatsappPhone(undefined)).toBeNull();
  });

  it('builds wa.me URLs with digits when present and fallback contact picker when null', () => {
    expect(buildWhatsappUrl('+58414666703', 'Hola taller')).toBe(
      'https://wa.me/58414666703?text=Hola%20taller',
    );
    expect(buildWhatsappUrl(null, 'Hola taller')).toBe('https://wa.me/?text=Hola%20taller');
  });

  it('formats quote share message in Spanish with client name, title, share URL, and expiry', () => {
    const expiresAt = 1_750_000_000_000;
    const message = buildQuoteShareMessage({
      clientName: 'Elena Vargas',
      title: 'Clóset Modular en Madera Oscura',
      shareUrl: 'https://quotes.example.com/v/demo-active',
      expiresAt,
    });

    expect(message).toContain('Elena Vargas');
    expect(message).toContain('Clóset Modular en Madera Oscura');
    expect(message).toContain('https://quotes.example.com/v/demo-active');
    expect(message).toContain('2025');
  });

  it('formats Spanish studio contact message per unavailable reason', () => {
    const msg = buildStudioContactMessage('expired');
    expect(msg).toContain('Luis Carballo - Carpinteria');
    expect(msg.toLowerCase()).toContain('venció');
  });
});
