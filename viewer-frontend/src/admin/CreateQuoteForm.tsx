import { useId, useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from 'react';
import { Upload, X } from 'lucide-react';
import type { QuoteSummary } from '@sketchup-viewer/shared';
import { Button, Label, Panel, TextArea, TextInput } from '../components/ui';
import { useCreateQuote } from '../hooks/useQuotes';
import { cx } from '../lib/cx';
import { fetchWithProgress, validateGlb, type GlbValidationResult } from '../lib/glbCrypto';

export interface CreateQuoteFormProps {
  existingClientNames: string[];
  onCreated: (quote: QuoteSummary) => void;
  onCancel: () => void;
}

interface SelectedGlb {
  name: string;
  buffer: ArrayBuffer;
  isLargeMobileWarning: boolean;
}

const EXPIRY_OPTIONS = [
  { hours: 24, label: '24 horas' },
  { hours: 168, label: '7 días' },
  { hours: 720, label: '30 días' },
] as const;

type GlbInvalidReason = Extract<GlbValidationResult, { ok: false }>['reason'];

function getGlbErrorMessage(reason: GlbInvalidReason): string {
  switch (reason) {
    case 'empty':
      return 'El archivo seleccionado está vacío.';
    case 'too_large':
      return 'El archivo supera el límite máximo de 50 MB.';
    case 'not_glb':
      return 'El archivo seleccionado no es un modelo .glb válido.';
  }
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function readFileBytes(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo seleccionado.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo.'));
    reader.readAsArrayBuffer(file);
  });
}

async function resolveQuoteModelBuffer(
  selectedFile: SelectedGlb | null,
  pendingFile: File | null,
): Promise<ArrayBuffer> {
  if (selectedFile) {
    return selectedFile.buffer;
  }
  const buffer = pendingFile
    ? await readFileBytes(pendingFile)
    : await fetchWithProgress('/demo/CLOSETS.glb');
  const validation = validateGlb(buffer);
  if (!validation.ok) {
    throw new Error(getGlbErrorMessage(validation.reason));
  }
  return buffer;
}

function ExpirySelector({
  value,
  disabled,
  onChange,
}: {
  value: number;
  disabled: boolean;
  onChange: (hours: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label tone="light">Vigencia del enlace</Label>
      <div
        role="group"
        aria-label="Vigencia del enlace"
        className="inline-flex w-full rounded-md border border-ink-900/12 bg-fog-200/50 p-0.5 sm:w-auto"
      >
        {EXPIRY_OPTIONS.map((option) => {
          const active = value === option.hours;
          return (
            <button
              key={option.hours}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(option.hours)}
              className={cx(
                'min-h-9 flex-1 rounded px-3 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700 sm:flex-initial',
                active ? 'bg-ink-950 text-fog-100' : 'text-ink-700 hover:text-ink-950',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GlbFileField({
  inputRef,
  selectedFile,
  disabled,
  onFileChange,
  onClear,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  selectedFile: SelectedGlb | null;
  disabled: boolean;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="quote-model" tone="light">
        Modelo 3D (.glb)
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-ink-900/15 bg-paper px-3 text-xs font-medium text-ink-950 transition-colors hover:bg-fog-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700"
        >
          <Upload className="size-3.5 text-ink-700" aria-hidden="true" />
          <span>{selectedFile ? 'Cambiar archivo .glb' : 'Subir archivo .glb'}</span>
        </button>
        <input
          ref={inputRef}
          id="quote-model"
          type="file"
          accept=".glb"
          onChange={onFileChange}
          disabled={disabled}
          className="sr-only"
        />

        {selectedFile ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-ink-900/10 bg-fog-200/60 px-2.5 py-1.5 font-mono text-xs text-ink-900">
            <span className="max-w-44 truncate">{selectedFile.name}</span>
            <span className="text-ink-600 tabular-nums">
              ({formatFileSize(selectedFile.buffer.byteLength)})
            </span>
            <button
              type="button"
              onClick={onClear}
              disabled={disabled}
              aria-label="Quitar archivo"
              className="ml-0.5 rounded p-0.5 text-ink-700 hover:bg-ink-900/10 hover:text-ink-950 cursor-pointer"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </span>
        ) : null}
      </div>

      {selectedFile?.isLargeMobileWarning ? (
        <p className="text-xs text-ink-700">
          Archivo grande ({formatFileSize(selectedFile.buffer.byteLength)}): puede tardar un poco
          más en abrir en teléfonos móviles.
        </p>
      ) : !selectedFile ? (
        <p className="text-xs text-ink-700">
          Opcional: si no subes un archivo, se usará el modelo de ejemplo (CLOSETS.glb).
        </p>
      ) : null}
    </div>
  );
}

/** Formulario rápido para crear un presupuesto 3D cifrado desde el taller. */
export function CreateQuoteForm({
  existingClientNames,
  onCreated,
  onCancel,
}: CreateQuoteFormProps) {
  const createQuote = useCreateQuote();
  const datalistId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submittingRef = useRef(false);

  const [clientName, setClientName] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [expiresInHours, setExpiresInHours] = useState<number>(168);
  const [selectedFile, setSelectedFile] = useState<SelectedGlb | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPreparingModel, setIsPreparingModel] = useState(false);

  const isSubmitting = isPreparingModel || createQuote.isPending;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    try {
      const buffer = await readFileBytes(file);
      const validation = validateGlb(buffer);
      if (!validation.ok) {
        setSelectedFile(null);
        setError(getGlbErrorMessage(validation.reason));
        event.target.value = '';
        return;
      }

      setError(null);
      setSelectedFile({
        name: file.name,
        buffer,
        isLargeMobileWarning: validation.isLargeMobileWarning,
      });
    } catch {
      setSelectedFile(null);
      setError('No se pudo leer el archivo .glb seleccionado.');
      event.target.value = '';
    }
  }

  function handleClearFile() {
    setSelectedFile(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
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

    submittingRef.current = true;
    setError(null);

    try {
      setIsPreparingModel(true);
      const modelBuffer = await resolveQuoteModelBuffer(
        selectedFile,
        fileInputRef.current?.files?.[0] ?? null,
      );
      setIsPreparingModel(false);

      const created = await createQuote.mutateAsync({
        clientName,
        title,
        notes: notes.trim() || null,
        expiresInHours,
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
            Completa los datos esenciales para generar el enlace privado en 3D.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-client" tone="light">
              Cliente
            </Label>
            <TextInput
              id="quote-client"
              tone="light"
              required
              list={existingClientNames.length > 0 ? datalistId : undefined}
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Ej. María González"
              disabled={isSubmitting}
            />
            {existingClientNames.length > 0 ? (
              <datalist id={datalistId}>
                {existingClientNames.map((name) => (
                  <option key={name} value={name} />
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
            placeholder="Detalles de acabado o descripción visible en el visor 3D"
            disabled={isSubmitting}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <ExpirySelector
            value={expiresInHours}
            disabled={isSubmitting}
            onChange={setExpiresInHours}
          />
          <GlbFileField
            inputRef={fileInputRef}
            selectedFile={selectedFile}
            disabled={isSubmitting}
            onFileChange={handleFileChange}
            onClear={handleClearFile}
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
