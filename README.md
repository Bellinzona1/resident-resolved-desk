# Resident Resolved Desk

## Publicar en Netlify

La configuración está en `netlify.toml`. Consultá [la guía de despliegue](docs/NETLIFY.md) para importar el repositorio, configurar Supabase y habilitar el nuevo dominio de autenticación.

## Suscripción de residentes

Los residentes pagan un abono mensual en pesos con Mercado Pago. La administración vincula su cuenta de Mercado Pago desde **Cobros**. Consultá [la guía de suscripciones](docs/SUSCRIPCIONES.md) para la configuración inicial de la aplicación de Mercado Pago, las variables del servidor y la migración.

Requerimientos de Nexa — MVP

1. Objetivo principal

Crear una aplicación para que propietarios e inquilinos puedan realizar reclamos del edificio de manera directa, y para que la administración pueda recibirlos, gestionarlos y mostrarles su avance.

La idea central sería:

Reclamo → recibido → evaluación → presupuesto → asignación a contratista → trabajo en curso → resuelto.

Sería parecido conceptualmente al seguimiento de un pedido de PedidosYa/Uber, pero aplicado a reclamos y mantenimiento del edificio.

2. Tipos de usuario

Residente

Puede ser:

 Propietario.

 Inquilino.

Cada usuario tiene que estar asociado a:

Edificio → Unidad/departamento → Usuario.

El PDF ya establece que el sistema debe contemplar usuarios, roles y permisos como parte de su arquitectura funcional.

Administrador

Puede:

 ver todos los reclamos;

 cambiar estados;

 asignar contratistas;

 agregar comentarios;

 cargar presupuestos;

 informar avances;

 cerrar reclamos.

Contratista / proveedor

En una primera versión incluso podría no tener usuario propio.

La administración puede simplemente indicar:

Contratista asignado: Plomería X

Más adelante sí podría existir una cuenta específica para proveedores.

3. Login y acceso

Cada propietario/inquilino debe tener:

 email;

 contraseña;

 nombre;

 edificio;

 unidad/departamento;

 rol.

Después de iniciar sesión entra directamente al edificio/unidad que tiene asignada.

Si en el futuro una persona posee varias unidades, debería poder cambiar entre ellas.

4. Dashboard del residente

La pantalla principal debería ser muy simple.

Por ejemplo:

Hacer un reclamo

Botón principal:

+ Nuevo reclamo

Y debajo:

Mis reclamos

Donde vea algo así:

ReclamoEstadoPérdida de agua baño🟠 TrabajandoLuz del pasillo🟡 PresupuestandoAscensor🟢 Resuelto

5. Crear reclamo

Cuando toque Nuevo reclamo, debería completar:

 categoría;

 título;

 descripción;

 ubicación;

 edificio;

 unidad si corresponde;

 fotos/videos;

 fecha.

Categorías posibles:

 Plomería.

 Electricidad.

 Ascensor.

 Espacios comunes.

 Seguridad.

 Limpieza.

 Gas.

 Humedad.

 Otros.

Al enviarlo:

se crea automáticamente un número de reclamo.

Por ejemplo:

Reclamo #1842

Y el usuario recibe:

✅ Tu reclamo fue recibido.

Esto reemplaza en gran medida el flujo actual de recibir mails y tener que organizar todo manualmente.

6. Seguimiento del reclamo

Este parece ser el punto más importante del audio.

Cada reclamo tendría una línea de seguimiento.

Por ejemplo:

✓ Reclamo recibido
↓
✓ Administración revisando
↓
✓ Presupuesto solicitado
↓
✓ Contratista asignado
↓
● Trabajo en curso
↓
○ Finalizado

Algo visual como Mercado Libre/PedidosYa.

7. Estados del reclamo

Yo definiría como mínimo:

Recibido

En revisión

Presupuestando

Pendiente de aprobación

Contratista asignado

Trabajo programado

En proceso

Demorado

Resuelto

Cancelado

Esto permite representar ejemplos que menciona el audio como:

“Todavía no se empezó.”

“Se está presupuestando.”

“El plomero no puede venir.”

“El contratista está trabajando.”

8. Detalle de reclamo

Al entrar a un reclamo, el residente debería ver:

Reclamo #1842
Pérdida de agua — Baño

Estado: En proceso

Fecha: 01/09/2026

Descripción:
Hay una pérdida debajo de la pileta.

Fotos

Seguimiento

01/09 — 10:32
Reclamo recibido.

01/09 — 13:15
Administración revisó el reclamo.

02/09 — 09:20
Presupuesto solicitado a proveedor.

02/09 — 16:40
Plomero asignado.

03/09 — 11:00
Trabajo iniciado.

Así el usuario no tiene que mandar mails o WhatsApps preguntando qué pasó con su reclamo.

9. Panel administrativo

La administración necesita una vista completamente diferente.

Lista de reclamos

Con filtros por:

 edificio;

 unidad;

 propietario/inquilino;

 categoría;

 estado;

 fecha;

 prioridad;

 contratista.

Por ejemplo:

#ReclamoUnidadEstadoContratista1842Pérdida agua4BEn procesoPlomero Pérez1843Luz pasilloPBPresupuestando—1844AscensorGeneralResueltoAscensores SA

10. Gestión administrativa del reclamo

Cuando el administrador entra al reclamo tiene que poder:

 cambiar el estado;

 asignar prioridad;

 escribir comentarios;

 subir archivos/fotos;

 cargar presupuesto;

 asignar proveedor;

 ingresar fecha estimada;

 registrar trabajo realizado;

 marcarlo como resuelto.

Cada cambio debería generar automáticamente un evento en el historial.

Por ejemplo:

Administración cambió el estado de Presupuestando → Contratista asignado.

11. Contratistas

Base de datos simple de proveedores.

Cada contratista podría tener:

 nombre/empresa;

 rubro;

 teléfono;

 email;

 CUIT opcional;

 observaciones;

 edificios donde trabaja.

Ejemplo:

Juan Pérez
Plomería
+54 11 XXXX XXXX

Reclamos:

 #1821 ✅

 #1842 🟠

 #1850 🟡

Esto ya empieza a cubrir la gestión de proveedores que contempla el documento.

12. Notificaciones

El residente debería recibir una notificación cuando:

 se recibe el reclamo;

 cambia de estado;

 se asigna contratista;

 se programa una visita;

 existe una demora;

 se resuelve.

Para el MVP puede ser:

email + notificación dentro de la app.

WhatsApp puede agregarse después.

13. Historial

Esto es importante porque genera trazabilidad.

Nunca simplemente reemplazar el estado anterior.

Guardar:

 quién hizo el cambio;

 estado anterior;

 estado nuevo;

 fecha;

 comentario;

 archivo/foto asociado.

Así queda una verdadera base de datos histórica de mantenimiento del edificio.

14. Edificios y unidades

El administrador debería poder administrar:

Edificio

 nombre;

 dirección;

 cantidad de unidades;

 administrador;

 proveedores.

Unidad

 número/departamento;

 propietario;

 inquilino;

 usuarios autorizados.

La estructura debería seguir algo parecido a la arquitectura conceptual del documento:

Persona → Unidad → Edificio → Servicios → Mantenimiento → Proveedores.

Esto es importante para que después puedan sumar múltiples edificios sin reconstruir todo.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/0604c034-e682-4e26-9177-87f810f9151c).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
