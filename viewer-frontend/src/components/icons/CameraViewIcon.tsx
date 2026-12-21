import type { CameraViewPreset } from '../ModelViewer3D';

export function CameraViewIcon({
  view,
  className = 'size-4',
}: {
  view: CameraViewPreset;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {view === 'iso' && (
        <>
          <path d="M12 4L19 8L12 12L5 8Z" fill="currentColor" fillOpacity={0.2} />
          <path d="M5 8L12 12V20L5 16Z" fill="currentColor" fillOpacity={0.45} />
          <path d="M12 12L19 8V16L12 20Z" fill="currentColor" fillOpacity={0.12} />
          <path d="M12 4L19 8V16L12 20L5 16V8Z" />
          <path d="M5 8L12 12L19 8M12 12V20" />
        </>
      )}

      {view === 'front' && (
        <>
          <path d="M5 8L12 12V20L5 16Z" fill="currentColor" stroke="none" />
          <path d="M12 4L19 8V16L12 20L5 16V8Z" />
          <path d="M5 8L12 12L19 8M12 12V20" strokeOpacity={0.55} />
        </>
      )}

      {view === 'back' && (
        <>
          <path d="M12 4L19 8V16L12 12Z" fill="currentColor" stroke="none" />
          <path d="M12 4L19 8V16L12 20L5 16V8Z" />
          <path
            d="M5 8L12 12L19 8M12 12V20"
            strokeDasharray="2 2.2"
            strokeOpacity={0.45}
          />
          <path d="M12 4V12L5 16" strokeOpacity={0.35} />
        </>
      )}

      {view === 'left' && (
        <>
          <path d="M5 8L12 4V12L5 16Z" fill="currentColor" stroke="none" />
          <path d="M12 4L19 8V16L12 20L5 16V8Z" />
          <path
            d="M5 8L12 12L19 8M12 12V20"
            strokeDasharray="2 2.2"
            strokeOpacity={0.45}
          />
          <path d="M12 4V12L19 16" strokeOpacity={0.35} />
        </>
      )}

      {view === 'right' && (
        <>
          <path d="M12 12L19 8V16L12 20Z" fill="currentColor" stroke="none" />
          <path d="M12 4L19 8V16L12 20L5 16V8Z" />
          <path d="M5 8L12 12L19 8M12 12V20" strokeOpacity={0.55} />
        </>
      )}

      {view === 'top' && (
        <>
          <path d="M12 4L19 8L12 12L5 8Z" fill="currentColor" stroke="none" />
          <path d="M12 4L19 8V16L12 20L5 16V8Z" />
          <path d="M5 8L12 12L19 8M12 12V20" strokeOpacity={0.55} />
        </>
      )}
    </svg>
  );
}
