<p align="center">
  <img src="assets/icon.png" width="128" alt="Icono de TaskOrg" />
</p>

<h1 align="center">TaskOrg</h1>

<p align="center">
  <strong>Organizador personal bilingüe y local-first para Android, iOS y Windows — con proyectos Kanban, modo enfoque, copias portables y asistente de IA opcional.</strong>
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.es.md"><strong>Español</strong></a>
</p>

<p align="center">
  <a href="https://github.com/Desppo/TaskOrg/actions/workflows/ci.yml"><img src="https://github.com/Desppo/TaskOrg/actions/workflows/ci.yml/badge.svg" alt="TaskOrg CI" /></a>
  <a href="https://expo.dev/"><img src="https://img.shields.io/badge/Expo-SDK%2054-000020?logo=expo" alt="Expo SDK 54" /></a>
  <a href="https://reactnative.dev/"><img src="https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react" alt="React Native 0.81" /></a>
  <a href="https://www.electronjs.org/"><img src="https://img.shields.io/badge/Escritorio-Electron-47848F?logo=electron" alt="Electron Desktop" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-estricto-3178C6?logo=typescript" alt="TypeScript Estricto" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licencia-MIT-yellow.svg" alt="Licencia: MIT" /></a>
</p>

---

## ¿Por qué TaskOrg?

TaskOrg está pensado para personas que quieren orden y foco **sin tener que diseñar un sistema de productividad desde cero** y **sin depender de cuentas ni suscripciones en la nube**.

- **100 % Local-First**: todas tus tareas, proyectos, notas, hitos, eventos y revisiones viven en una base de datos SQLite local (`taskorg.db`). Sin registro, sin backend, sin analítica ni dependencias en la nube.
- **Un solo código, tres plataformas**: funciona en **Android**, **iPhone/iPad** (incluso desde Expo Go SDK 54 sin necesitar Mac ni Xcode) y **Windows** (aplicación de escritorio Electron con `node:sqlite`), compartiendo exactamente las mismas pantallas, migraciones y formato de copia de seguridad.
- **Asistente de IA opcional bajo tu control**: conecta tu propia clave API (**Google Gemini**, **OpenAI**, **Anthropic** o cualquier proveedor compatible con OpenAI como OpenRouter/Groq) o úsalo **100 % en local con Ollama / LM Studio**. Toda propuesta de la IA pasa primero por una **vista previa editable** antes de tocar tus datos.

---

## Funcionalidades principales

| Área | Qué incluye |
| --- | --- |
| **Inicio y Captura rápida** | Tarjeta de siguiente paso priorizada automáticamente (vencidas → hoy → bandeja → sin fecha → revisión diaria), captura rápida y accesos directos a Enfoque, Progreso, Búsqueda y Planificador IA. |
| **Bandeja y Triaje** | Captura sin fricción de ideas sueltas; organízalas a mano o pulsa **Organizar con IA** para clasificar varias notas de golpe con confirmación individual. |
| **Tareas, Subtareas y Etiquetas** | Tres bloques claros (**Hoy**, **Próximamente** agrupado por día y **Sin fecha**), prioridades (`0–3`), listas de **subtareas** (`task_subtasks`), **etiquetas `#tag`** con color, duración estimada, filtros rápidos y completadas plegables. |
| **Tareas recurrentes** | Reglas `DIARIA`, `SEMANAL` (días elegibles) y `MENSUAL` con intervalo y límite (*Nunca*, *Fecha fin* o *Duración*), generando ocurrencias a 90 días sin duplicar ni ensuciar tu lista. |
| **Proyectos y Plantillas** | Color e icono personalizables, fijado, archivo, **tablero Kanban**, **vista de lista** ordenable, **hitos** con asignación de tareas, **notas con autoguardado** y **Duplicar como plantilla** (clona la estructura reiniciando estados y desplazando fechas opcionalmente). |
| **Calendario y Eventos** | Vistas de **Agenda**, **Semana** y **Mes** combinando tareas programadas con **Eventos de calendario** (con hora o todo el día, color y notas). |
| **Modo Enfoque (Pomodoro)** | Temporizador configurable (`15 / 25 / 45 / 60 min`) ligado a una tarea o en sesión libre, checklist de subtareas en vivo, registro de `focused_minutes` y cierre directo de la tarea. |
| **Revisión diaria y Progreso** | Diario guiado en 3 pasos (resumen automático de completadas y pendientes + notas persistentes + salto a *Última revisión*) y panel de **Progreso** con gráfico de actividad de 7 días, acumulados 7/30 días, racha actual, tiempo enfocado y avance por proyecto. |
| **Búsqueda global** | Búsqueda instantánea en tareas, subtareas, proyectos y bandeja combinada con filtros por estado, prioridad, fecha, proyecto y etiqueta. |
| **Asistente IA (opcional)** | **Planificador de Proyectos y Tareas** (lenguaje natural → vista previa editable con columnas, hitos, tareas, subtareas, etiquetas, estimación y recurrencias → refinamiento iterativo → guardado atómico), **Triaje de bandeja**, **Desglose en subtareas** y **Copiloto de revisión diaria**. |
| **Experiencia de Escritorio** | App Windows con Electron, diálogos nativos, almacenamiento cifrado de secretos (`safeStorage`), ancho adaptable (`1120px` en vistas amplias) y atajos de teclado globales. |
| **Copias portables** | Exportación e importación completa en JSON con vista previa (fecha y recuentos) y rollback atómico ante errores. Mueve tus datos entre Android, iPhone y Windows sin cuentas. |
| **Bilingüe y Temas** | Interfaz completa en **español** e **inglés**, y temas **Sistema / Claro / Oscuro**. |

