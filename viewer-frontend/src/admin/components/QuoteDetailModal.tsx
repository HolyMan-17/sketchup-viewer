import { useRef, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  ApproveQuoteInput,
  ClientSummary,
  QuoteSummary,
  UpdateQuoteInput,
} from '@sketchup-viewer/shared';
import {
  Badge,
  Button,
  Label,
  LinkStatusIndicator,
  Modal,
  StatusBadge,
  TextArea,
  TextInput,
} from '../../components/ui';
import {
  useApproveQuote,
  useDeleteQuote,
  useExtendLink,
  useRejectQuote,
  useReplaceModel,
  useRevokeLink,
  useUpdateQuote,
} from '../../hooks/useQuotes';
import { cx } from '../../lib/cx';
import { formatDate } from '../../lib/format';
import type { SelectedGlb } from '../../lib/glbFiles';
import { buildQuoteShareMessage, buildWhatsappUrl } from '../../lib/whatsapp';
import { GlbDropzone } from './GlbDropzone';

export interface QuoteDetailModalProps {
  quote: QuoteSummary;
  client: ClientSummary | undefined;
  onClose: () => void;
}

const EXTEND_PRESETS = [
  { hours: 24, label: '+24h' },
  { hours: 48, label: '+48h' },
  { hours: 168, label: '+7d' },
  { hours: 720, label: '+30d' },
] as const;

