import { useNow } from '../../hooks/useNow';
import { formatExpiry, type ExpiryTone } from '../../lib/format';
import { Badge, type BadgeSurface, type BadgeTone } from './Badge';

const EXPIRY_TONE_MAP: Record<ExpiryTone, BadgeTone> = {
  calm: 'steel',
  warning: 'brass',
  expired: 'rust',
};

export interface ExpiryPillProps {
  expiresAt: number;
  surface?: BadgeSurface;
  className?: string;
}

export function ExpiryPill({ expiresAt, surface = 'dark', className }: ExpiryPillProps) {
  const now = useNow(30_000);
  const { label, tone } = formatExpiry(expiresAt, now);

  return (
    <Badge tone={EXPIRY_TONE_MAP[tone]} surface={surface} className={className}>
      {label}
    </Badge>
  );
}