---

## Asistente IA y Privacidad

El Asistente IA está **desactivado por defecto** y nunca realiza peticiones en segundo plano. Solo se comunica con el proveedor elegido cuando pulsas explícitamente una acción de IA.

### Proveedores soportados
- **Google Gemini** (`gemini-2.5-flash` u otro modelo Gemini)
- **OpenAI** (`gpt-4.1-mini`, `gpt-4o`, etc.)
- **Anthropic Claude** (`claude-sonnet-4-20250514`, etc.)
- **Ollama / LM Studio (Local)** (`http://localhost:11434/v1` en Windows, o la IP local de tu PC desde el móvil)
- **Compatible OpenAI** (OpenRouter, Groq, Together o endpoints HTTPS propios)

### Garantías de seguridad
- **Claves cifradas por el sistema operativo**: `expo-secure-store` en Android/iOS y `safeStorage` de Electron (`%APPDATA%\TaskOrg\secrets.json`) en Windows.
- **Aislamiento en escritorio**: el proceso principal de Electron (`desktop/main.cjs`) ejecuta las llamadas HTTP y añade la clave en memoria; el renderer nunca lee la clave guardada ni sufre bloqueos CORS.
- **Excluidas de backups**: las claves nunca se guardan en `taskorg.db` ni aparecen al exportar copias de seguridad JSON.
- **Validación estricta de transporte**: exige `https://` en endpoints remotos; solo permite `http://` en `localhost` o redes locales privadas para modelos locales.
- **Guardado atómico con confirmación**: la salida JSON del modelo se valida y sanea (colores, iconos, fechas, prioridades, recurrencias y límites máximos), se muestra editable y se guarda en una sola transacción SQLite solo al confirmar.

Consulta la guía paso a paso con ejemplos en [docs/IA.md](docs/IA.md).

---

## Arquitectura

```mermaid
flowchart TD
    UI["Pantallas Expo Router (app/)<br/>Inicio · Tareas · Bandeja · Calendario · Proyectos · Buscar · Enfoque · Progreso · Planificador IA"]
    Providers["Providers React (src/providers/)<br/>Tema · Idioma · Configuración IA · Versión de datos"]
    AI["Capa de Dominio IA (src/ai/)<br/>Proveedores · Prompts · Validador estricto · Aplicador atómico"]
    Repos["Repositorios tipados y Backups (src/data/)<br/>Migraciones SQLite v1..v5 · Cola de escrituras · Backup/Restore JSON"]
    Platform["Adaptadores de Plataforma (src/platform/)<br/>Archivos backup · Alertas · Almacén cifrado · Transporte IA · Atajos"]
    Mobile["Android e iOS (Expo Go SDK 54)<br/>expo-sqlite · expo-secure-store · fetch"]
    Desktop["Windows Escritorio (Electron)<br/>IPC validado · node:sqlite · safeStorage · net.fetch"]

    UI --> Providers
    UI --> AI
    UI --> Repos
    AI --> Repos
    AI --> Platform
    Repos --> Mobile
    Repos --> Desktop
    Platform --> Mobile
    Platform --> Desktop
```

### Estructura del repositorio

