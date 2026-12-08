import type { QuoteStatus } from './constants';

export type LinkState = 'active' | 'expired' | 'revoked';

export type UnavailableReason = 'expired' | 'revoked' | 'rejected';

export interface ClientSummary {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
  quoteCount: number;
}

export interface QuoteSummary {
  id: string;
  clientId: string | null;
  clientName: string;
  title: string;
  quoteRef: string | null;
  notes: string | null;
  internalNotes: string | null;
  status: QuoteStatus;
  createdAt: number;
  updatedAt: number;
  hasModel: boolean;
  shareToken: string;
  expiresAt: number;
  linkState: LinkState;
}
