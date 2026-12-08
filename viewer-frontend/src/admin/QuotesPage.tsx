import { useState } from 'react';
import { ExternalLink, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { QuoteStatus } from '@sketchup-viewer/shared';
import {
  Button,
  EmptyState,
  LinkStatusIndicator,
  PageHeader,
  Panel,
  Spinner,
  StatusBadge,
} from '../components/ui';
import { useClients } from '../hooks/useClients';
import { useQuotes } from '../hooks/useQuotes';
import { cx } from '../lib/cx';
import { CreateQuoteForm } from './CreateQuoteForm';

type StatusFilter = 'all' | QuoteStatus;

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'approved', label: 'Aprobados' },
  { value: 'rejected', label: 'Rechazados' },
];

export function QuotesPage() {
  const { data: quotes = [], isLoading } = useQuotes();
  const { data: clients = [] } = useClients();
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [isCreating, setIsCreating] = useState(false);

  const filtered = filter === 'all' ? quotes : quotes.filter((q) => q.status === filter);
  const existingClientNames = clients.map((client) => client.name);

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
              className="inline-flex rounded-md border border-ink-900/12 bg-fog-200/50 p-0.5"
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
                      'min-h-8 rounded px-3 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700',
                      active
                        ? 'bg-ink-950 text-fog-100'
                        : 'text-ink-700 hover:text-ink-950',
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

      {isCreating ? (
        <CreateQuoteForm
          existingClientNames={existingClientNames}
          onCreated={() => {
            setIsCreating(false);
            setFilter('all');
          }}
          onCancel={() => setIsCreating(false)}
        />
      ) : null}

      {isLoading ? (
        <div className="flex justify-center py-14">
          <Spinner label="Cargando presupuestos" tone="light" />
        </div>
      ) : quotes.length === 0 ? (
        isCreating ? null : (
          <EmptyState
            tone="light"
            title="Aún no hay presupuestos"
            description="Crea tu primer presupuesto para generar un enlace privado con vista previa 3D."
            action={
              <Button
                type="button"
                tone="light"
                variant="primary"
                size="touch"
                onClick={() => setIsCreating(true)}
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>Nuevo presupuesto</span>
              </Button>
            }
          />
        )
      ) : filtered.length === 0 ? (
        <EmptyState
          tone="light"
          title="Sin presupuestos en esta vista"
          description="Los presupuestos que coincidan con el estado seleccionado aparecerán aquí."
        />
      ) : (
        <Panel tone="light" className="divide-y divide-ink-900/10 overflow-hidden">
          {filtered.map((quote) => (
            <article
              key={quote.id}
              className="flex flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-medium text-ink-950">{quote.title}</h2>
                  {quote.quoteRef ? (
                    <span className="font-mono text-xs text-ink-700 tabular-nums">
                      {quote.quoteRef}
                    </span>
                  ) : null}
                </div>
                <p className="text-sm text-ink-700">{quote.clientName}</p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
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
              </div>
            </article>
          ))}
        </Panel>
      )}
    </div>
  );
}
