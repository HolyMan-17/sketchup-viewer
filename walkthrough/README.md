# Luis Carballo - Carpinteria — Guía Visual y Avance del Visor 3D

Este documento resume el sistema de diseño (**Night Atelier / Blueprint**), el visor 3D interactivo con líneas de borde estilo SketchUp y color fiel de madera, las rutas disponibles y las verificaciones completadas hasta el **Paso 3** del plan de implementación.

---

## 1. Visor 3D Estilo SketchUp y Fidelidad de Color

- **Inicio limpio sin datos falsos y creación simple:** El prototipo inicia vacío (`localStorage` v2) y permite crear presupuestos reales desde `/admin/quotes` con **Nuevo presupuesto** (nombre del cliente, título, notas opcionales, vigencia `24h / 7d / 30d` y carga de archivo `.glb` o modelo de ejemplo `CLOSETS.glb` automático).
- **Líneas de borde estilo SketchUp:** Cada malla del archivo `.glb` genera bordes nítidos mediante `THREE.EdgesGeometry` (`24°`) + `THREE.LineSegments` en tono grafito (`#161920`) con `polygonOffset` para evitar parpadeos (*z-fighting*).
- **Color real de madera y MDF:** Se utiliza `THREE.NeutralToneMapping` (`exposure: 0.92`) y normalización de materiales dieléctricos exportados por SimLab/SketchUp (`metalness = 0`, `roughness >= 0.85`, baja intensidad de entorno), preservando los tonos oscuros originales de la madera sin lavado por luz excesiva.
- **Controles y seguridad del cliente:**
  - Descifrado `AES-256-GCM` en memoria y carga vía `GLTFLoader.parse()` con decodificador `DRACOLoader` alojado localmente en `/draco/`.
  - Atajos de teclado: `R` (restablecer cámara), `I` (mostrar/ocultar tarjeta del proyecto), `F` (pantalla completa).
  - Botón para alternar entre **estudio oscuro** (`#0D1A33`) y **estudio claro** (`#E8EAF0`).
  - **Cero** botones de descarga/exportación, **cero** medidas o dimensiones superpuestas y menú contextual bloqueado sobre el lienzo.
  - Liberación completa de geometrías, materiales, texturas, bordes y contexto WebGL al desmontar, más recuperación ante `webglcontextlost`.

---

## 2. Sistema de Diseño ("Night Atelier / Blueprint")

### Paleta de Colores

| Token | Hex | Uso |
| :--- | :--- | :--- |
| `--color-ink-950` | `#0D1A33` | Fondo principal oscuro del estudio y barra lateral |
| `--color-ink-900` | `#152341` | Tarjetas y paneles oscuros del visor |
| `--color-ink-800` | `#1F2F4E` | Botones secundarios oscuros |
| `--color-ink-700` | `#2C3D5C` | Líneas de cuadrícula blueprint y foco en tema claro |
| `--color-steel-500` | `#7F8697` | Textos auxiliares y pies de página oscuros |
| `--color-steel-400` | `#A3A8B4` | Texto secundario en superficies oscuras |
| `--color-fog-300` | `#C4C4C6` | Referencias técnicas en mono |
| `--color-fog-200` | `#D3D4DA` | Bordes sutiles y acentos en cursiva |
| `--color-fog-100` | `#DDDEE5` | Texto principal sobre oscuro y paneles claros |
| `--color-paper` | `#EEEFF3` | Lienzo claro del panel de administración |
| `--color-brass` | `#C9A15B` | Avisos de vencimiento próximo (`< 4h`) y modo prototipo |
| `--color-sage` | `#7FA08A` | Estado `Aprobado` e indicador `ENLACE ACTIVO` |
| `--color-rust` | `#B4685A` | Estado `Rechazado` e indicador `ENLACE VENCIDO` |

### Tipografía (Autoalojada vía Fontsource, sin Inter)

- **Títulos (`--font-display`):** `Instrument Serif` (regular e itálica)
- **Interfaz y cuerpo (`--font-sans`):** `Hanken Grotesk Variable`
- **Datos técnicos (`--font-mono`):** `JetBrains Mono Variable` (`tabular-nums` en referencias y cuenta regresiva)

---

## 3. Capturas de Pantalla

### Escritorio (`1280x800`)

#### Visor 3D (`CLOSETS.glb`) — Estudio Oscuro
![Visor 3D Escritorio Oscuro](./screenshots/desktop-viewer-active.png)

#### Visor 3D (`CLOSETS.glb`) — Estudio Claro
![Visor 3D Escritorio Claro](./screenshots/desktop-viewer-active-light.png)

#### Panel del Taller — Presupuestos (Estado + Indicador Inline)
![Presupuestos Escritorio](./screenshots/desktop-admin-quotes.png)

#### Panel del Taller — Clientes
![Clientes Escritorio](./screenshots/desktop-admin-clients.png)

#### Vista de Enlace No Disponible (CTA a WhatsApp `+58414666703`)
![Enlace No Disponible Escritorio](./screenshots/desktop-viewer-unavailable.png)

#### Portada Pública
![Portada Escritorio](./screenshots/desktop-home.png)

---

### Móvil (`390x844`, prioridad WhatsApp)

#### Visor 3D Móvil (Tarjeta colapsada al inicio y botones táctiles `>= 44px`)
![Visor 3D Móvil](./screenshots/mobile-viewer-active.png)

#### Presupuestos Móvil
![Presupuestos Móvil](./screenshots/mobile-admin-quotes.png)

#### Clientes Móvil
![Clientes Móvil](./screenshots/mobile-admin-clients.png)

#### Enlace No Disponible Móvil
![Enlace No Disponible Móvil](./screenshots/mobile-viewer-unavailable.png)

#### Portada y Acceso Prototipo Móvil
![Portada Móvil](./screenshots/mobile-home.png)
![Acceso Prototipo Móvil](./screenshots/mobile-sign-in.png)

---

## 4. Rutas y Uso Local

Ejecuta desde la raíz del repositorio:

```powershell
pnpm dev:web
```

Luego abre en tu navegador:
- `http://localhost:5173/admin/quotes` — Panel del taller (inicia vacío; haz clic en **Nuevo presupuesto** para crear uno propio con tu `.glb` o usando `CLOSETS.glb` de ejemplo)
- `http://localhost:5173/admin/clients` — Directorio de clientes creados en modo prototipo (`localStorage` + `IndexedDB`)
- `http://localhost:5173/v/<token>` — Vista 3D interactiva generada para cada presupuesto creado
- `http://localhost:5173/v/no-existe` — Pantalla de enlace no disponible con botón directo a WhatsApp (`+58414666703`)
- `http://localhost:5173/` — Portada pública del taller

---

## 5. Estado de Verificación

- `pnpm check:no-temp-tests`: `0` archivos temporales de prueba.
- `pnpm test:core`: `8` archivos de prueba, `39` pruebas aprobadas (`packages/shared`: 9, `viewer-frontend`: 30).
- `pnpm react:doctor`: `64` archivos analizados, `0` errores y `0` advertencias.
- `pnpm typecheck` y `pnpm build`: exit `0` en los 3 paquetes.
- `pnpm test:e2e`: `16` pruebas E2E aprobadas en escritorio (`1280x800`) y móvil (`390x844`), incluyendo creación de presupuesto, persistencia local y renderizado real WebGL de `CLOSETS.glb`.
- **Aislamiento de Clerk:** `@clerk/react` está aislado únicamente en los chunks dinámicos `AdminRoot` y `ClerkBoundary`, con `0` referencias en el bundle de entrada público.
