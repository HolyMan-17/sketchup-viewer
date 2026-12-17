import { useState } from 'react';
import { ExternalLink, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { QuoteStatus, QuoteSummary } from '@sketchup-viewer/shared';
import {
  Badge,
  Button,
  EmptyState,
  LinkStatusIndicator,
  PageHeader,
  Panel,
  Spinner,
  StatusBadge,
  TextInput,
} from '../components/ui';
import { useClients } from '../hooks/useClients';
import { useQuotes } from '../hooks/useQuotes';
import { cx } from '../lib/cx';
import { CreateQuoteForm } from './CreateQuoteForm';
import { QuoteDetailModal } from './components/QuoteDetailModal';

type StatusFilter = 'all' | QuoteStatus;

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'approved', label: 'Aprobados' },
  { value: 'rejected', label: 'Rechazados' },
];

function filterQuotes(quotes: QuoteSummary[], filter: StatusFilter, search: string): QuoteSummary[] {
  const normalizedQuery = search.trim().toLowerCase();
  return quotes.filter((quote) => {
    if (filter !== 'all' && quote.status !== filter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      quote.title.toLowerCase().includes(normalizedQuery) ||
      quote.clientName.toLowerCase().includes(normalizedQuery) ||
      (quote.quoteRef?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  });
}

function QuoteRow({
  quote,
  onManage,
}: {
  quote: QuoteSummary;
  onManage: (id: string) => void;
}) {
  return (
    <article className="flex flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-medium text-ink-950">{quote.title}</h2>
          {quote.quoteRef ? (
            <span className="font-mono text-xs text-ink-700 tabular-nums">{quote.quoteRef}</span>
          ) : null}
          {!quote.hasModel ? (
            <Badge tone="rust" surface="light">
              Modelo eliminado
            </Badge>
          ) : null}
        </div>
        <p className="text-sm text-ink-700">{quote.clientName}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={quote.status} surface="light" />
        <LinkStatusIndicator state={quote.linkState} />
        {quote.shareToken ? (
          <Link
            to={`/v/${quote.shareToken}`}
            className="inline-flex min-h-9 items-center gap-1 rounded px-2 font-mono text-xs text-ink-800 underline decoration-ink-900/25 underline-offset-4 hover:bg-ink-900/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700"
          >
            <span>/v/{quote.shareToken}</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </Link>
        ) : null}

        <Button
          type="button"
          tone="light"
          variant="secondary"
          size="sm"
          onClick={() => onManage(quote.id)}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          <span>Gestionar</span>
        </Button>
      </div>
    </article>
  );
}

function QuotesListSection({
  isLoading,
  isError,
  errorMessage,
  totalCount,
  filtered,
  isCreating,
  onStartCreate,
  onManage,
}: {
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  totalCount: number;
  filtered: QuoteSummary[];
  isCreating: boolean;
  onStartCreate: () => void;
  onManage: (id: string) => void;
}) {
  if (isLoading) {
    return (
      <div className="flex justify-center py-14">
        <Spinner label="Cargando presupuestos" tone="light" />
      </div>
    );
  }

  if (isError) {
    return (
      <p
        role="alert"
        className="rounded-md border border-rust/30 bg-rust/10 px-3.5 py-2.5 text-xs font-medium text-rust"
      >
        {errorMessage ?? 'No se pudieron cargar los presupuestos.'}
      </p>
    );
  }

  if (totalCount === 0) {
    if (isCreating) {
      return null;
    }
    return (
      <EmptyState
        tone="light"
        title="Aún no hay presupuestos"
        description="Crea tu primer presupuesto para generar un enlace privado con vista previa 3D."
        action={
          <Button type="button" tone="light" variant="primary" size="touch" onClick={onStartCreate}>
            <Plus className="size-4" aria-hidden="true" />
            <span>Nuevo presupuesto</span>
          </Button>
        }
      />
    );
  }

  if (filtered.length === 0) {
    return (
      <EmptyState
        tone="light"
        title="Sin presupuestos en esta vista"
        description="Los presupuestos que coincidan con el estado o búsqueda aparecerán aquí."
      />
    );
  }

  return (
    <Panel tone="light" className="divide-y divide-ink-900/10 overflow-hidden">
      {filtered.map((quote) => (
        <QuoteRow key={quote.id} quote={quote} onManage={onManage} />
      ))}
    </Panel>
  );
}

export function QuotesPage() {
  const { data: quotes = [], isLoading, isError, error } = useQuotes();
  const { data: clients = [] } = useClients();
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);

  const filtered = filterQuotes(quotes, filter, search);
  const selectedQuote = selectedQuoteId
    ? quotes.find((q) => q.id === selectedQuoteId) ?? null
    : null;
  const selectedClient = selectedQuote
    ? clients.find((c) => c.id === selectedQuote.clientId)
    : undefined;

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        title="Presupuestos"
        count={filtered.length}
        countLabel={filtered.length === 1 ? 'presupuesto' : 'presupuestos'}
        subtitle="Vistas previas 3D, estado del enlace e historial de aprobación."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Filtrar presupuestos por estado"
              className="inline-flex rounded-lg border border-sky-500/70 bg-sky-400/75 p-0.5"
            >
              {FILTERS.map((item) => {
                const active = filter === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(item.value)}
                    className={cx(
                      'min-h-8 rounded-md px-3 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700',
                      active
                        ? 'bg-white text-ink-950 font-semibold shadow-xs ring-1 ring-sky-500/40'
                        : 'text-ink-800 hover:bg-white/45 hover:text-ink-950',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <Button
              type="button"
              tone="light"
              variant={isCreating ? 'ghost' : 'primary'}
              size="sm"
              onClick={() => setIsCreating((open) => !open)}
            >
              {!isCreating ? <Plus className="size-3.5" aria-hidden="true" /> : null}
              <span>{isCreating ? 'Cerrar' : 'Nuevo presupuesto'}</span>
            </Button>
          </div>
        }
      />

      {quotes.length > 0 ? (
        <div className="relative max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-steel-500"
            aria-hidden="true"
          />
          <TextInput
            aria-label="Buscar presupuestos"
            tone="light"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por proyecto, cliente o referencia..."
            className="pl-9"
          />
        </div>
      ) : null}

      {isCreating ? (
        <CreateQuoteForm
          clients={clients}
          onCreated={() => {
            setIsCreating(false);
            setFilter('all');
          }}
          onCancel={() => setIsCreating(false)}
        />
      ) : null}

      <QuotesListSection
        isLoading={isLoading}
        isError={isError}
        errorMessage={error instanceof Error ? error.message : null}
        totalCount={quotes.length}
        filtered={filtered}
        isCreating={isCreating}
        onStartCreate={() => setIsCreating(true)}
        onManage={setSelectedQuoteId}
      />

      {selectedQuote ? (
        <QuoteDetailModal
          key={selectedQuote.id}
          quote={selectedQuote}
          client={selectedClient}
          onClose={() => setSelectedQuoteId(null)}
        />
      ) : null}
    </div>
  );
}
