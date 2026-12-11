# MiAgenda Barber

Sistema de reservas para barberías, listo para desplegar en **Vercel** con **Supabase**.
Interfaz en español. Tres niveles:

1. **Panel de administrador** (`/admin`): afilias barberías, registras pagos mensuales,
   suspendes/reactivas y ves quién pagó y quién debe.
2. **Panel de cada barbería** (`/panel`): el dueño entra con su usuario y solo ve su
   barbería — agenda, servicios y precios, barberos, horario semanal, días bloqueados,
   nombre/logotipo/color, su enlace y su código QR descargable.
3. **Página pública de reservas** (`/b/[slug]`): el cliente elige servicio, barbero,
   día y horario libre y confirma con nombre y teléfono. La cita cae sola en la agenda
   de la barbería, con botones de recordatorio por WhatsApp y llamada.

---

## Paso 1. Crear el proyecto en Supabase

1. Entra a [supabase.com](https://supabase.com) y crea un proyecto nuevo (plan gratis).
2. Cuando termine de crearse, ve a **SQL Editor** (menú izquierdo).
3. Abre el archivo `supabase/schema.sql` de este proyecto, copia **todo** su contenido,
   pégalo en el SQL Editor y dale **Run**. Esto crea las tablas y la seguridad (RLS):
   cada barbería solo accede a sus datos y el público solo puede ver lo necesario
   para reservar y crear su cita, sin ver citas ajenas.

## Paso 2. Crear tu usuario administrador

1. En Supabase ve a **Authentication > Users > Add user** y crea tu usuario con tu
   correo y contraseña. Marca **Auto Confirm User**.
2. Copia tu **UUID** (se ve en la lista de usuarios).
3. En **SQL Editor** corre esto, cambiando el UUID por el tuyo:

```sql
insert into public.profiles (id, role) values ('TU-UUID-AQUI', 'admin');
```

## Paso 3. Subir el proyecto a tu GitHub

En tu computadora, dentro de la carpeta del proyecto:

```bash
git init
git add .
git commit -m "MiAgenda Barber primera version"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/miagenda-barber.git
git push -u origin main
```

(Primero crea el repositorio vacío `miagenda-barber` en tu GitHub.)

## Paso 4. Importar en Vercel

1. Entra a [vercel.com](https://vercel.com) > **Add New > Project** e importa tu
   repositorio de GitHub.
2. Antes de darle Deploy, en **Environment Variables** agrega estas dos variables
   (los valores están en Supabase > tu proyecto > **Settings > API**):

| Nombre | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | La **Project URL** de Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | La clave **anon public** de Supabase |

3. Dale **Deploy**. Al terminar, Vercel te da tu enlace público, algo como
   `https://miagenda-barber.vercel.app`. Ese ya es tu sistema en internet.

> Para probar en tu computadora: copia `.env.example` como `.env.local`, pon tus dos
> valores, corre `npm install` y luego `npm run dev`.

## Paso 5. Dar de alta la primera barbería

1. Entra a tu sistema en `/login` con tu correo de administrador. Te lleva a `/admin`.
2. En **Afiliar barbería nueva** escribe el nombre (el enlace/slug se crea solo),
   logotipo si tiene, color y mensualidad. Dale **Afiliar barbería**.
   Queda con horario lunes a sábado 10:00–20:00 y domingo cerrado; el dueño lo ajusta
   desde su panel.
3. Crea el usuario del dueño: en Supabase > **Authentication > Users > Add user**,
   con el correo y contraseña que le vas a dar al dueño. Marca **Auto Confirm User**
   y copia su **UUID**.
4. De regreso en tu panel `/admin`, en la tarjeta de esa barbería pega el UUID en el
   campo **UUID del usuario dueño** y dale **Ligar dueño**.
5. El dueño ya puede entrar en `/login` con su correo y contraseña: llega directo a
   su panel, donde pone sus servicios, barberos y horario, y descarga su código QR.

## Cómo lo usa cada quien

- **Tú (admin):** `/admin` — afiliadas, pagos del mes, quién debe, suspender al que
  no pague (su página de reservas deja de funcionar al instante).
- **La barbería:** `/panel` — su agenda del día con botones de WhatsApp y llamada
  para recordar la cita, servicios, barberos, horario, bloqueos y su QR.
- **El cliente:** el enlace `https://TU-DOMINIO/b/nombre-de-la-barberia` o escaneando
  el QR impreso en el local. Sin registro, solo nombre y teléfono.

## Notas importantes

- **Dominio propio (opcional):** en Vercel > tu proyecto > **Settings > Domains**
  conectas tu dominio (ej. `miagendabarber.com`). Los enlaces y QR se generan con el
  dominio desde el que se abre el panel, así que al conectar tu dominio quedan
  correctos automáticamente.
- **Plan gratis de Supabase:** si el proyecto pasa ~1 semana sin uso, se pausa solo.
  Ya con barberías pagando, sube al plan Pro o entra seguido para mantenerlo despierto.
- **Seguridad:** la clave `anon` es pública por diseño; la protección real la hacen las
  políticas RLS del `schema.sql`. Nunca pongas la clave `service_role` en este proyecto.
- **Recordatorios:** el botón de WhatsApp de la agenda abre WhatsApp con el mensaje ya
  escrito; el envío automático por API de WhatsApp se puede agregar después.
