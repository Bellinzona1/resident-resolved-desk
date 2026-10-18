# Publicar Nexa en Netlify

La aplicación usa TanStack Start y Nitro. Netlify publica los archivos de `dist` y ejecuta el servidor generado en `.netlify/functions-internal`. La base de datos, usuarios y fotos siguen en el proyecto actual de Supabase/Lovable Cloud.

## 1. Importar el repositorio

En [Netlify](https://app.netlify.com/start), importá desde GitHub el repositorio `Bellinzona1/resident-resolved-desk` y seleccioná la rama `main`.

El archivo `netlify.toml` configura estos valores:

| Campo | Valor |
| --- | --- |
| Base directory | Raíz del repositorio, sin subcarpeta |
| Build command | `bun install --frozen-lockfile && npm run build:netlify` |
| Publish directory | `dist` |
| Node.js | `24` |
| Bun | `1.3.14` |
| Nitro preset | `netlify` |

No agregues un adaptador adicional de TanStack ni un redirect `/* /index.html 200`: Nitro ya prepara la función que atiende las rutas, incluyendo los links de invitación. Publicar solamente `dist` mediante arrastrar y soltar no incluye el servidor; usá la integración con GitHub.

## 2. Variables de entorno

Antes del primer deploy, agregá estas variables en la configuración de variables de entorno de Netlify. Copiá los valores del `.env` actual del proyecto; `.env.example` contiene únicamente la plantilla.

| Variable | Valor |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://unfdmdovfedknepcrfew.supabase.co` |
| `SUPABASE_URL` | El mismo valor anterior |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | La clave **pública** del `.env` actual |
| `SUPABASE_PUBLISHABLE_KEY` | La misma clave pública anterior |

Habilitá los ámbitos **Builds** y **Functions** si tu plan permite seleccionarlos. El frontend incorpora las variables `VITE_*` al compilar; cambiarlas requiere un nuevo deploy. No hace falta configurar una conexión PostgreSQL, ejecutar migraciones durante el build ni trasladar los datos. No agregues claves `service_role`, claves `sb_secret_` ni `LOVABLE_DB_MIGRATION_URL` al frontend.

Para cobrar la suscripción de residentes, agregá además `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` y, opcionalmente, `APP_URL`, con el ámbito **Functions** únicamente y sin prefijo `VITE_`. Ver [la guía de suscripciones](SUSCRIPCIONES.md).

No establezcas `NODE_ENV=production` durante la instalación: las herramientas de compilación están en `devDependencies`.

## 3. Autorizar el nuevo dominio para el login

Cuando Netlify asigne la dirección definitiva, por ejemplo `https://TU-SITIO.netlify.app`, configurá ese origen en el servicio de autenticación del proyecto:

- **Site URL**: `https://TU-SITIO.netlify.app`.
- **Redirect URLs**: `https://TU-SITIO.netlify.app/inicio`, `https://TU-SITIO.netlify.app/unirse` y `https://TU-SITIO.netlify.app/unirse?codigo=*`.
- Conservá las URLs de Lovable y desarrollo que sigas utilizando. Los previews de Netlify requieren su propia autorización si vas a probar el login desde ellos.

Si gestionás la base desde Lovable, podés pedirle:

> Voy a publicar Nexa en https://TU-SITIO.netlify.app usando la misma base. Configurá ese dominio para la autenticación, los enlaces de confirmación de email y el retorno del login con Google. Conservá el parámetro codigo de las invitaciones y los dominios de Lovable que ya uso. Verificá también que Google admita el nuevo dominio externo.

El comando `build:netlify` configura `VITE_AUTH_PROVIDER=supabase`: Google usa directamente Supabase, ya que Netlify no tiene la ruta `/~oauth/initiate` de Lovable. Los builds normales conservan el flujo de Lovable. El proveedor Google debe estar habilitado en Supabase con credenciales válidas y su callback autorizado; verificá el login con el dominio definitivo. El login con email y contraseña sigue usando Supabase directamente.

Los links de invitación toman el dominio desde el que se abre Nexa. Generá las invitaciones definitivas desde el sitio publicado.

## 4. Comprobar el deploy

1. Abrí `/auth` directamente y refrescá la página: debe cargar sin un error 404/500.
2. Ingresá con una cuenta real y comprobá el panel de administración.
3. Creá una invitación y abrila desde otro navegador o celular.
4. Registrá al residente, confirmá su email y verificá que conserve el código y pueda unirse a su unidad.
5. Creá un reclamo con foto y comprobá que la administración pueda verlo y cambiar su estado.
6. Si usás Google, probá el circuito completo desde el dominio de Netlify.

## Compilación local

Con Node.js 24 y Bun 1.3.14:

```sh
bun install --frozen-lockfile
npm run build:netlify
```

El resultado debe incluir `dist/assets` y `.netlify/functions-internal/server/server.mjs`. Estos archivos se generan durante el build y no se suben a Git. El proyecto usa `bun.lock` para fijar las dependencias; no lo elimines al importar en Netlify.

## Referencias

- [Nitro en Netlify](https://nitro.build/deploy/providers/netlify)
- [Lovable: publicar TanStack Start fuera de Lovable](https://docs.lovable.dev/tips-tricks/external-deployment-hosting)
- [Variables de entorno de Netlify](https://docs.netlify.com/build/configure-builds/environment-variables/)
- [URLs de retorno de Supabase](https://supabase.com/docs/guides/auth/redirect-urls)
