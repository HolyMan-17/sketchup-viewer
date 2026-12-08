import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { AlertTriangle, Upload, X } from 'lucide-react';
import { ModelViewer3D } from '../../components/ModelViewer3D';
import { Label } from '../../components/ui';
import { cx } from '../../lib/cx';
import { validateGlb } from '../../lib/glbCrypto';
import {
  formatFileSize,
  getGlbErrorMessage,
  readFileBytes,
  type SelectedGlb,
} from '../../lib/glbFiles';

export interface GlbDropzoneProps {
  label: string;
  helperText?: string;
  selectedFile: SelectedGlb | null;
  disabled?: boolean;
  showPreview?: boolean;
  onSelect: (file: SelectedGlb | null) => void;
  onError: (message: string | null) => void;
}

/** Shared drag-and-drop .glb uploader with magic-byte check, >20 MiB warning, and optional live 3D preview. */
export function GlbDropzone({
  label,
  helperText,
  selectedFile,
  disabled = false,
  showPreview = true,
  onSelect,
  onError,
}: GlbDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  async function processFile(file: File | null) {
    if (!file) {
      onSelect(null);
      return;
    }

    try {
      const buffer = await readFileBytes(file);
      const validation = validateGlb(buffer);
      if (!validation.ok) {
        onSelect(null);
        onError(getGlbErrorMessage(validation.reason));
        if (inputRef.current) {
          inputRef.current.value = '';
        }
        return;
      }

      onError(null);
      onSelect({
        name: file.name,
        buffer,
        isLargeMobileWarning: validation.isLargeMobileWarning,
      });
    } catch {
      onSelect(null);
      onError('No se pudo leer el archivo .glb seleccionado.');
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    void processFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) {
      return;
    }
    const file = event.dataTransfer.files?.[0] ?? null;
    void processFile(file);
  }

  function handleClear() {
    onSelect(null);
    onError(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId} tone="light">
        {label}
      </Label>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cx(
          'flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3.5 py-3 transition-colors',
          isDragging
            ? 'border-ink-950 bg-fog-200/80'
            : 'border-ink-900/20 bg-paper/80',
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-ink-900/15 bg-paper px-3 text-xs font-medium text-ink-950 transition-colors hover:bg-fog-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700"
          >
            <Upload className="size-3.5 text-ink-700" aria-hidden="true" />
            <span>{selectedFile ? 'Cambiar archivo .glb' : 'Subir o arrastrar .glb'}</span>
          </button>

          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept=".glb"
            onChange={handleChange}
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
                onClick={handleClear}
                disabled={disabled}
                aria-label="Quitar archivo"
                className="ml-0.5 rounded p-0.5 text-ink-700 hover:bg-ink-900/10 hover:text-ink-950 cursor-pointer"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          ) : null}
        </div>
      </div>

      {selectedFile?.isLargeMobileWarning ? (
        <p className="flex items-start gap-2 rounded-md border border-brass/50 bg-brass/15 px-3 py-2 text-xs text-ink-950">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-brass" aria-hidden="true" />
          <span>
            Archivo grande ({formatFileSize(selectedFile.buffer.byteLength)}): puede tardar un poco
            más en abrir con datos móviles.
          </span>
        </p>
      ) : !selectedFile && helperText ? (
        <p className="text-xs text-ink-700">{helperText}</p>
      ) : null}

      {showPreview && selectedFile ? (
        <div className="overflow-hidden rounded-lg border border-ink-900/15 bg-[#F8F9FB]">
          <div className="flex items-center justify-between border-b border-ink-900/10 bg-paper/90 px-3 py-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-700">
              Vista previa 3D local
            </span>
            <span className="font-mono text-[10px] text-ink-600 tabular-nums">
              {formatFileSize(selectedFile.buffer.byteLength)}
            </span>
          </div>
          <div className="h-56 w-full">
            <ModelViewer3D buffer={selectedFile.buffer} backdrop="light" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