function QuoteShareSection({
  quote,
  clientPhone,
  onError,
}: {
  quote: QuoteSummary;
  clientPhone: string | null | undefined;
  onError: (msg: string | null) => void;
}) {
  const [copied, setCopied] = useState(false);
  const sharePath = `/v/${quote.shareToken}`;
  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${sharePath}` : sharePath;
  const whatsappUrl = buildWhatsappUrl(
    clientPhone,
    buildQuoteShareMessage({
      clientName: quote.clientName,
      title: quote.title,
      shareUrl,
      expiresAt: quote.expiresAt,
    }),
  );

  async function handleCopyUrl() {
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onError('No se pudo copiar el enlace al portapapeles.');
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-ink-900/12 bg-fog-100/70 p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <StatusBadge status={quote.status} surface="light" />
        <LinkStatusIndicator state={quote.linkState} />
        {quote.clientId === null ? (
          <Badge tone="neutral" surface="light">
            Cliente sin registrar
          </Badge>
        ) : null}
        {quote.status === 'approved' && quote.hasModel ? (
          <Badge tone="sage" surface="light">
            <ShieldCheck className="size-3" aria-hidden="true" />
            <span>Modelo conservado</span>
          </Badge>
        ) : !quote.hasModel ? (
          <Badge tone="rust" surface="light">
            Modelo eliminado
          </Badge>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-700">
        <span className="font-mono break-all text-ink-900">{shareUrl}</span>
        <span className="font-mono tabular-nums">Vigencia: {formatDate(quote.expiresAt)}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          tone="light"
          variant="secondary"
          size="sm"
          onClick={() => void handleCopyUrl()}
        >
          {copied ? (
            <Check className="size-3.5 text-sage" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
          <span>{copied ? 'Enlace copiado' : 'Copiar enlace'}</span>
        </Button>

        {quote.status !== 'rejected' && quote.hasModel ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink-800 px-3 text-xs font-medium text-white transition-colors hover:bg-ink-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700"
          >
            <MessageCircle className="size-3.5" aria-hidden="true" />
            <span>Enviar por WhatsApp</span>
          </a>
        ) : null}

        <Link
          to={sharePath}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-ink-900/15 px-3 text-xs font-medium text-ink-900 transition-colors hover:bg-ink-900/6"
        >
          <span>Abrir visor 3D</span>
          <ExternalLink className="size-3" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function QuoteMetadataForm({
  initialQuote,
  disabled,
  onSave,
}: {
  initialQuote: QuoteSummary;
  disabled: boolean;
  onSave: (input: UpdateQuoteInput) => Promise<void>;
}) {
  const submittingRef = useRef(false);
  const [title, setTitle] = useState(initialQuote.title);
  const [quoteRef, setQuoteRef] = useState(initialQuote.quoteRef ?? '');
  const [notes, setNotes] = useState(initialQuote.notes ?? '');
  const [internalNotes, setInternalNotes] = useState(initialQuote.internalNotes ?? '');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || disabled) {
      return;
    }
    submittingRef.current = true;
    try {
      await onSave({
        title: title.trim(),
        quoteRef: quoteRef.trim() || null,
        notes: notes.trim() || null,
        internalNotes: internalNotes.trim() || null,
      });
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 border-t border-ink-900/10 pt-4">
      <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-ink-700">
        Datos del presupuesto
      </h3>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="edit-quote-title" tone="light">
            Título del proyecto
          </Label>
          <TextInput
            id="edit-quote-title"
            tone="light"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="edit-quote-ref" tone="light">
            Referencia
          </Label>
          <TextInput
            id="edit-quote-ref"
            tone="light"
            value={quoteRef}
            onChange={(e) => setQuoteRef(e.target.value)}
            placeholder="Ej. LC-2026-041"
            disabled={disabled}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="edit-quote-notes" tone="light">
            Notas para el cliente
          </Label>
          <TextArea
            id="edit-quote-notes"
            tone="light"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="edit-quote-internal" tone="light">
            Notas internas (solo taller)
          </Label>
          <TextArea
            id="edit-quote-internal"
            tone="light"
            rows={2}
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" tone="light" variant="secondary" size="sm" disabled={disabled}>
          Guardar cambios
        </Button>
      </div>
    </form>
  );
}

function QuoteLinkSection({
  quote,
  disabled,
  onExtend,
  onRevoke,
}: {
  quote: QuoteSummary;
  disabled: boolean;
  onExtend: (expiresAt: number) => boolean;
  onRevoke: () => void;
}) {
  const [extendHours, setExtendHours] = useState<number>(48);
  const [customExpiry, setCustomExpiry] = useState('');
  const canExtend = !disabled && quote.status !== 'rejected' && quote.hasModel;

  function handleExtendClick() {
    if (customExpiry) {
      const parsed = Date.parse(customExpiry);
      if (onExtend(parsed)) {
        setCustomExpiry('');
      }
      return;
    }
    onExtend(Date.now() + extendHours * 60 * 60 * 1000);
  }

  return (
    <section className="space-y-3 border-t border-ink-900/10 pt-4">
      <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-ink-700">
        Control del enlace
      </h3>
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Duración para extender enlace"
          className="inline-flex rounded-lg border border-sky-500/70 bg-sky-400/75 p-0.5"
        >
          {EXTEND_PRESETS.map((preset) => (
            <button
              key={preset.hours}
              type="button"
              disabled={!canExtend}
              onClick={() => {
                setExtendHours(preset.hours);
                setCustomExpiry('');
              }}
              className={cx(
                'min-h-8 rounded-md px-2.5 text-xs font-medium cursor-pointer transition-colors',
                !customExpiry && extendHours === preset.hours
                  ? 'bg-white text-ink-950 font-semibold shadow-xs ring-1 ring-sky-500/40'
                  : 'text-ink-800 hover:bg-white/45 hover:text-ink-950',
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <TextInput
          aria-label="Nueva fecha personalizada"
          tone="light"
          type="datetime-local"
          value={customExpiry}
          onChange={(e) => setCustomExpiry(e.target.value)}
          disabled={!canExtend}
          className="w-auto min-w-44 py-1.5 text-xs"
        />

        <Button
          type="button"
          tone="light"
          variant="secondary"
          size="sm"
          disabled={!canExtend}
          onClick={handleExtendClick}
        >
          Extender / reabrir
        </Button>

        {quote.linkState === 'active' ? (
          <Button
            type="button"
            tone="light"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={onRevoke}
          >
            <XCircle className="size-3.5 text-rust" aria-hidden="true" />
            <span>Revocar enlace</span>
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function ApproveRegistrationForm({
  initialClientName,
  disabled,
  onSubmit,
  onCancel,
}: {
  initialClientName: string;
  disabled: boolean;
  onSubmit: (input: ApproveQuoteInput) => Promise<void>;
  onCancel: () => void;
}) {
  const submittingRef = useRef(false);
  const [name, setName] = useState(initialClientName);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || disabled) {
      return;
    }
    if (!name.trim()) {
      setLocalError('El nombre del cliente es obligatorio.');
      return;
    }
    submittingRef.current = true;
    setLocalError(null);
    try {
      await onSubmit({
        client: {
          name: name.trim(),
          phone: phone.trim() || null,
          notes: notes.trim() || null,
        },
      });
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleFormSubmit}
      className="space-y-3 rounded-lg border border-ink-900/15 bg-fog-200/45 p-4"
    >
      <div>
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-ink-900">
          Registrar cliente para aprobar
        </p>
        <p className="mt-0.5 text-xs text-ink-700">
          Completa los datos de contacto para guardar este cliente en el directorio y aprobar el presupuesto.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="approve-client-name" tone="light">
            Nombre del cliente
          </Label>
          <TextInput
            id="approve-client-name"
            tone="light"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="approve-client-phone" tone="light">
            Teléfono (WhatsApp)
          </Label>
          <TextInput
            id="approve-client-phone"
            tone="light"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Ej. +58 414-555-0199"
            disabled={disabled}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="approve-client-notes" tone="light">
          Notas del cliente (opcional)
        </Label>
        <TextInput
          id="approve-client-notes"
          tone="light"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Dirección, preferencias o acuerdos de entrega"
          disabled={disabled}
        />
      </div>

      {localError ? (
        <p role="alert" className="text-xs font-medium text-rust">
          {localError}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" tone="light" variant="ghost" size="sm" onClick={onCancel} disabled={disabled}>
          Cancelar
        </Button>
        <Button type="submit" tone="light" variant="primary" size="sm" disabled={disabled}>
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          <span>Registrar y aprobar</span>
        </Button>
      </div>
    </form>
  );
}

function QuoteDecisionSection({
  quote,
  disabled,
  onApprove,
  onReject,
  onDelete,
}: {
  quote: QuoteSummary;
  disabled: boolean;
  onApprove: (input?: ApproveQuoteInput) => Promise<boolean>;
  onReject: () => void;
  onDelete: () => void;
}) {
  const [confirmReject, setConfirmReject] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showRegisterToApprove, setShowRegisterToApprove] = useState(false);

  function handleApproveClick() {
    setConfirmReject(false);
    setConfirmDelete(false);
    if (quote.clientId === null) {
      setShowRegisterToApprove(true);
      return;
    }
    void onApprove();
  }

  return (
    <section className="space-y-3 border-t border-ink-900/10 pt-4">
      <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-ink-700">
        Decisión del presupuesto
      </h3>

      {showRegisterToApprove && quote.clientId === null && quote.status !== 'approved' ? (
        <ApproveRegistrationForm
          initialClientName={quote.clientName}
          disabled={disabled}
          onSubmit={async (input) => {
            const ok = await onApprove(input);
            if (ok) {
              setShowRegisterToApprove(false);
            }
          }}
          onCancel={() => setShowRegisterToApprove(false)}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-2.5">
          {quote.status !== 'approved' && quote.hasModel ? (
            <Button
              type="button"
              tone="light"
              variant="primary"
              size="touch"
              disabled={disabled}
              onClick={handleApproveClick}
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              <span>Aprobar presupuesto</span>
            </Button>
          ) : null}

          {quote.status !== 'rejected' ? (
            confirmReject ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rust/40 bg-rust/10 px-3 py-2">
                <span className="text-xs text-ink-950">
                  ¿Confirmas rechazar? Se eliminará el archivo 3D y se revocará el enlace.
                </span>
                <Button
                  type="button"
                  tone="light"
                  variant="danger"
                  size="sm"
                  disabled={disabled}
                  onClick={() => {
                    setConfirmReject(false);
                    onReject();
                  }}
                >
                  Confirmar rechazo
                </Button>
                <Button
                  type="button"
                  tone="light"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => setConfirmReject(false)}
                >
                  Cancelar
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                tone="light"
                variant="danger"
                size="touch"
                disabled={disabled}
                onClick={() => setConfirmReject(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                <span>Rechazar presupuesto</span>
              </Button>
            )
          ) : confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rust/40 bg-rust/10 px-3 py-2">
              <span className="text-xs text-ink-950">
                ¿Eliminar este presupuesto rechazado definitivamente? También podrás eliminar el
                cliente si no tiene otros presupuestos.
              </span>
              <Button
                type="button"
                tone="light"
                variant="danger"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  setConfirmDelete(false);
                  onDelete();
                }}
              >
                Confirmar eliminación
              </Button>
              <Button
                type="button"
                tone="light"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => setConfirmDelete(false)}
              >
                Cancelar
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              tone="light"
              variant="danger"
              size="touch"
              disabled={disabled}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span>Eliminar presupuesto</span>
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

export function QuoteDetailModal({ quote, client, onClose }: QuoteDetailModalProps) {
  const updateQuote = useUpdateQuote();
  const replaceModel = useReplaceModel();
  const extendLink = useExtendLink();
  const revokeLink = useRevokeLink();
  const approveQuote = useApproveQuote();
  const rejectQuote = useRejectQuote();
  const deleteQuote = useDeleteQuote();

  const [replacementFile, setReplacementFile] = useState<SelectedGlb | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isBusy =
    updateQuote.isPending ||
    replaceModel.isPending ||
    extendLink.isPending ||
    revokeLink.isPending ||
    approveQuote.isPending ||
    rejectQuote.isPending ||
    deleteQuote.isPending;

  async function runAction(
    action: () => Promise<unknown>,
    successMessage: string,
    fallbackErr: string,
  ): Promise<boolean> {
    setError(null);
    setFeedback(null);
    try {
      await action();
      setFeedback(successMessage);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackErr);
      return false;
    }
  }

  async function handleSaveMetadata(input: UpdateQuoteInput) {
    if (!input.title) {
      setError('El título del proyecto es obligatorio.');
      return;
    }
    await runAction(
      () => updateQuote.mutateAsync({ id: quote.id, input }),
      'Cambios guardados.',
      'No se pudieron guardar los cambios.',
    );
  }

  async function handleReplaceModel() {
    if (!replacementFile) {
      return;
    }
    await runAction(
      async () => {
        await replaceModel.mutateAsync({ id: quote.id, modelBuffer: replacementFile.buffer });
        setReplacementFile(null);
      },
      'Modelo 3D actualizado manteniendo el mismo enlace.',
      'No se pudo reemplazar el modelo 3D.',
    );
  }

  function handleExtendLink(expiresAt: number): boolean {
    if (Number.isNaN(expiresAt) || expiresAt <= Date.now()) {
      setError('La fecha personalizada debe ser futura.');
      return false;
    }
    void runAction(
      () => extendLink.mutateAsync({ id: quote.id, expiresAt }),
      'Enlace extendido y activo nuevamente.',
      'No se pudo extender el enlace.',
    );
    return true;
  }

  async function handleDeleteQuote() {
    setError(null);
    setFeedback(null);
    try {
      await deleteQuote.mutateAsync(quote.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el presupuesto.');
    }
  }

  const isRejected = quote.status === 'rejected';

  return (
    <Modal
      open={true}
      title={quote.title}
      subtitle={`${quote.clientName}${quote.quoteRef ? ` · ${quote.quoteRef}` : ''}`}
      onClose={onClose}
      maxWidthClassName="max-w-3xl"
    >
      <div className="space-y-6">
        <QuoteShareSection quote={quote} clientPhone={client?.phone} onError={setError} />

        {feedback ? (
          <p
            role="status"
            className="rounded-md border border-sage/40 bg-sage/15 px-3 py-2 text-xs font-medium text-ink-950"
          >
            {feedback}
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-md border border-rust/30 bg-rust/10 px-3 py-2 text-xs font-medium text-rust"
          >
            {error}
          </p>
        ) : null}

        <QuoteMetadataForm initialQuote={quote} disabled={isBusy} onSave={handleSaveMetadata} />

        <section className="space-y-3 border-t border-ink-900/10 pt-4">
          <GlbDropzone
            label="Reemplazar modelo 3D (.glb)"
            helperText={
              isRejected
                ? 'No se puede reemplazar el modelo en un presupuesto rechazado.'
                : 'Al subir una nueva revisión se conserva el mismo enlace del cliente.'
            }
            selectedFile={replacementFile}
            disabled={isBusy || isRejected}
            onSelect={setReplacementFile}
            onError={setError}
          />
          {replacementFile ? (
            <div className="flex justify-end">
              <Button
                type="button"
                tone="light"
                variant="primary"
                size="sm"
                disabled={isBusy || isRejected}
                onClick={() => void handleReplaceModel()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Subir nuevo modelo</span>
              </Button>
            </div>
          ) : null}
        </section>

        <QuoteLinkSection
          quote={quote}
          disabled={isBusy}
          onExtend={handleExtendLink}
          onRevoke={() =>
            void runAction(
              () => revokeLink.mutateAsync(quote.id),
              'Enlace revocado.',
              'No se pudo revocar el enlace.',
            )
          }
        />

        <QuoteDecisionSection
          quote={quote}
          disabled={isBusy}
          onApprove={(input) =>
            runAction(
              () => approveQuote.mutateAsync({ id: quote.id, input }),
              'Presupuesto aprobado. El modelo 3D se conservará indefinidamente.',
              'No se pudo aprobar el presupuesto.',
            )
          }
          onReject={() =>
            void runAction(
              () => rejectQuote.mutateAsync(quote.id),
              'Presupuesto rechazado y enlace revocado.',
              'No se pudo rechazar el presupuesto.',
            )
          }
          onDelete={() => void handleDeleteQuote()}
        />
      </div>
    </Modal>
  );
}
