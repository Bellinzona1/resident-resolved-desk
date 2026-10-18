# Suscripción de residentes en pesos

Los residentes pagan un abono mensual en pesos argentinos con Mercado Pago (Suscripciones). La administración vincula desde Nexa la cuenta de Mercado Pago donde recibe los cobros. Mercado Pago cobra cada mes de forma automática, y Nexa usa el estado de cada suscripción para habilitar la carga de reclamos.

## Funcionamiento

1. Un administrador entra a **Cobros** y toca **Vincular con Mercado Pago**. Inicia sesión en Mercado Pago, autoriza a Nexa y vuelve a Cobros con la cuenta vinculada.
2. Activa la suscripción mensual, carga el monto en pesos y la descripción que ve el residente en Mercado Pago. El cobro no se puede activar sin una cuenta vinculada.
3. Desde ese momento, un residente sin suscripción activa no puede usar Nexa: cualquier pantalla lo lleva a **Mi suscripción**, y el menú solo muestra esa opción. Puede unirse a su unidad con una invitación (`/unirse`) y cerrar sesión.
4. En **Mi suscripción**, el residente confirma el email de su cuenta de Mercado Pago y presiona **Pagar con Mercado Pago**. Nexa crea la suscripción en la cuenta vinculada y lo redirige al checkout de Mercado Pago.
5. Al terminar, Mercado Pago lo devuelve a `/suscripcion`. Nexa consulta el estado en Mercado Pago durante unos segundos; además, el webhook actualiza el estado cuando Mercado Pago lo notifica.
6. Con la suscripción en estado **Activa** (`authorized`), el residente usa Nexa normalmente. Puede cancelarla desde la misma pantalla; Mercado Pago deja de cobrar.

En **Cobros**, la administración ve la cuenta vinculada y el estado de cada residente: activa, pago pendiente, pausada, cancelada o sin suscripción.

## Reglas

- El cobro es por persona, no por unidad. Quien tiene varias unidades paga una sola suscripción.
- Las cuentas con rol `admin` nunca pagan.
- Hay una sola cuenta de Mercado Pago vinculada, igual que el modelo actual de una administración. Para cambiarla, primero hay que desvincular la actual.
- **Desvincular** cancela en Mercado Pago las suscripciones vigentes y desactiva el cobro: nadie sigue pagando a una cuenta que Nexa ya no controla y nadie queda bloqueado. Si Mercado Pago ya había revocado el acceso, Nexa no puede cancelarlas y lo avisa para revisarlas en Mercado Pago.
- Si la cuenta desvincula a Nexa desde Mercado Pago, el webhook lo detecta, lo confirma con Mercado Pago y desactiva el cobro.
- La autorización dura 180 días. Nexa la renueva sola en los últimos 15 días. Si no puede renovarla, la administración tiene que vincular la cuenta de nuevo.
- El cobro arranca **desactivado**. Aplicar la migración no cambia nada hasta que un administrador vincule una cuenta y lo active.
- Solo el estado `authorized` habilita el uso. Pendiente, pausada o cancelada no lo habilitan.
- Un cambio de monto aplica a las suscripciones nuevas. Las activas conservan el monto con el que se suscribió cada residente.
- La regla se aplica en la base de datos, no solo en la pantalla: sin suscripción activa, un residente no puede crear ni leer reclamos, su historial, sus fotos ni sus notificaciones. Edificios, unidades y membresías siguen visibles para la pantalla de suscripción.
- Los tokens de Mercado Pago se guardan en una tabla que solo puede leer el servidor; ni siquiera los administradores los ven. Las suscripciones también las escribe solo el servidor, y su estado siempre se vuelve a leer desde la API de Mercado Pago.
- Lovable Cloud no entrega la clave `service_role` de Supabase. El servidor se identifica ante la base con una clave propia, `NEXA_SERVER_KEY`. La base guarda solo su huella SHA-256 y únicamente las funciones `server_*`, que exigen esa clave, pueden escribir la cuenta vinculada y las suscripciones.

## Configuración inicial (una sola vez, la hace quien publica Nexa)

La "aplicación" es el registro de Nexa en Mercado Pago: de ahí salen las claves que permiten mostrar el botón **Vincular con Mercado Pago**. Se crea una sola vez para todo Nexa, con la cuenta de Mercado Pago de quien publica Nexa. Los administradores no crean aplicaciones. La cuenta que crea la aplicación no recibe los cobros: los cobros van a la cuenta que un administrador vincula en Cobros, que puede ser la misma u otra.

1. Ingresá a [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app) con tu cuenta y abrí **Tus integraciones → Crear aplicación**.
2. Completá los datos: nombre (por ejemplo, `Nexa`); solución de pago **Pagos online**; a la pregunta de si usás una plataforma de e-commerce, **No**; producto **Suscripciones**.
3. En **Producción → Credenciales de producción**, activá las credenciales: rubro, sitio web (el dominio publicado de Nexa) y aceptación de términos. Ahí están el **Client ID** y el **Client Secret**.
4. En **Editar datos**, dentro de la configuración avanzada:
   - **URL de redireccionamiento**: `https://TU-DOMINIO/cobros`. Tiene que coincidir exactamente con el dominio desde el que el administrador abre Nexa; si usás más de un dominio, configurá `APP_URL`.
   - La opción de PKCE puede quedar en **Sí** o en **No**: Nexa siempre usa PKCE (S256), porque Mercado Pago puede exigirlo aunque la aplicación lo tenga desactivado.
   - En los permisos de la aplicación dejá marcados lectura, **acceso offline** y escritura (vienen así por defecto). El acceso offline permite renovar la autorización sin que el administrador vuelva a vincular.
