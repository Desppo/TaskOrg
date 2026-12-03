# Guía del Asistente IA en TaskOrg

El Asistente IA de TaskOrg es **100 % opcional** y está desactivado por defecto. Nunca envía información en segundo plano: solo realiza una consulta cuando tú pulsas explícitamente un botón de IA.

## Qué puede hacer

1. **Planificador de Proyectos y Tareas** (*Inicio → Planificador IA* o botón de destello en *Proyectos*, `Ctrl+Shift+A` en Windows):
   - Describe lo que quieres conseguir en lenguaje natural y añade opcionalmente una fecha objetivo.
   - Genera una **vista previa editable** con nombre del proyecto, especificaciones, color, icono, columnas Kanban, hitos, tareas, prioridades, fechas, estimaciones en minutos, etiquetas, subtareas y recurrencias.
   - Puedes activar o desactivar tareas, editar títulos, cambiar prioridades o pedir ajustes iterativos (*«añade una fase de pruebas»*, *«reduce el plan a 8 tareas clave»*) antes de guardar todo en una única transacción SQLite.
2. **Triaje inteligente de la Bandeja** (*Bandeja → Organizar con IA*):
   - Analiza tus notas capturadas y propone convertirlas en tareas, asignarlas a proyectos existentes o agrupar varias notas relacionadas en un proyecto nuevo.
   - Nada se mueve hasta que marcas las acciones que quieres aplicar.
3. **Desglosar tareas en subtareas** (*Detalle de tarea → Subtareas → Desglosar con IA*):
   - Divide una tarea compleja en 3–8 pasos concretos que revisas y seleccionas antes de añadir al checklist.
4. **Copiloto de Revisión diaria** (*Revisión diaria → Resumen y prioridades con IA*):
   - Redacta un borrador de resumen a partir de tus tareas completadas hoy y sugiere las prioridades más claras para continuar.

---

## Cómo configurarlo

Abre **Configuración → Asistente IA**, activa el interruptor y elige tu proveedor:

### Opción 1: Google Gemini (recomendado para empezar rápido)
1. Crea una API key en [Google AI Studio](https://aistudio.google.com/).
2. Selecciona proveedor **Gemini** y modelo `gemini-2.5-flash` (o el modelo Gemini que prefieras).
3. Pega la clave, pulsa **Guardar clave** y luego **Probar conexión**.

### Opción 2: OpenAI
1. Crea una API key en [OpenAI Platform](https://platform.openai.com/api-keys).
2. Selecciona proveedor **OpenAI** y modelo `gpt-4.1-mini` (o `gpt-4o`).
3. Guarda la clave y pulsa **Probar conexión**.

### Opción 3: Anthropic (Claude)
1. Crea una API key en [Anthropic Console](https://console.anthropic.com/).
2. Selecciona proveedor **Anthropic** y modelo `claude-sonnet-4-20250514` (o el modelo Claude que prefieras).
3. Guarda la clave y pulsa **Probar conexión**.

### Opción 4: Ollama / LM Studio (100 % local y privado, sin clave)
1. Instala [Ollama](https://ollama.com/) y descarga un modelo con buen seguimiento de JSON, por ejemplo:
   ```bash
   ollama pull llama3.1
   ```
2. En **Windows (TaskOrg Escritorio)**:
   - Proveedor: **Ollama (Local)**
   - URL base: `http://localhost:11434/v1`
   - Modelo: `llama3.1` (o el modelo que tengas instalado)
   - No necesitas clave API. Pulsa **Probar conexión**.
3. En **Móvil (Android/iPhone en el mismo Wi-Fi que tu PC)**:
   - Inicia Ollama escuchando en tu red local (`OLLAMA_HOST=0.0.0.0`) y permite el puerto `11434` en el firewall de tu red privada.
   - En URL base usa la IP local de tu ordenador, por ejemplo `http://192.168.1.40:11434/v1`.

### Opción 5: Endpoints compatibles con OpenAI (OpenRouter, Groq, Together…)
1. Selecciona proveedor **Compatible**.
2. Introduce la URL base HTTPS (por ejemplo `https://openrouter.ai/api/v1` o `https://api.groq.com/openai/v1`), el nombre exacto del modelo y tu clave API.

---

## Privacidad y seguridad

- **Dónde se guarda tu clave API**:
  - En Android e iOS se cifra con el llavero seguro del dispositivo (`expo-secure-store`).
  - En Windows (Electron) se cifra mediante `safeStorage` del sistema operativo en `%APPDATA%\TaskOrg\secrets.json` y nunca se devuelve en claro a la interfaz.
- **Copias de seguridad**: tu clave API **nunca** se incluye en los archivos `taskorg-backup-….json`.
- **Contexto opcional**: puedes desactivar *«Compartir nombres de proyectos y etiquetas»* si prefieres que el modelo no reciba ningún título de tu espacio de trabajo.
- **Transporte seguro**: TaskOrg bloquea direcciones `http://` públicas; solo acepta `https://` o direcciones `http://` de `localhost` y red local privada (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`).

---

## Ejemplos de prompts útiles

- *«Preparar una mudanza completa para el 25 de enero: trámites de suministros, embalaje por habitaciones, transporte y limpieza final.»*
- *«Lanzar mi portfolio web en 3 semanas con diseño en Figma, 3 casos de estudio, pruebas responsive y despliegue.»*
- *«Plan de estudio de 6 semanas para certificación cloud, con repaso semanal lunes y jueves y simulacros los sábados.»*
- *«Organizar un viaje de 10 días a Japón en octubre incluyendo vuelos, alojamientos, transporte y documentación.»*
