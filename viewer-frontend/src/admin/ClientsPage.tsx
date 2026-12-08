import { Badge, EmptyState, PageHeader, Panel, Spinner } from '../components/ui';
import { useClients } from '../hooks/useClients';

export function ClientsPage() {
  const { data: clients = [], isLoading } = useClients();

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        title="Clientes"
        count={clients.length}
        countLabel={clients.length === 1 ? 'cliente' : 'clientes'}
        subtitle="Directorio de clientes e historial de presupuestos."
      />

      {isLoading ? (
        <div className="flex justify-center py-14">
          <Spinner label="Cargando clientes" tone="light" />
        </div>
      ) : clients.length === 0 ? (
        <EmptyState
          tone="light"
          title="Aún no hay clientes"
          description="Los clientes creados para presupuestos 3D aparecerán en este directorio."
        />
      ) : (
        <Panel tone="light" className="divide-y divide-ink-900/10 overflow-hidden">
          {clients.map((client) => (
            <article
              key={client.id}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-baseline gap-3">
                  <h2 className="font-medium text-ink-950">{client.name}</h2>
                  <span className="font-mono text-xs text-ink-700 tabular-nums">
                    {client.phone ?? 'Sin teléfono'}
                  </span>
                </div>
                {client.notes ? (
                  <p className="line-clamp-1 text-sm text-ink-700">{client.notes}</p>
                ) : null}
              </div>

              <div className="shrink-0">
                <Badge tone="neutral" surface="light">
                  {client.quoteCount} {client.quoteCount === 1 ? 'presupuesto' : 'presupuestos'}
                </Badge>
              </div>
            </article>
          ))}
        </Panel>
      )}
    </div>
  );
}