5. En **Webhooks → Configurar notificaciones**, cargá `https://TU-DOMINIO/api/mercadopago/webhook` y seleccioná los eventos de **Planes y suscripciones** (`subscription_preapproval` y `subscription_authorized_payment`) y de **Vinculación de aplicaciones** (`mp-connect`). Guardá y copiá la **clave secreta**.
6. Cargá en el servidor el Client ID, el Client Secret y la clave secreta del webhook (ver la tabla).
7. Para probar sin dinero real, usá [cuentas de prueba](https://www.mercadopago.com.ar/developers/es/docs/your-integrations/test/accounts): vinculá desde Cobros una cuenta de prueba vendedora y pagá como residente con otra cuenta de prueba compradora. No se pueden mezclar cuentas reales y de prueba.

Mercado Pago necesita un dominio público para volver a Nexa y enviar el webhook; `localhost` no funciona.

## Variables de entorno del servidor

Son secretas y se usan solo en el servidor. Nunca les pongas el prefijo `VITE_`.

| Variable | Valor |
| --- | --- |
| `MP_CLIENT_ID` | Client ID de la aplicación de Mercado Pago. |
| `MP_CLIENT_SECRET` | Client Secret de la aplicación. |
| `MP_WEBHOOK_SECRET` | Clave secreta del webhook. Con esta variable, Nexa rechaza notificaciones sin firma válida. |
| `NEXA_SERVER_KEY` | Clave propia del servidor de Nexa para escribir cobros en la base. Su huella SHA-256 está en la migración `20261018180000_billing_server_key.sql`; la clave en sí no está en el repositorio. |
| `APP_URL` | Opcional. Dominio público, por ejemplo `https://TU-SITIO.netlify.app`. Si falta, se usa el dominio desde el que se abrió Nexa. |

El servidor también usa `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`, que ya están configuradas. No hace falta la clave `service_role`.

- **Netlify**: agregá las variables con el ámbito **Functions** únicamente y volvé a desplegar.
- **Lovable** (si publicás desde ahí): agregalas como secretos del proyecto.

Para cambiar `NEXA_SERVER_KEY`: generá una clave aleatoria larga (por ejemplo, `openssl rand -hex 32`), cargala en el servidor y actualizá la huella en la base con `UPDATE public.nexa_server_key SET key_hash = sha256(convert_to('LA-CLAVE-NUEVA', 'UTF8')) WHERE id;`.

Los administradores no necesitan nada de esto: solo tocan **Vincular con Mercado Pago**.

## Migraciones

`supabase/migrations/20261018120000_resident_subscriptions.sql` (aplicada por Lovable):

- Crea `mercadopago_connection` (la cuenta vinculada y sus tokens, sin acceso desde el navegador), `billing_settings` (una sola fila: activado, monto en ARS y descripción) y `resident_subscriptions` (una fila por suscripción de Mercado Pago).
- Crea `has_paid_access(uuid)` y reemplaza la política **crear reclamo propio** de `claims` para exigir una suscripción activa cuando el cobro está activado.
- Crea `set_billing_settings` (solo administradores; exige cuenta vinculada para activar), `admin_mercadopago_status` (cuenta vinculada, sin tokens) y `admin_resident_subscriptions` (listado para administración).

`supabase/migrations/20261018180000_billing_server_key.sql` (aplicada por Lovable):

- Crea `nexa_server_key` con la huella de `NEXA_SERVER_KEY`, sin acceso desde el navegador.
- Crea las funciones `server_*` con las que el servidor lee y escribe la cuenta vinculada y las suscripciones. Todas rechazan llamadas sin la clave.

`supabase/migrations/20261018200000_paid_access_reads.sql` (pendiente de aplicar):

- Exige suscripción activa, con el cobro activado, para leer reclamos, historial, fotos y notificaciones (`has_paid_access`). No cambia nada para administradores ni con el cobro desactivado.

Después de aplicarlas, configurá la aplicación de Mercado Pago y las variables, desplegá y hacé una prueba completa con cuentas de prueba antes de vincular la cuenta real.

## Demo

En el modo demo hay una cuenta de Mercado Pago de ejemplo ya vinculada, el cobro aparece activado con un monto de ejemplo y el pago se simula: no se contacta a Mercado Pago. El estado se guarda en `localStorage` de este navegador.

## Verificación local

```sh
npm install --prefix /tmp/nexa-db-check --no-package-lock @electric-sql/pglite
node tests/resident-subscriptions.mjs /tmp/nexa-db-check/node_modules/@electric-sql/pglite/dist/index.js
node tests/mercadopago-signature.mjs
```

El primer test ejecuta todas las migraciones en PostgreSQL temporal, con los permisos por defecto de Supabase. Cubre: cobro desactivado por defecto, cuenta vinculada obligatoria para activar, tokens inaccesibles para los usuarios, configuración solo para administradores, escritura de suscripciones solo desde el servidor, bloqueo de reclamos sin suscripción autorizada, acceso por persona, privacidad entre residentes y el listado de administración. El segundo verifica la firma de los webhooks y la URL de autorización de Mercado Pago.
