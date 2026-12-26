# AppReservas

Aplicación web para gestionar las reservas de un club de pádel. Los jugadores reservan desde el móvil o el ordenador, y el club lleva la agenda, los cobros y los avisos desde un panel de administración.

![Calendario de pistas con una hora seleccionada](docs/calendario.png)

## Contenido

- [Funciones](#funciones)
- [Capturas](#capturas)
- [Tecnología](#tecnología)
- [Puesta en marcha](#puesta-en-marcha)
- [Configuración](#configuración)
- [Publicación en Vercel](#publicación-en-vercel)
- [Correos](#correos)
- [Seguridad](#seguridad)
- [Pruebas](#pruebas)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Uso en un club real](#uso-en-un-club-real)

## Funciones

**Para los jugadores**

- Calendario con la disponibilidad de todas las pistas, día a día.
- Registro, inicio de sesión y recuperación de contraseña.
- Consulta y cancelación de sus reservas, dentro del plazo que fije el club.
- Confirmación por correo con un archivo para añadir el partido al calendario.

**Para el club**

- Agenda diaria con ocupación, importe cobrado y pendiente.
- Reservas por teléfono y bloqueos por clases, torneos o mantenimiento.
- Registro de los pagos hechos en el club.
- Buscador de clientes, con partidos jugados y pagos pendientes.
- Ajustes de horario, duración, precio, pistas y normas de reserva.
- Registro de todos los correos.

## Capturas

| Agenda del club | Ajustes |
| --- | --- |
| ![Agenda diaria del administrador](docs/agenda.png) | ![Ajustes del club](docs/ajustes.png) |

| Calendario en el móvil | Reservas del jugador |
| --- | --- |
| <img src="docs/movil-calendario.png" alt="Calendario de pistas en el móvil" width="300"> | <img src="docs/movil-reservas.png" alt="Lista de reservas en el móvil" width="300"> |

## Tecnología

| Parte | Herramienta |
| --- | --- |
| Aplicación | [Next.js 16](https://nextjs.org), React 19 y TypeScript |
| Base de datos | PostgreSQL; en local, [PGlite](https://pglite.dev), que no necesita instalación |
| Correo | [Nodemailer](https://nodemailer.com) con cualquier proveedor SMTP |
| Estilos | CSS propio, sin librerías de componentes |

## Puesta en marcha

Necesitas [Node.js](https://nodejs.org) 22 o posterior.

```bash
git clone https://github.com/gonfa1999/AppReservas.git
cd AppReservas
npm install
npm run dev
```

Abre <http://localhost:3000>. La app arranca en modo demo, con un club inventado y reservas de ejemplo. En **Entrar** hay dos botones para acceder como jugador o como administrador.

La base de datos local se guarda en la carpeta `.data`. Para volver a empezar, usa **Administración > Ajustes > Reiniciar demo**.

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Arranca la app en local |
| `npm run build` | Compila la versión de producción |
| `npm start` | Arranca la versión compilada |
| `npm test` | Ejecuta las pruebas |
| `npm run typecheck` | Comprueba los tipos |

## Configuración

En local no hace falta configurar nada. Para cambiar algo, copia `.env.example` como `.env.local`.

| Variable | Para qué sirve |
| --- | --- |
| `DATABASE_URL` | Conexión a PostgreSQL. Obligatoria en Vercel |
| `DEMO_MODE` | `1` activa la demo y `0` el uso real. Sin definir, la demo se activa solo si falta `DATABASE_URL` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Primer administrador, con `DEMO_MODE=0` y la base de datos vacía. Mínimo 10 caracteres de contraseña |
| `APP_URL` | Dirección pública, para los enlaces de los correos |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Servidor de correo |
| `MAIL_FROM` | Remitente de los correos |
| `CRON_SECRET` | Protege el envío diario de recordatorios |

El horario, los precios y las normas de reserva se cambian desde **Administración > Ajustes**.

## Publicación en Vercel

1. Inicia sesión y crea el proyecto. Este primer despliegue aún no funcionará, porque falta la base de datos.

   ```bash
   npx vercel login
   npx vercel
   ```

2. En la web de Vercel, abre **Storage**, crea una base de datos Neon en una región europea y conéctala al proyecto. Así se añade `DATABASE_URL`.
3. En **Settings > Environment Variables**, añade `DEMO_MODE` con valor `1` y `CRON_SECRET` con una cadena larga al azar.
4. Publica la versión definitiva.

   ```bash
   npx vercel --prod
   ```

Las tablas y los datos de ejemplo se crean en la primera visita.

> [!WARNING]
> Con `DEMO_MODE=1`, cualquiera que tenga el enlace puede entrar como administrador. No guardes datos reales en una demo.

El plan gratuito de Vercel es para uso personal, no comercial. Revisa sus condiciones antes de usarlo en un negocio.

## Correos

| Correo | Cuándo se envía |
| --- | --- |
| Bienvenida | Al crear la cuenta |
| Confirmación | Al reservar |
| Cancelación | Cuando cancela el jugador o el club |
| Recordatorio | El día antes del partido |
| Cambio de contraseña | Cuando el jugador lo pide |
| Aviso al club | Cuando un jugador reserva o cancela |

Sin servidor SMTP, los correos no salen: se guardan en **Administración > Correos**, donde se pueden abrir. Nunca se envía nada a las direcciones `@example.com` de la demo.

Vercel lanza los recordatorios una vez al día, a partir de las 9:00 UTC. La hora se cambia en `vercel.json`.

## Seguridad

- PostgreSQL rechaza dos reservas activas solapadas en la misma pista, aunque lleguen a la vez.
- De las contraseñas solo se guarda un hash scrypt con sal única.
- La sesión viaja en una cookie que el código de la página no puede leer. En la base de datos solo se guarda su huella.
- Tras 8 intentos fallidos, el acceso a esa cuenta se bloquea 15 minutos.
- Los enlaces para cambiar la contraseña caducan en una hora y sirven una sola vez.
- El calendario público solo indica si una pista está ocupada, sin nombres ni teléfonos.

## Pruebas

```bash
npm test
```

Cubren los solapes, las reservas simultáneas, los límites y horarios, las cancelaciones, los recordatorios, los cambios de hora y las contraseñas. Usan una base de datos en memoria y no tocan la local.

## Estructura del proyecto

```
app/          Pantallas y rutas
  actions.ts  Acciones del servidor: cuentas, reservas y administración
  admin/      Panel de administración
  api/cron/   Envío diario de recordatorios
components/   Calendario y formularios
lib/
  bookings.ts Reglas de reserva y cancelación
  db.ts       Conexión a la base de datos
  mail.ts     Textos y envío de correos
  schema.ts   Tablas
  seed.ts     Datos de ejemplo
tests/        Pruebas automáticas
docs/         Capturas de este README
```

## Uso en un club real

1. Usa una base de datos nueva y vacía.
2. Define `DEMO_MODE=0`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
3. Configura el correo y `APP_URL`.
4. Entra como administrador y completa **Ajustes**.

Antes de abrirla al público quedan pendientes:

- [ ] Aviso legal y política de privacidad
- [ ] Verificación del correo al registrarse
- [ ] Copias de seguridad de la base de datos
- [ ] Pago en línea, si el club lo necesita
