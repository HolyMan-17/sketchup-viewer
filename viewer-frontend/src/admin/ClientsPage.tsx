import { useRef, useState, type FormEvent } from 'react';
import { ExternalLink, History, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ClientSummary } from '@sketchup-viewer/shared';
import {
  Badge,
  Button,
  EmptyState,
  Label,
  Modal,
  PageHeader,
  Panel,
  Spinner,
  StatusBadge,
  TextArea,
  TextInput,
} from '../components/ui';
import {
  useClientDetail,
  useClients,
  useCreateClient,
  useDeleteClient,
  useUpdateClient,
} from '../hooks/useClients';
import { formatDate } from '../lib/format';

function ClientFormModal({
  initialClient,
  onClose,
}: {
  initialClient: ClientSummary | null;
  onClose: () => void;
}) {
  const createClient = useCreateClient();
  const updateClient = useUpdateClient();
  const submittingRef = useRef(false);
  const isEditing = Boolean(initialClient);

  const [name, setName] = useState(initialClient?.name ?? '');
  const [phone, setPhone] = useState(initialClient?.phone ?? '');
  const [notes, setNotes] = useState(initialClient?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const isBusy = createClient.isPending || updateClient.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || isBusy) {
      return;
    }
    if (!name.trim()) {
      setError('El nombre del cliente es obligatorio.');
      return;
    }
    submittingRef.current = true;
    setError(null);

    try {
      if (initialClient) {
        await updateClient.mutateAsync({
          id: initialClient.id,
          input: {
            name: name.trim(),
            phone: phone.trim() || null,
            notes: notes.trim() || null,
          },
        });
      } else {
        await createClient.mutateAsync({
          name: name.trim(),
          phone: phone.trim() || null,
          notes: notes.trim() || null,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cliente.');
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Modal
      open={true}
      title={isEditing ? 'Editar cliente' : 'Nuevo cliente'}
      subtitle="Información de contacto para compartir presupuestos 3D por WhatsApp."
      onClose={onClose}
      maxWidthClassName="max-w-lg"
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="client-form-name" tone="light">
            Nombre
          </Label>
          <TextInput
            id="client-form-name"
            tone="light"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Elena Vargas"
            disabled={isBusy}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-form-phone" tone="light">
            Teléfono (WhatsApp)
          </Label>
          <TextInput
            id="client-form-phone"
            tone="light"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Ej. +58 414-555-0199"
            disabled={isBusy}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-form-notes" tone="light">
            Notas (opcional)
          </Label>
          <TextArea
            id="client-form-notes"
            tone="light"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Preferencias de acabado o notas del proyecto"
            disabled={isBusy}
          />
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-md border border-rust/30 bg-rust/10 px-3 py-2 text-xs font-medium text-rust"
          >
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5 border-t border-ink-900/10 pt-3">
          <Button type="button" tone="light" variant="ghost" size="touch" onClick={onClose} disabled={isBusy}>
            Cancelar
          </Button>
          <Button type="submit" tone="light" variant="primary" size="touch" disabled={isBusy}>
            {isEditing ? 'Guardar cambios' : 'Crear cliente'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ClientHistoryModal({
  clientId,
  onClose,
}: {
  clientId: string;
  onClose: () => void;
}) {
  const { data: detail, isLoading, isError, error } = useClientDetail(clientId);

  return (
    <Modal
      open={true}
      title={detail ? `Historial · ${detail.name}` : 'Historial del cliente'}
      subtitle={detail?.phone ?? 'Sin teléfono registrado'}
      onClose={onClose}
      maxWidthClassName="max-w-2xl"
    >
      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner label="Cargando historial" tone="light" />
        </div>
      ) : isError ? (
        <p
          role="alert"
          className="rounded-md border border-rust/30 bg-rust/10 px-3.5 py-2.5 text-xs font-medium text-rust"
        >
          {error instanceof Error ? error.message : 'No se pudo cargar el historial del cliente.'}
        </p>
      ) : !detail || detail.quotes.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-700">
          Este cliente aún no tiene presupuestos registrados.
        </p>
      ) : (
        <div className="divide-y divide-ink-900/10 rounded-lg border border-ink-900/10 bg-fog-100/50">
          {detail.quotes.map((quote) => (
            <div
              key={quote.id}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-medium text-ink-950">{quote.title}</p>
                <p className="font-mono text-xs text-ink-700 tabular-nums">
                  {formatDate(quote.createdAt)}
                  {quote.quoteRef ? ` · ${quote.quoteRef}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={quote.status} surface="light" />
                {quote.shareToken ? (
                  <Link
                    to={`/v/${quote.shareToken}`}
                    className="inline-flex items-center gap-1 font-mono text-xs text-ink-800 underline decoration-ink-900/25 underline-offset-4"
                  >
                    <span>Ver 3D</span>
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

function ClientsListSection({
  isLoading,
  isError,
  errorMessage,
  totalCount,
  filtered,
  isDeleting,
  onCreate,
  onHistory,
  onEdit,
  onDelete,
}: {
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  totalCount: number;
  filtered: ClientSummary[];
  isDeleting: boolean;
  onCreate: () => void;
  onHistory: (id: string) => void;
  onEdit: (client: ClientSummary) => void;
  onDelete: (client: ClientSummary) => void;
}) {
  if (isLoading) {
    return (
      <div className="flex justify-center py-14">
        <Spinner label="Cargando clientes" tone="light" />
      </div>
    );
  }

  if (isError) {
    return (
      <p
        role="alert"
        className="rounded-md border border-rust/30 bg-rust/10 px-3.5 py-2.5 text-xs font-medium text-rust"
      >
        {errorMessage ?? 'No se pudieron cargar los clientes.'}
      </p>
    );
  }

  if (totalCount === 0) {
    return (
      <EmptyState
        tone="light"
        title="Aún no hay clientes"
        description="Registra tus clientes aquí para agilizar la creación de presupuestos y el envío por WhatsApp."
        action={
          <Button type="button" tone="light" variant="primary" size="touch" onClick={onCreate}>
            <Plus className="size-4" aria-hidden="true" />
            <span>Nuevo cliente</span>
          </Button>
        }
      />
    );
  }

  if (filtered.length === 0) {
    return (
      <EmptyState
        tone="light"
        title="Sin clientes que coincidan"
        description="Prueba con otro nombre o número de teléfono."
      />
    );
  }

  return (
    <Panel tone="light" className="divide-y divide-ink-900/10 overflow-hidden">
      {filtered.map((client) => (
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

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral" surface="light">
              {client.quoteCount} {client.quoteCount === 1 ? 'presupuesto' : 'presupuestos'}
            </Badge>

            <Button
              type="button"
              tone="light"
              variant="ghost"
              size="sm"
              onClick={() => onHistory(client.id)}
            >
              <History className="size-3.5" aria-hidden="true" />
              <span>Historial</span>
            </Button>

            <Button
              type="button"
              tone="light"
              variant="secondary"
              size="sm"
              onClick={() => onEdit(client)}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              <span>Editar</span>
            </Button>

            <Button
              type="button"
              tone="light"
              variant="ghost"
              size="sm"
              disabled={isDeleting}
              onClick={() => onDelete(client)}
            >
              <Trash2 className="size-3.5 text-rust" aria-hidden="true" />
              <span>Eliminar</span>
            </Button>
          </div>
        </article>
      ))}
    </Panel>
  );
}

export function ClientsPage() {
  const { data: clients = [], isLoading, isError, error } = useClients();
  const deleteClient = useDeleteClient();
  const deletingRef = useRef(false);

  const [search, setSearch] = useState('');
  const [formModalState, setFormModalState] = useState<
    { open: false } | { open: true; client: ClientSummary | null }
  >({ open: false });
  const [historyClientId, setHistoryClientId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const normalizedQuery = search.trim().toLowerCase();
  const filtered = clients.filter((client) => {
    if (!normalizedQuery) {
      return true;
    }
    return (
      client.name.toLowerCase().includes(normalizedQuery) ||
      (client.phone?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  });

  async function handleDelete(client: ClientSummary) {
    if (deletingRef.current || deleteClient.isPending) {
      return;
    }
    deletingRef.current = true;
    setActionError(null);
    try {
      await deleteClient.mutateAsync(client.id);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo eliminar el cliente.',
      );
    } finally {
      deletingRef.current = false;
    }
  }

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        title="Clientes"
        count={filtered.length}
        countLabel={filtered.length === 1 ? 'cliente' : 'clientes'}
        subtitle="Directorio de clientes e historial de presupuestos."
        actions={
          <Button
            type="button"
            tone="light"
            variant="primary"
            size="sm"
            onClick={() => setFormModalState({ open: true, client: null })}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Nuevo cliente</span>
          </Button>
        }
      />

      {clients.length > 0 ? (
        <div className="relative max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-steel-500"
            aria-hidden="true"
          />
          <TextInput
            aria-label="Buscar clientes"
            tone="light"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o teléfono..."
            className="pl-9"
          />
        </div>
      ) : null}

      {actionError ? (
        <p
          role="alert"
          className="rounded-md border border-rust/30 bg-rust/10 px-3.5 py-2.5 text-xs font-medium text-rust"
        >
          {actionError}
        </p>
      ) : null}

      <ClientsListSection
        isLoading={isLoading}
        isError={isError}
        errorMessage={error instanceof Error ? error.message : null}
        totalCount={clients.length}
        filtered={filtered}
        isDeleting={deleteClient.isPending}
        onCreate={() => setFormModalState({ open: true, client: null })}
        onHistory={setHistoryClientId}
        onEdit={(client) => setFormModalState({ open: true, client })}
        onDelete={(client) => void handleDelete(client)}
      />

      {formModalState.open ? (
        <ClientFormModal
          key={formModalState.client?.id ?? 'new-client'}
          initialClient={formModalState.client}
          onClose={() => setFormModalState({ open: false })}
        />
      ) : null}

      {historyClientId ? (
        <ClientHistoryModal
          clientId={historyClientId}
          onClose={() => setHistoryClientId(null)}
        />
      ) : null}
    </div>
  );
}
