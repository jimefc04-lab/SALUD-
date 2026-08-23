# Competencia de Salud — Multiusuario

Sistema de check-in/check-out diario con login, datos privados por persona, y un
panel de comparación solo para Jimena.

## Archivos

| Archivo | Qué hace |
|---|---|
| `Code.gs` | Backend: login, usuarios, guardar/leer registros |
| `login.html` | Pantalla de ingreso |
| `index.html` + `app.js` | Dashboard personal (privado por usuario) |
| `admin.html` + `admin.js` | Ranking + comparación entre todos (solo admin) |
| `style.css` | Estilos compartidos |
| `shared.js` | Funciones de sesión, API y cálculo de índice, compartidas |
| `config.js` | URL de tu Apps Script |

## 1. Backend (Google Sheet + Apps Script)

1. Crea un Google Sheet nuevo → Extensiones → Apps Script.
2. Pega `Code.gs`.
3. **Antes de implementar**, edita estas 3 líneas dentro de `Code.gs` con tu propio usuario admin:
   ```js
   const ADMIN_USER = 'jimena';
   const ADMIN_NAME = 'Jimena';
   const ADMIN_PASS = 'tu-clave-elegida';
   ```
4. En el editor de Apps Script, selecciona la función `seedAdmin` en el desplegable de arriba y dale ▶ **Run** — esto crea tu cuenta admin en la hoja "Usuarios" (una sola vez).
5. Implementar → Nueva implementación → Aplicación web:
   - Ejecutar como: **Yo**
   - Acceso: **Cualquier usuario**
6. Copia la URL `/exec`.

⚠️ Cada cambio a `Code.gs` requiere una **nueva implementación** (o gestionar implementaciones → nueva versión) para que aplique.

## 2. Frontend (GitHub Pages)

1. Sube todos los archivos de este repo (`login.html`, `index.html`, `admin.html`, `app.js`, `admin.js`, `shared.js`, `style.css`, `config.js`) a un repo de GitHub.
2. Edita `config.js` con tu URL de Apps Script del paso 1.
3. Settings → Pages → Deploy from a branch → `main` / `/root`.
4. Tu login queda en: `https://TU_USUARIO.github.io/TU_REPO/login.html`

## 3. Crear más usuarios (competidores)

1. Entra con tu cuenta admin.
2. En `index.html` aparece un link "panel de comparación →" arriba a la derecha (solo lo ves tú, como admin).
3. Ahí, en la sección "crear nueva cuenta", pones usuario/nombre/contraseña temporal de cada competidor y les compartes esos datos para que ingresen.

## Cómo funciona la separación de datos

- Cada fila de la hoja "Registro" está marcada con el `Usuario` que la creó.
- El endpoint `misDatos` (lo que usa `index.html`) **solo** devuelve las filas del usuario que hizo login — nunca las de otros.
- El endpoint `admin` solo responde si quien pregunta tiene `Rol = admin` en la hoja "Usuarios" — y entonces sí devuelve todo, con el nombre de cada persona, para el ranking.
- Cada usuario solo puede escribir en sus propias filas: cada check-in/check-out reenvía su usuario+contraseña y el backend los valida antes de guardar nada.

## Seguridad — nivel real, sin exagerar

- Contraseñas guardadas como **hash SHA-256 + salt único por usuario** — nunca en texto plano en la hoja.
- La contraseña vive en `sessionStorage` del navegador (se borra al cerrar la pestaña), no en `localStorage` — así no queda guardada permanentemente en el dispositivo.
- **No hay** "olvidé mi contraseña", 2FA, ni expiración de sesión — es un nivel razonable para una competencia amistosa entre conocidos, no para datos médicos o financieros reales. Si más adelante quieres subir el nivel de seguridad, lo normal sería migrar a un proveedor de autenticación real (Firebase Auth, Auth0) en vez de Apps Script haciendo el rol de servidor de auth.

## Estructura de las hojas

**Usuarios**: `Usuario | Nombre | Salt | Hash | Rol`
**Registro**: `Usuario | Fecha | Sueño | Entrenó | Tipo Entreno | Minutos | Sensación | Fatiga | Lectura 15min | Estiramiento | Hora Check-in | Hora Check-out`
