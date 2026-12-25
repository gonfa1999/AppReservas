# AppReservas

App de reservas para un club: calendario de pistas, cuentas de usuario, panel de administración y avisos por correo. Viene con un club inventado, Pista Cinco, y datos de ejemplo.

## Probarla en tu ordenador

1. Instala [Node.js](https://nodejs.org) (versión 22 o posterior).
2. Abre una terminal en esta carpeta y ejecuta:

   ```
   npm install
   npm run dev
   ```

3. Abre http://localhost:3000. En **Entrar** hay dos botones para pasar como jugador o como administrador.

No hace falta configurar nada: la base de datos se crea sola en la carpeta `.data`. Los correos se ven en **Administración > Correos**.

Antes de una presentación, pulsa **Ajustes > Reiniciar demo** para generar reservas a partir de hoy.

## Publicarla en internet

Se publica en Vercel con una base de datos PostgreSQL de Neon.

1. Crea una cuenta en [vercel.com](https://vercel.com).
2. En esta carpeta ejecuta `npx vercel` y acepta las opciones que propone. El primer despliegue aún no tendrá base de datos.
3. En la web de Vercel, abre el proyecto, entra en **Storage** y crea una base de datos **Neon**. Al conectarla se añade `DATABASE_URL`. Elige una región europea.
4. En **Settings > Environment Variables** añade:
   - `DEMO_MODE` = `1`
   - `CRON_SECRET` = una cadena larga al azar
5. Ejecuta `npx vercel --prod`. Las tablas y los datos de ejemplo se crean en la primera visita.

Con `DEMO_MODE=1` cualquiera que tenga el enlace puede entrar como administrador. No guardes datos reales en ella.

El plan gratuito de Vercel es para uso personal, no comercial. Comprueba sus condiciones antes de usarla en un negocio.

## Enviar correos de verdad

Añade estas variables con los datos de tu proveedor (Resend, Brevo, el correo de tu dominio...):

| Variable | Ejemplo |
| --- | --- |
| `SMTP_HOST` | `smtp.tuproveedor.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | tu usuario |
| `SMTP_PASS` | tu contraseña o clave |
| `MAIL_FROM` | `Pista Cinco <reservas@tudominio.es>` |
| `APP_URL` | `https://tudominio.es` |

Nunca se envía nada a las direcciones `@example.com` de la demo.

| Correo | Cuándo sale |
| --- | --- |
| Bienvenida | Al crear la cuenta |
| Confirmación, con archivo para el calendario | Al reservar |
| Cancelación | Al cancelar el jugador o el club |
| Recordatorio | El día antes, por la mañana |
| Cambio de contraseña | Al pedirlo |
| Aviso al club | Cuando un jugador reserva o cancela |

El recordatorio lo lanza Vercel una vez al día (`vercel.json`, 9:00 UTC). También hay un botón en **Correos**.

## Pasar a un club real

1. Usa una base de datos nueva y vacía.
2. Pon `DEMO_MODE=0`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` (10 caracteres o más).
3. Entra y completa **Ajustes**.

Antes de abrir al público faltan cosas que dependen del negocio: aviso legal y política de privacidad, confirmar el correo al registrarse, y copias de seguridad de la base de datos.

## Dónde está cada cosa

| Carpeta | Contenido |
| --- | --- |
| `app/` | Pantallas y acciones (`actions.ts`) |
| `components/` | Calendario y formularios |
| `lib/bookings.ts` | Reglas de reserva y cancelación |
| `lib/schema.ts` | Tablas de la base de datos |
| `lib/mail.ts` | Textos y envío de correos |
| `tests/` | Pruebas: `npm test` |