| Ruta | Responsabilidad |
| --- | --- |
| `app/` | Rutas y pantallas de Expo Router: pestañas (`home`, `today`, `inbox`, `calendar`, `projects`, `agenda` oculta), detalle (`task/[id]`, `project/[id]`, `inbox/[id]`) y vistas dedicadas (`ai-planner`, `search`, `focus`, `stats`, `settings`, `archive`, `review`) |
| `src/ai/` | Adaptadores HTTP multi-proveedor, prompts bilingües, validador/saneador estricto y aplicador transaccional en SQLite |
| `src/components/` | Primitivas visuales reutilizables (`Screen`, `Card`, `ActionButton`, `AppInput`, calendario JS `DateField`, `TaskFormFields`, `ProgressBar`) |
| `src/constants/` | Paletas compartidas de colores e iconos |
| `src/data/` | Esquema y migraciones SQLite (`database.ts`), repositorios (`repositories.ts`, `productivity-repositories.ts`), cola de escrituras diferidas (`pending-writes.ts`) y copias JSON (`data-management.ts`) |
| `src/i18n/` | Diccionario estrictamente tipado en español (`es`) e inglés (`en`) |
| `src/platform/` | Separación por plataforma (`.ts` vs `.web.ts`) para SQLite de escritorio, diálogos, backups, secretos cifrados, transporte IA y atajos de teclado |
| `src/providers/` | Estado de idioma, tema, configuración de IA y refresco de datos |
| `src/theme/` | Tokens visuales claro/oscuro |
| `src/utils/` | Fechas locales `YYYY-MM-DD`, cálculo de fin de recurrencias y geometría de pestañas |
| `desktop/` | Proceso principal Electron (`main.cjs`), preload (`preload.cjs`), host SQLite (`database.cjs`) y almacén `safeStorage` (`secrets.cjs`) |
| `scripts/` | Lanzador LAN (`start-lan.js`), compilación local Android (`build-android-local.js`) y scripts de ejecución/empaquetado de escritorio (`desktop.js`, `build-desktop.js`) |
| `tests/` | Suite rápida sobre `node:sqlite` real (migraciones, backups, recurrencia, productividad, host escritorio e IA) |

---

## Puesta en marcha

### Requisitos
- **Node.js 22.13+** (necesario para `node:sqlite` en los tests y en la app de escritorio)
- **npm 9+**
- **Expo Go (SDK 54)** en Android o iPhone para probar en móvil sin compilar nativo

```bash
git clone https://github.com/Desppo/TaskOrg.git
cd TaskOrg
npm ci
```

### Ejecutar en Android / iPhone (Expo Go)

Con el móvil y el ordenador en el mismo Wi-Fi:

```bash
npm run dev:lan      # Detecta la IPv4 local y limpia la caché de Metro
npm run dev:iphone   # Igual, en modo Expo Go para iPhone físico
```

Escanea el QR desde Expo Go (Android) o la cámara del iPhone. Consulta [docs/IPHONE.md](docs/IPHONE.md) para más detalles.

### Ejecutar y empaquetar en Windows (Electron)

```bash
npm run desktop        # Exporta dist/web y abre TaskOrg en Electron
npm run build:desktop  # Genera releases/TaskOrg-<versión>-windows-setup.exe
```

- Los datos de escritorio se guardan en `%APPDATA%\TaskOrg\taskorg.db`.
- Puedes definir `TASKORG_USER_DATA_DIR=<carpeta>` para abrir un perfil limpio de pruebas.
- Consulta [docs/ESCRITORIO.md](docs/ESCRITORIO.md) para instalación y transferencia de datos móvil ↔ ordenador.

### Atajos de teclado en escritorio

| Atajo | Acción |
| --- | --- |
| `Ctrl + K` | Abrir Búsqueda global |
| `Ctrl + N` | Ir a Bandeja / captura rápida |
| `Ctrl + Shift + A` | Abrir Planificador IA |
| `Ctrl + 1` … `Ctrl + 5` | Cambiar entre pestañas (Inicio, Tareas, Bandeja, Calendario, Proyectos) |
| `Esc` | Volver atrás |

### Compilaciones móviles nativas (opcional)

```bash
# Android (APK preview instalable en local con Android Studio y JDK 17)
npm run build:apk

# Compilación en la nube con Expo Application Services (EAS)
npm run build:apk:cloud       # Preview interna Android
npm run build:aab             # Paquete para Google Play
npm run build:ios:simulator   # Simulador iOS
npm run build:ios:preview     # iPhone registrado (requiere firma Apple)
npm run build:ipa             # TestFlight / App Store
```

---

## Comprobaciones de calidad y tests

```bash
npm run type-check                        # Verificación estricta de TypeScript
npm test                                  # 34 tests automatizados sobre SQLite real
npx expo-doctor                           # Diagnóstico del proyecto Expo SDK 54
npm run build                             # Exportación de bundles iOS, Android y web
npm audit --omit=dev --audit-level=high   # Auditoría de dependencias de producción
```

GitHub Actions (`.github/workflows/ci.yml`) ejecuta esta validación completa automáticamente en cada push y pull request a `main`.

---

## Documentación adicional

- [README en inglés](README.md)
- [Guía del Asistente IA](docs/IA.md)
- [Guía de Escritorio Windows](docs/ESCRITORIO.md)
- [Guía de prueba en iPhone](docs/IPHONE.md)
- [Copias de seguridad y actualizaciones](docs/BACKUPS.md)
- [Revisión de usabilidad y UX](docs/UX-REVIEW.md)
- [Historial de cambios (CHANGELOG)](CHANGELOG.md)
- [Guía de contribución](CONTRIBUTING.md)
- [Política de seguridad](SECURITY.md)

---

## Contribuir y Licencia

Las contribuciones, reportes de errores y propuestas son bienvenidos. Revisa [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un pull request.

Publicado bajo la [Licencia MIT](LICENSE).
