import { Pointer } from 'lucide-react';

export interface TutorialIllustrationProps {
  step: 'rotate' | 'pan' | 'zoom' | 'views' | 'modules';
  device: 'desktop' | 'mobile';
  isLight: boolean;
}

interface Palette {
  stroke: string;
  accent: string;
  faceTop: string;
  faceLeft: string;
  faceRight: string;
  mouseFill: string;
}

function getPalette(isLight: boolean): Palette {
  return {
    stroke: isLight ? '#29353C' : '#F6F8FA',
    accent: isLight ? '#44576D' : '#AAC7D8',
    faceTop: isLight ? '#DFEBF6' : '#AAC7D8',
    faceLeft: isLight ? '#AAC7D8' : '#768A96',
    faceRight: isLight ? '#768A96' : '#44576D',
    mouseFill: isLight ? '#FFFFFF' : '#29353C',
  };
}

/** Small isometric cabinet representing the woodwork piece inside each scene. */
function IsometricCabinet({
  cx,
  cy,
  scale = 1,
  palette,
}: {
  cx: number;
  cy: number;
  scale?: number;
  palette: Palette;
}) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`}>
      <path
        d="M0 -11 L14 -4 L0 3 L-14 -4 Z"
        fill={palette.faceTop}
        stroke={palette.stroke}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M-14 -4 L0 3 L0 17 L-14 10 Z"
        fill={palette.faceLeft}
        stroke={palette.stroke}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M0 3 L14 -4 L14 10 L0 17 Z"
        fill={palette.faceRight}
        stroke={palette.stroke}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Subtle cabinet door seam */}
      <line
        x1="-7"
        y1="-0.5"
        x2="-7"
        y2="13.5"
        stroke={palette.stroke}
        strokeWidth="0.9"
        opacity="0.5"
      />
    </g>
  );
}

/** Clean rounded desktop mouse centered at (cx, cy) with optional left/right highlight. */
function DesktopMouse({
  cx,
  cy,
  palette,
  highlight,
}: {
  cx: number;
  cy: number;
  palette: Palette;
  highlight: 'left' | 'right' | 'none';
}) {
  const x = cx - 14;
  const y = cy - 22;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width="28"
        height="44"
        rx="14"
        fill={palette.mouseFill}
        stroke={palette.stroke}
        strokeWidth="1.6"
      />
      {highlight === 'left' ? (
        <path
          d={`M${x + 0.8} ${y + 17} V${y + 14} A13.2 13.2 0 0 1 ${cx} ${y + 0.8} V${y + 17} Z`}
          fill={palette.accent}
          opacity="0.9"
        />
      ) : null}
      {highlight === 'right' ? (
        <path
          d={`M${cx} ${y + 0.8} A13.2 13.2 0 0 1 ${x + 27.2} ${y + 14} V${y + 17} H${cx} Z`}
          fill={palette.accent}
          opacity="0.9"
        />
      ) : null}
      {/* Vertical and horizontal button dividers */}
      <line x1={cx} y1={y} x2={cx} y2={y + 17} stroke={palette.stroke} strokeWidth="1.3" />
      <line
        x1={x}
        y1={y + 17}
        x2={x + 28}
        y2={y + 17}
        stroke={palette.stroke}
        strokeWidth="1.3"
      />
      {/* Wheel slot */}
      <rect
        x={cx - 2.2}
        y={y + 5.5}
        width="4.4"
        height="9"
        rx="2.2"
        fill={palette.mouseFill}
        stroke={palette.stroke}
        strokeWidth="1.1"
      />
    </g>
  );
}

function TouchDot({
  cx,
  cy,
  palette,
}: {
  cx: number;
  cy: number;
  palette: Palette;
}) {
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r="7"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.4"
        className="animate-tut-ripple"
      />
      <circle cx={cx} cy={cy} r="5.5" fill={palette.accent} opacity="0.28" />
      <circle cx={cx} cy={cy} r="2.8" fill={palette.accent} />
    </g>
  );
}

function DesktopRotateScene({ palette }: { palette: Palette }) {
  return (
    <>
      <IsometricCabinet cx={60} cy={17} scale={0.9} palette={palette} />
      <path
        d="M28 24 C 42 32, 78 32, 92 24"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.6"
        strokeDasharray="4 4"
        strokeLinecap="round"
        className="animate-tut-arc-flow"
      />
      <g className="animate-tut-glide">
        <DesktopMouse cx={60} cy={55} palette={palette} highlight="left" />
      </g>
    </>
  );
}

function DesktopPanScene({ palette }: { palette: Palette }) {
  return (
    <>
      {/* Static side chevrons indicating horizontal pan space */}
      <path
        d="M17 34 L12 39 L17 44 M103 34 L108 39 L103 44"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.75"
      />
      <g className="animate-tut-pan">
        <IsometricCabinet cx={60} cy={17} scale={0.85} palette={palette} />
        <DesktopMouse cx={60} cy={55} palette={palette} highlight="right" />
      </g>
    </>
  );
}

function DesktopZoomScene({ palette }: { palette: Palette }) {
  return (
    <>
      <DesktopMouse cx={32} cy={43} palette={palette} highlight="none" />
      {/* Only the wheel indicator animates: unidirectional upward roll (fade-in bottom -> fade-out top) */}
      <rect
        data-testid="tutorial-wheel-indicator"
        x="30.2"
        y="28.5"
        width="3.6"
        height="5"
        rx="1.8"
        fill={palette.accent}
        className="animate-tut-wheel-roll"
      />
      {/* Static zoom direction chevrons + '+' (no animation classes) */}
      <g data-testid="tutorial-wheel-arrows">
        <path
          d="M52 29 L55 25.5 L58 29"
          fill="none"
          stroke={palette.accent}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M62 24 H66 M64 22 V26"
          fill="none"
          stroke={palette.accent}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M52 38 L55 41.5 L58 38"
          fill="none"
          stroke={palette.stroke}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.45"
        />
      </g>
      {/* Cabinet grows in sync with wheel roll */}
      <g className="animate-tut-grow">
        <IsometricCabinet cx={90} cy={42} scale={1} palette={palette} />
      </g>
    </>
  );
}

function MobileRotateScene({ palette }: { palette: Palette }) {
  return (
    <>
      <IsometricCabinet cx={60} cy={17} scale={0.9} palette={palette} />
      <path
        d="M26 24 C 42 33, 78 33, 94 24"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.6"
        strokeDasharray="4 4"
        strokeLinecap="round"
        className="animate-tut-arc-flow"
      />
      <g className="animate-tut-glide">
        <TouchDot cx={60} cy={43} palette={palette} />
        {/* Lucide Pointer index fingertip sits at (8, 2) in its 24x24 viewBox -> aligns at (60, 43) */}
        <Pointer
          x={52}
          y={41}
          width={24}
          height={24}
          color={palette.stroke}
          strokeWidth={1.7}
          fill="none"
        />
      </g>
    </>
  );
}

function MobilePanScene({ palette }: { palette: Palette }) {
  return (
    <>
      <path
        d="M17 34 L12 39 L17 44 M103 34 L108 39 L103 44"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.75"
      />
      {/* Subtle Mover mode badge */}
      <g>
        <rect
          x="85"
          y="4"
          width="31"
          height="12"
          rx="6"
          fill={palette.accent}
          opacity="0.18"
          stroke={palette.accent}
          strokeWidth="0.9"
        />
        <text
          x="100.5"
          y="12.2"
          textAnchor="middle"
          fontSize="6.5"
          fontWeight="600"
          letterSpacing="0.4"
          fill={palette.accent}
        >
          MOVER
        </text>
      </g>
      <g className="animate-tut-pan">
        <IsometricCabinet cx={60} cy={17} scale={0.85} palette={palette} />
        <TouchDot cx={60} cy={44} palette={palette} />
        <Pointer
          x={52}
          y={42}
          width={24}
          height={24}
          color={palette.stroke}
          strokeWidth={1.7}
          fill="none"
        />
      </g>
    </>
  );
}

function MobileZoomScene({ palette }: { palette: Palette }) {
  return (
    <>
      {/* Dashed diagonal pinch-out trails with outward arrowheads */}
      <path
        d="M45 33 L24 19 M24 19 L29 19 M24 19 L25.5 24"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.4"
        strokeDasharray="2.5 2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.65"
      />
      <path
        d="M75 49 L96 63 M96 63 L91 63 M96 63 L94.5 58"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.4"
        strokeDasharray="2.5 2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.65"
      />
      <g className="animate-tut-grow">
        <IsometricCabinet cx={60} cy={40} scale={0.9} palette={palette} />
      </g>
      <g className="animate-tut-pinch-a">
        <TouchDot cx={36} cy={27} palette={palette} />
      </g>
      <g className="animate-tut-pinch-b">
        <TouchDot cx={84} cy={55} palette={palette} />
      </g>
    </>
  );
}


function ViewsScene({ palette }: { palette: Palette }) {
  return (
    <>
      <IsometricCabinet cx={60} cy={41} scale={0.95} palette={palette} />
      {/* Camera angle markers: top, front-left, front-right */}
      <g stroke={palette.accent} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M60 8 V19 M56.5 15.5 L60 19 L63.5 15.5" />
        <path d="M20 44 H32 M28.5 40.5 L32 44 L28.5 47.5" />
        <path d="M100 44 H88 M91.5 40.5 L88 44 L91.5 47.5" />
      </g>
      <circle cx="60" cy="6" r="2.2" fill={palette.accent} />
      <circle cx="17" cy="44" r="2.2" fill={palette.accent} />
      <circle cx="103" cy="44" r="2.2" fill={palette.accent} />
    </>
  );
}

function ModulesScene({ palette }: { palette: Palette }) {
  return (
    <>
      <g opacity="0.55">
        <IsometricCabinet cx={34} cy={42} scale={0.85} palette={palette} />
      </g>
      <IsometricCabinet cx={86} cy={42} scale={0.9} palette={palette} />
      {/* Focus bracket around active module + switching arrow */}
      <rect
        x="67"
        y="22"
        width="38"
        height="40"
        rx="6"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.5"
        strokeDasharray="4 3"
      />
      <path
        d="M49 20 C 56 12, 66 12, 73 20 M69 19.5 L73 20 L72.5 16"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

export function TutorialIllustration({
  step,
  device,
  isLight,
}: TutorialIllustrationProps) {
  const palette = getPalette(isLight);

  if (device === 'desktop') {
    return (
      <div
        data-testid="tutorial-desktop-mouse"
        className="flex shrink-0 items-center justify-center"
      >
        <svg viewBox="0 0 120 80" className="h-20 w-30" aria-hidden="true">
          {step === 'rotate' ? <DesktopRotateScene palette={palette} /> : null}
          {step === 'pan' ? <DesktopPanScene palette={palette} /> : null}
          {step === 'zoom' ? <DesktopZoomScene palette={palette} /> : null}
          {step === 'views' ? <ViewsScene palette={palette} /> : null}
          {step === 'modules' ? <ModulesScene palette={palette} /> : null}
        </svg>
      </div>
    );
  }

  return (
    <div
      data-testid="tutorial-mobile-touch"
      className="flex shrink-0 items-center justify-center"
    >
      <svg viewBox="0 0 120 80" className="h-16 w-24 sm:h-20 sm:w-30" aria-hidden="true">
        {step === 'rotate' ? <MobileRotateScene palette={palette} /> : null}
        {step === 'pan' ? <MobilePanScene palette={palette} /> : null}
        {step === 'zoom' ? <MobileZoomScene palette={palette} /> : null}
        {step === 'views' ? <ViewsScene palette={palette} /> : null}
        {step === 'modules' ? <ModulesScene palette={palette} /> : null}
      </svg>
    </div>
  );
}
