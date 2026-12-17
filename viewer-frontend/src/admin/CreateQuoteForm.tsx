import { useRef, useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import type { ClientSummary, QuoteSummary } from '@sketchup-viewer/shared';
import { Button, Label, Panel, TextArea, TextInput } from '../components/ui';
import { useCreateClient } from '../hooks/useClients';
import { useCreateQuote } from '../hooks/useQuotes';
import { cx } from '../lib/cx';
import { fetchWithProgress, validateGlb } from '../lib/glbCrypto';
import { getGlbErrorMessage, type SelectedGlb } from '../lib/glbFiles';
import { GlbDropzone } from './components/GlbDropzone';

export interface CreateQuoteFormProps {
  clients: ClientSummary[];
  onCreated: (quote: QuoteSummary) => void;
  onCancel: () => void;
}

const EXPIRY_OPTIONS = [
  { hours: 24, label: '24 horas' },
  { hours: 48, label: '48 horas' },
  { hours: 168, label: '7 días' },
  { hours: 720, label: '30 días' },
] as const;

type ExpiryMode = 'preset' | 'custom';

async function resolveQuoteModelBuffer(selectedFile: SelectedGlb | null): Promise<ArrayBuffer> {
  if (selectedFile) {
    return selectedFile.buffer;
  }
  const buffer = await fetchWithProgress('/demo/CLOSETS.glb');
  const validation = validateGlb(buffer);
  if (!validation.ok) {
    throw new Error(getGlbErrorMessage(validation.reason));
  }
  return buffer;
}

function InlineNewClientBox({
  disabled,
  onCreated,
  onClose,
}: {
  disabled: boolean;
  onCreated: (client: ClientSummary) => void;
  onClose: () => void;
}) {
  const createClient = useCreateClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSaveClient() {
    if (!name.trim()) {
      setLocalError('Ingresa el nombre del nuevo cliente.');
      return;
    }
    setLocalError(null);
    try {
      const created = await createClient.mutateAsync({
        name: name.trim(),
        phone: phone.trim() || null,
        notes: notes.trim() || null,
      });
      onCreated(created);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'No se pudo guardar el cliente.');
    }
  }

  const busy = disabled || createClient.isPending;

  return (
    <div className="space-y-3 rounded-lg border border-ink-900/15 bg-fog-200/45 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-ink-800">
          Registrar nuevo cliente
        </p>
        <Button type="button" tone="light" variant="ghost" size="sm" onClick={onClose} disabled={busy}>
          Cerrar
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="inline-client-name" tone="light">
            Nombre del nuevo cliente
          </Label>
          <TextInput
            id="inline-client-name"
            tone="light"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Carlos Méndez"
            disabled={busy}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="inline-client-phone" tone="light">
            Teléfono (WhatsApp)
          </Label>
          <TextInput
            id="inline-client-phone"
            tone="light"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Ej. +58 414-555-0199"
            disabled={busy}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="inline-client-notes" tone="light">
          Notas del cliente (opcional)
        </Label>
        <TextInput
          id="inline-client-notes"
          tone="light"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Preferencias de madera o dirección"
          disabled={busy}
        />
      </div>

      {localError ? (
        <p role="alert" className="text-xs font-medium text-rust">
          {localError}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button
          type="button"
          tone="light"
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void handleSaveClient()}
        >
          {createClient.isPending ? 'Guardando...' : 'Guardar cliente'}
        </Button>
      </div>
    </div>
  );
}

function ClientPickerField({
  clients,
  skipRegister,
  selectedClientId,
  unregisteredName,
  disabled,
  onToggleSkipRegister,
  onSelectClientId,
  onChangeUnregisteredName,
  onOpenNewClient,
}: {
  clients: ClientSummary[];
  skipRegister: boolean;
  selectedClientId: string;
  unregisteredName: string;
  disabled: boolean;
  onToggleSkipRegister: (skip: boolean) => void;
  onSelectClientId: (id: string) => void;
  onChangeUnregisteredName: (name: string) => void;
  onOpenNewClient: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={skipRegister ? 'quote-client-name' : 'quote-client'} tone="light">
          {skipRegister ? 'Nombre del cliente' : 'Cliente'}
        </Label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-800 select-none">
          <input
            type="checkbox"
            checked={skipRegister}
            disabled={disabled}
            onChange={(e) => onToggleSkipRegister(e.target.checked)}
            className="size-3.5 accent-ink-950 cursor-pointer"
          />
          <span>No registrar cliente</span>
        </label>
      </div>

      {skipRegister ? (
        <div className="space-y-1">
          <TextInput
            id="quote-client-name"
            tone="light"
            required
            value={unregisteredName}
            onChange={(e) => onChangeUnregisteredName(e.target.value)}
            placeholder="Ej. María González"
            disabled={disabled}
          />
          <p className="text-[11px] text-ink-700">
            Solo se mostrará en el visor 3D. Si apruebas el presupuesto, podrás registrar sus datos completos.
          </p>
        </div>
      ) : clients.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-ink-900/20 bg-fog-200/40 px-3 py-2">
          <span className="text-xs text-ink-700">No hay clientes registrados.</span>
          <Button
            type="button"
            tone="light"
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={onOpenNewClient}
          >
            <UserPlus className="size-3.5" aria-hidden="true" />
            <span>+ Nuevo cliente</span>
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <select
            id="quote-client"
            value={selectedClientId}
            onChange={(e) => onSelectClientId(e.target.value)}
            disabled={disabled}
            className="w-full rounded-md border border-ink-900/15 bg-paper px-3 py-2 text-sm text-ink-950 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700"
          >
            <option value="">Selecciona un cliente...</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
                {client.phone ? ` · ${client.phone}` : ''}
              </option>
            ))}
          </select>
          <Button
            type="button"
            tone="light"
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={onOpenNewClient}
            className="shrink-0"
          >
            <UserPlus className="size-3.5" aria-hidden="true" />
            <span>+ Nuevo cliente</span>
          </Button>
        </div>
      )}
    </div>
  );
}

