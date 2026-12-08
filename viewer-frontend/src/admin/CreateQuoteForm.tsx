import { useId, useRef, useState, type FormEvent } from 'react';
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

/** Formulario completo para crear un presupuesto 3D cifrado desde el taller. */
export function CreateQuoteForm({ clients, onCreated, onCancel }: CreateQuoteFormProps) {
  const createQuote = useCreateQuote();
  const datalistId = useId();
  const submittingRef = useRef(false);
  const selectedClientIdRef = useRef<string | undefined>(undefined);

  const [clientName, setClientName] = useState('');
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

  function handleClientInputChange(value: string) {
    setClientName(value);
    const matched = clients.find(
      (c) => c.name.trim().toLowerCase() === value.trim().toLowerCase(),
    );
    selectedClientIdRef.current = matched?.id;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || isSubmitting) {
      return;
    }
    if (!clientName.trim()) {
      setError('Ingresa el nombre del cliente.');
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
        clientId: selectedClientIdRef.current,
        clientName,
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
            Completa los datos esenciales y previsualiza el modelo 3D antes de cifrarlo.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="quote-client" tone="light">
                Cliente
              </Label>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowInlineClient((open) => !open)}
                className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] font-medium text-ink-800 underline decoration-ink-900/30 underline-offset-4 hover:text-ink-950"
              >
                <UserPlus className="size-3" aria-hidden="true" />
                <span>+ Nuevo cliente</span>
              </button>
            </div>
            <TextInput
              id="quote-client"
              tone="light"
              required
              list={clients.length > 0 ? datalistId : undefined}
              value={clientName}
              onChange={(e) => handleClientInputChange(e.target.value)}
              placeholder="Ej. María González"
              disabled={isSubmitting}
            />
            {clients.length > 0 ? (
              <datalist id={datalistId}>
                {clients.map((client) => (
                  <option key={client.id} value={client.name} />
                ))}
              </datalist>
            ) : null}
          </div>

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
        </div>

        {showInlineClient ? (
          <InlineNewClientBox
            disabled={isSubmitting}
            onCreated={(created) => {
              selectedClientIdRef.current = created.id;
              setClientName(created.name);
              setShowInlineClient(false);
            }}
            onClose={() => setShowInlineClient(false)}
          />
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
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

          <div className="space-y-1.5">
            <Label tone="light">Vigencia del enlace</Label>
            <div
              role="group"
              aria-label="Vigencia del enlace"
              className="flex flex-wrap rounded-md border border-ink-900/12 bg-fog-200/50 p-0.5"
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
                      'min-h-9 flex-1 rounded px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700',
                      active ? 'bg-ink-950 text-fog-100' : 'text-ink-700 hover:text-ink-950',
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
                  'min-h-9 flex-1 rounded px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700',
                  expiryMode === 'custom'
                    ? 'bg-ink-950 text-fog-100'
                    : 'text-ink-700 hover:text-ink-950',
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
              />
            ) : null}
          </div>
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
