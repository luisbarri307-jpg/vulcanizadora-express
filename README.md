> Estado actual: consulta [docs/ESTADO-ACTUAL.md](docs/ESTADO-ACTUAL.md). El inicio público y los registros conectados son nuevos; la demostración anterior sigue en /demo.html.

# Taller_Express — Nuevo proyecto

Este es el proyecto abierto en Antigravity:

`C:\Users\luisb\OneDrive\Documentos\Taller_Express`

La aplicación es nueva e independiente. No utiliza estilos, código, datos de clientes, credenciales ni conexiones de Vulcanizadora Express.

## Ver la aplicación

Mientras el servidor está encendido: http://127.0.0.1:5190/

Para iniciarla otro día, abre una terminal en esta carpeta:

```powershell
npm run dev
```

También puedes abrir `INICIAR.cmd`. Si el puerto 5190 ya está ocupado por esta aplicación, abre la dirección anterior; no hace falta iniciar otro servidor.

## Qué puedes probar ahora

- Centro de control con cifras calculadas de los registros de ejemplo.
- Vehículos: registrar, buscar y consultar historial.
- Órdenes: crear y avanzar por ocho etapas, con autorización antes de reparar.
- Cotizaciones: registrar y simular autorización o rechazo.
- Agenda: citas de 30 minutos, validación de traslapes y cancelación.
- Inventario: entradas y consumo, sin existencias negativas.
- Reportes y caja: ingresos, gastos y balance por mes, exportación JSON.
- Avisos internos: lectura y novedades de la demo.
- Estudio 3D real: arrastrar para girar, flechas con el visor enfocado y restablecer vista.

Los datos son ficticios y se guardan en el navegador con una clave propia. Se incluye un registro `QA` usado para comprobar el guardado cuando se pruebe en el navegador de entrega. No uses esta demo para almacenar información real de clientes.

## Qué sigue pendiente

Esta entrega es la nueva base visual y funcional local, no el sistema de producción terminado. Faltan autenticación y roles en servidor; D1/Drizzle propios; integraciones Supabase Auth, Resend y Mercado Pago; IA conectada y supervisada; PWA y pruebas completas con infraestructura propia. El asistente muestra explícitamente que no está conectado. La caja no calcula impuestos ni sustituye contabilidad fiscal.

## Archivos principales

- `src/main.tsx`: pantallas, navegación y formularios.
- `src/style.css`: diseño Deportivo Premium y adaptación a pantallas.
- `src/CarStage.tsx`: escena 3D con carga diferida y liberación de recursos.
- `src/domain.mjs`: reglas de agenda, órdenes, inventario e importes.
- `tests/domain.test.mjs`: pruebas de esas reglas.
- `docs/DIRECCION.md`: decisiones y alcance.
- `docs/VERIFICACION.md`: resultados y límites de las comprobaciones.

```powershell
npm test
npm run build
npm run check
```

## Modelo 3D y documentación

«Car Concept», Eric Chadwick / Darmstadt Graphics Group GmbH, 2024, CC BY 4.0. Fuente: https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept

Se adaptaron pintura e iluminación para esta presentación. El modelo no representa ningún automóvil de un cliente. Se conservan los créditos y condiciones en `public/models/LICENCIA.md` y `public/models/LOGOS.txt`. Las marcas del modelo pertenecen a sus titulares y no indican relación comercial con el taller.

Base técnica: documentación oficial de [Vite](https://vite.dev/guide/) y [Three.js](https://threejs.org/docs/).

## Última ronda de correcciones

15 pruebas automáticas aprobadas. Validación de fechas reales y bahías; límites de inventario; comprobación de datos locales antes de cargarlos. El menú móvil mantiene sus controles estables y no permite enfocar enlaces ocultos. Las notas de revisión se conservan al navegar y recargar, y se copian a la orden que abras desde el asistente. Esto no activa la IA.

Para comprobar futuras modificaciones, usa `npm run check`. Los detalles de pruebas en navegador están en `docs/VERIFICACION.md`.

