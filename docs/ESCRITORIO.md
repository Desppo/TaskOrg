# TaskOrg en el ordenador

TaskOrg para Windows es la misma aplicación que la del móvil: mismas pantallas, mismas funciones y mismo formato de datos. Todo se guarda en tu ordenador; no necesita cuenta ni conexión.

## Instalar

1. Ejecuta `TaskOrg-<versión>-windows-setup.exe` (está en la carpeta `releases/` del proyecto o donde lo hayas descargado).
2. El instalador no está firmado digitalmente, así que Windows puede mostrar **«Windows protegió su PC»**. Pulsa **Más información → Ejecutar de todas formas**.
3. Elige la carpeta (por defecto, solo para tu usuario y sin permisos de administrador). Se crean accesos directos en el escritorio y en el menú Inicio.

Para actualizar, instala la versión nueva encima. Desinstalar no borra tus datos.

## Dónde están tus datos

La base de datos está en `%APPDATA%\TaskOrg\taskorg.db`. Las preferencias de idioma y tema se guardan en la misma carpeta. Antes de reinstalar Windows o cambiar de ordenador, exporta una copia de seguridad.

## Pasar datos entre el móvil y el ordenador

El móvil y el ordenador usan el mismo archivo de copia de seguridad (`taskorg-backup-….json`).

**Del móvil al ordenador**

1. En el móvil: **Configuración → Copia de seguridad → Exportar todos mis datos**.
2. Guarda el archivo donde puedas abrirlo desde el ordenador: Google Drive, OneDrive, iCloud Drive, un correo a ti mismo o un cable USB.
3. En el ordenador: **Configuración → Importar copia de seguridad**, elige el archivo, revisa la fecha y los recuentos y confirma.

**Del ordenador al móvil**

1. En el ordenador: **Configuración → Exportar todos mis datos** y guarda el archivo en una carpeta que también abras desde el móvil.
2. En el móvil: **Configuración → Importar copia de seguridad** y elige el archivo.

La importación **sustituye** todos los datos del dispositivo de destino; no combina los dos. Trabaja en un dispositivo cada vez y pasa la copia cuando cambies al otro. Si dudas, exporta primero los datos del destino para conservarlos.

## Generar el instalador

Desde la carpeta del proyecto, con Node.js 22.13 o superior:

```powershell
npm ci
npm run build:desktop
```

El instalador se guarda en `releases/` junto con su suma SHA-256. La primera vez, electron-builder descarga Electron y NSIS en su caché (`%LOCALAPPDATA%\electron` y `%LOCALAPPDATA%\electron-builder`); puedes borrar esas carpetas después, aunque se volverán a descargar en el siguiente build.

Para probar la versión de escritorio sin instalarla: `npm run desktop`. Usa la misma carpeta de datos que la aplicación instalada; para probar con datos aparte, define antes `TASKORG_USER_DATA_DIR` con otra carpeta.