/** Formulario completo para crear un presupuesto 3D cifrado desde el taller. */
export function CreateQuoteForm({ clients, onCreated, onCancel }: CreateQuoteFormProps) {
  const createQuote = useCreateQuote();
  const submittingRef = useRef(false);

  const [skipRegister, setSkipRegister] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [unregisteredName, setUnregisteredName] = useState('');
  const [showInlineClient, setShowInlineClient] = useState(false);

  const [title, setTitle] = useState('');
  const [quoteRef, setQuoteRef] = useState('');
  const [notes, setNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [expiryMode, setExpiryMode] = useState<ExpiryMode>('preset');
  const [expiresInHours, setExpiresInHours] = useState<number>(48);
  const [customExpiry, setCustomExpiry] = useState('');
  const [selectedFile, setSelectedFile] = useState<SelectedGlb | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPreparingModel, setIsPreparingModel] = useState(false);

  const isSubmitting = isPreparingModel || createQuote.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || isSubmitting) {
      return;
    }

    if (skipRegister) {
      if (!unregisteredName.trim()) {
        setError('Ingresa el nombre del cliente.');
        return;
      }
    } else if (!selectedClientId) {
      setError('Selecciona un cliente registrado o crea uno nuevo.');
      return;
    }

    if (!title.trim()) {
      setError('Ingresa el título del proyecto.');
      return;
    }

    let customExpiresAt: number | undefined;
    if (expiryMode === 'custom') {
      const parsed = Date.parse(customExpiry);
      if (Number.isNaN(parsed) || parsed <= Date.now()) {
        setError('Selecciona una fecha y hora de vencimiento futura.');
        return;
      }
      customExpiresAt = parsed;
    }

    submittingRef.current = true;
    setError(null);

    try {
      setIsPreparingModel(true);
      const modelBuffer = await resolveQuoteModelBuffer(selectedFile);
      setIsPreparingModel(false);

      const created = await createQuote.mutateAsync({
        clientId: skipRegister ? null : selectedClientId,
        clientName: skipRegister ? unregisteredName.trim() : null,
        title,
        quoteRef: quoteRef.trim() || null,
        notes: notes.trim() || null,
        internalNotes: internalNotes.trim() || null,
        expiresAt: customExpiresAt,
        expiresInHours: customExpiresAt ? undefined : expiresInHours,
        modelBuffer,
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el presupuesto.');
    } finally {
      setIsPreparingModel(false);
      submittingRef.current = false;
    }
  }

  return (
    <Panel tone="light" className="p-5 sm:p-6">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="border-b border-ink-900/10 pb-3">
          <h2 className="font-display text-2xl tracking-tight text-ink-950">Nuevo presupuesto</h2>
          <p className="text-xs text-ink-700">
            Selecciona o registra un cliente y previsualiza el modelo 3D antes de cifrarlo.
          </p>
        </div>

        <ClientPickerField
          clients={clients}
          skipRegister={skipRegister}
          selectedClientId={selectedClientId}
          unregisteredName={unregisteredName}
          disabled={isSubmitting}
          onToggleSkipRegister={(skip) => {
            setSkipRegister(skip);
            if (skip) {
              setShowInlineClient(false);
            }
          }}
          onSelectClientId={setSelectedClientId}
          onChangeUnregisteredName={setUnregisteredName}
          onOpenNewClient={() => setShowInlineClient((open) => !open)}
        />

        {showInlineClient && !skipRegister ? (
          <InlineNewClientBox
            disabled={isSubmitting}
            onCreated={(created) => {
              setSelectedClientId(created.id);
              setShowInlineClient(false);
            }}
            onClose={() => setShowInlineClient(false)}
          />
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-title" tone="light">
              Título del proyecto
            </Label>
            <TextInput
              id="quote-title"
              tone="light"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Clóset Modular en Madera Oscura"
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quote-ref" tone="light">
              Referencia (opcional)
            </Label>
            <TextInput
              id="quote-ref"
              tone="light"
              value={quoteRef}
              onChange={(e) => setQuoteRef(e.target.value)}
              placeholder="Ej. LC-2026-041"
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label tone="light">Vigencia del enlace</Label>
          <div
            role="group"
            aria-label="Vigencia del enlace"
            className="flex flex-wrap rounded-lg border border-sky-500/70 bg-sky-400/75 p-0.5 sm:inline-flex"
          >
            {EXPIRY_OPTIONS.map((option) => {
              const active = expiryMode === 'preset' && expiresInHours === option.hours;
              return (
                <button
                  key={option.hours}
                  type="button"
                  aria-pressed={active}
                  disabled={isSubmitting}
                  onClick={() => {
                    setExpiryMode('preset');
                    setExpiresInHours(option.hours);
                  }}
                  className={cx(
                    'min-h-9 flex-1 rounded-md px-3 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700 sm:flex-initial',
                    active
                      ? 'bg-white text-ink-950 font-semibold shadow-xs ring-1 ring-sky-500/40'
                      : 'text-ink-800 hover:bg-white/45 hover:text-ink-950',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={expiryMode === 'custom'}
              disabled={isSubmitting}
              onClick={() => setExpiryMode('custom')}
              className={cx(
                'min-h-9 flex-1 rounded-md px-3 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700 sm:flex-initial',
                expiryMode === 'custom'
                  ? 'bg-white text-ink-950 font-semibold shadow-xs ring-1 ring-sky-500/40'
                  : 'text-ink-800 hover:bg-white/45 hover:text-ink-950',
              )}
            >
              Fecha
            </button>
          </div>
          {expiryMode === 'custom' ? (
            <TextInput
              aria-label="Fecha y hora de vencimiento"
              tone="light"
              type="datetime-local"
              value={customExpiry}
              onChange={(e) => setCustomExpiry(e.target.value)}
              disabled={isSubmitting}
              className="sm:max-w-xs"
            />
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-notes" tone="light">
              Notas para el cliente (opcional)
            </Label>
            <TextArea
              id="quote-notes"
              tone="light"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalles de acabado visibles en el visor 3D"
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quote-internal-notes" tone="light">
              Notas internas (solo taller)
            </Label>
            <TextArea
              id="quote-internal-notes"
              tone="light"
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Costos, observaciones o recordatorios privados"
              disabled={isSubmitting}
            />
          </div>
        </div>

        <GlbDropzone
          label="Modelo 3D (.glb)"
          helperText="Opcional: si no subes un archivo, se usará el modelo de ejemplo (CLOSETS.glb)."
          selectedFile={selectedFile}
          disabled={isSubmitting}
          onSelect={setSelectedFile}
          onError={setError}
        />

        {error ? (
          <p
            role="alert"
            className="rounded-md border border-rust/30 bg-rust/10 px-3 py-2 text-xs font-medium text-rust"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-ink-900/10 pt-3">
          <Button
            type="button"
            tone="light"
            variant="ghost"
            size="touch"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            tone="light"
            variant="primary"
            size="touch"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Creando...' : 'Crear presupuesto'}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
