# Edificios e invitaciones por unidad

## Circuito de uso

1. Un usuario con rol `admin` entra a **Edificios → Nuevo edificio** y carga nombre, dirección y unidades (una por línea o separadas por comas). Se normalizan y eliminan unidades repetidas. La creación es una única transacción.
2. En la tarjeta del edificio, **Invitar residente** permite elegir una unidad y el tipo de residente: propietario o inquilino.
3. **Generar invitación** crea un código de 12 caracteres y su link `/unirse?codigo=…`. Se puede copiar el link, copiar el código o abrir el menú de compartir del dispositivo.
4. El destinatario ingresa a su cuenta o se registra. La invitación se conserva en el enlace de confirmación del email y en el retorno de Google.
5. Nexa muestra edificio, dirección, unidad y tipo de residente antes de confirmar. El destinatario no elige otra unidad ni cambia el tipo de acceso.
6. **Unirme a esta unidad** habilita el acceso automáticamente. No hay aprobación manual. La unidad queda activa y se pueden crear reclamos.
7. Quien ya tiene una cuenta puede usar **Mi cuenta → Unirme a otra unidad** y luego cambiar la unidad activa desde su cuenta.

## Reglas

- Cada invitación sirve para una persona y vence a los 7 días. Se pueden generar varias invitaciones para la misma unidad.
- La administración puede anular una invitación sin usar. Para reenviar una invitación vencida o anulada, genera otra.
- El canje bloquea la fila de la invitación durante la transacción: dos cuentas no pueden consumir el mismo código.
- Reintentar un canje con la misma cuenta es idempotente. Un código consumido no permite restaurar una membresía que la administración haya eliminado.
- La unidad y el tipo de residente provienen de la invitación en la base, nunca de parámetros suministrados por el residente.
- El código da acceso a quien lo recibe; debe compartirse directamente con la persona invitada. No está ligado a un email específico.
- No existe alta pública de administradores. Una cuenta debe tener el rol `admin` asignado por un operador autorizado.
- Se conserva el modelo existente de una administración: todos los usuarios con rol `admin` gestionan los edificios. La separación entre empresas administradoras es trabajo independiente.

## Activación pendiente en el entorno real

Se preparó `supabase/migrations/20261015210000_unit_invitations.sql`. No se ejecutó en la base remota.

Aplicar esta migración mediante el proceso habitual de migraciones de Supabase, después de las migraciones anteriores y junto con este frontend. El SQL:

- Crea la tabla privada de invitaciones y las funciones para crear edificios, emitir, consultar, canjear y anular invitaciones.
- Elimina la asociación libre de residentes a unidades.
- Elimina la consulta pública de edificios y unidades; residentes ven sus edificios y sus unidades. Los administradores conservan su acceso existente.
- Restituye la ejecución de cuatro funciones auxiliares que las políticas existentes necesitan y que una migración anterior había revocado.

En Supabase Authentication, configurar el dominio publicado como Site URL y permitir los retornos a `/unirse` con el parámetro `codigo`, además de `/inicio`. Para desarrollo, el origen usado es `http://127.0.0.1:5174`.

Los enlaces se generan con el origen actual de la aplicación. Para compartir con otra persona o dispositivo se necesita el dominio publicado; un link de localhost no funciona fuera de esa computadora.

## Demo

Edificios, unidades e invitaciones del demo se guardan en `localStorage` en el navegador actual. Se puede crear un edificio como administrador demo, salir y abrir su invitación como residente demo en ese mismo navegador. El demo representa una sola identidad de residente y no reemplaza las pruebas de concurrencia y permisos de la base.

## Verificación local de la base

El test `tests/unit-invitations.mjs` ejecuta todas las migraciones en PostgreSQL temporal (PGlite), con roles y un esquema de autenticación de prueba. No necesita credenciales ni acceso a Supabase remoto.

```sh
npm install --prefix /tmp/nexa-db-check --no-package-lock @electric-sql/pglite
node tests/unit-invitations.mjs /tmp/nexa-db-check/node_modules/@electric-sql/pglite/dist/index.js
```

Cubre creación atómica, unidades repetidas, rechazo de acciones administrativas por residentes, privacidad del directorio, bloqueo de asociación directa, consulta sin canje, canje idempotente, denegación de una segunda cuenta, vencimiento, anulación y membresía eliminada.
