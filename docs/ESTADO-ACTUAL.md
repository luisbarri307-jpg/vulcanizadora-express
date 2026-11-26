# Estado verificado — 25 de noviembre de 2026

Proyecto: C:\Users\luisb\OneDrive\Documentos\Taller_Express.
Respaldo previo al inicio público: private-backups/taller-before-public-home-20261125 en el espacio de Codex.

## Abrir
Ejecutar INICIAR.cmd en esta carpeta; abrir http://127.0.0.1:5190.
npm run dev sirve la interfaz y API juntas. npm run build compila; npm run preview sirve la compilación con la API.
Publicada y verificada: https://taller-express-20.vercel.app/ (Vercel). El entorno local sigue disponible para desarrollar.

## Entregado
- Inicio público negro/naranja, fotografías reales de referencia con créditos, servicios y accesos por perfil.
- Cliente: vehículos, solicitudes y seguimiento guardados en Supabase.
- Trabajador: solicitudes asignadas y datos de esos vehículos; actualización de estado.
- Administrador: consulta de personas/solicitudes, asignación de trabajador, cambio cliente/trabajador.
- Las cuentas públicas siempre nacen como cliente. El correo de administrador indicado por el propietario tiene una reserva privada que se activa una sola vez tras verificar su correo.
- Sesión con token firmado de Supabase en cookie HttpOnly, SameSite y Secure en HTTPS, validado contra Auth en cada petición. No usa localStorage. Caduca como máximo en una hora y requiere iniciar sesión de nuevo; no depende de la memoria de una sola instancia.
- Demostración anterior conservada en /demo.html, con sus datos locales y CSS independientes. Sus módulos no deben confundirse con los registros reales.
- Base independiente: https://supabase.com/dashboard/project/tzgnunvnwducgzhdckdk/editor
  Tablas: profiles (perfiles), vehicles (vehículos), service_requests (solicitudes). Usuarios de acceso en Authentication > Users.

## Evidencia
- 24 pruebas unitarias aprobadas; TypeScript y compilación aprobados.
- Inicio de sesión real de tres cuentas ficticias temporales.
- API: vehículo y solicitud guardados; asignación por administrador; cambio de estado por trabajador; relectura del cliente.
- Navegador: vehículo QA-UI-1125 creado mediante el formulario y conservado tras recargar.
- Permisos: cliente no cambia perfiles/estado; trabajador ve un vehículo asignado, pero no el segundo sin asignar; administrador cambia cliente/trabajador; no permite autoproclamarse administrador.
- Navegador: los tres apartados muestran sus controles; “Tu espacio” desplaza a los accesos y ya no se confunde con el login.
- Cuentas, sesiones y registros ficticios eliminados al terminar las pruebas; no se conservan contraseñas de prueba en el proyecto.
- npm audit --omit=dev: cero vulnerabilidades en la revisión de esta implementación.
- Asesor Supabase: sin avisos de RLS; advertencia de protección de contraseñas filtradas deshabilitada. Revisar disponibilidad/costo antes de activarla:
  https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

## Pendientes antes de abrir a usuarios reales
1. Crear la cuenta del propietario con su contraseña elegida por él y confirmar su correo. No se creó una contraseña en su nombre.
2. Verificar correo transaccional de Supabase. La URL de retorno ya está guardada y verificada como https://taller-express-20.vercel.app/. La entrega de confirmaciones a usuarios reales NO está probada. El proveedor predeterminado puede restringir destinatarios; no se debe afirmar que el alta pública completa está verificada.
3. Publicación completada con HTTPS y funciones /api. Proyecto Vercel prj_UWvdPCtKRHIphoqZ0mWMiqqtpwb7; despliegue dpl_AZiC4KTcUiZdPcMPcUQZaSggUneU en estado READY.
4. Las sesiones ya funcionan sin memoria compartida. El límite adicional de intentos de esta aplicación es por instancia; Supabase también aplica sus límites de Auth. Revisar límites compartidos antes de un uso de alto volumen.
5. Migrar por separado los otros módulos de demostración a operación real (agenda, cotizaciones, inventario, caja, notificaciones). IA, pagos y correo comercial no están activados.
6. El visor 3D conserva el modelo conceptual y atribución; modelo optimizado de 1.51 MB (antes 11.78 MB). Su carga dinámica genera advertencia de fragmento grande, no error de compilación.

## Archivos
src/main.tsx: interfaz pública y portales.
src/public.css: diseño nuevo.
lib/workshop.mjs: autenticación, sesión y acceso a datos. server.mjs: servidor local. api/[route].js: entrada para Vercel.
supabase/*.sql: cambios aplicados mediante migraciones al proyecto independiente.
src/demo.tsx y src/style.css: demostración anterior conservada.


## Publicación y validaciones adicionales
- Dirección pública comprobada sin sesión de Vercel: https://taller-express-20.vercel.app/
- HTTP 200 para inicio, API de sesión y modelo 3D. Visor 3D renderizado y revisado en navegador.
- Inicio de sesión real por HTTPS con cuenta ficticia, cookie Secure, escritura/lectura y permisos comprobados.
- Envíos simultáneos de dos variantes de placa: una escritura correcta y un HTTP 409. La placa se normaliza sin guiones/espacios y en mayúsculas; unicidad por cliente.
- Envíos simultáneos de la misma solicitud: una escritura y un HTTP 409; solo un servicio abierto por vehículo/tipo.
- Validación compartida página/servidor de nombre, correo, contraseña, marca/modelo/placa, UUID, catálogo y descripción; rechazo de valores vacíos, nulos, listas y controles invisibles.
- Las reglas de unicidad y campos críticos también se aplican en Postgres.
- La cuenta temporal de publicación y sus registros fueron eliminados; consulta de comprobación devuelve cero cuentas ficticias.
- El propietario inició sesión en Supabase: URL de retorno pública guardada y comprobada tras recargar. Sigue pendiente verificar el envío de confirmación. No se han deshabilitado verificaciones de correo ni creado contraseñas para el propietario.

## Optimización visual — 25 de noviembre de 2026
- Modelo: 11,778,688 a 1,509,908 bytes (87.2% menos); 213,347 a 97,825 triángulos; 109 a 23 primitivas.
- glTF Transform 4.5.1: simplificación 0.45/error 0.001, Meshopt y texturas WebP hasta 1024. Herramienta fuera del proyecto; sin dependencias nuevas de producción.
- Render bajo demanda, pausa fuera de pantalla/pestaña oculta, límite de resolución, sombras reducidas en escritorio y desactivadas en móvil; cancelación de descarga al cerrar.
- Verificado local: carga, cierre y reapertura del modelo; sin errores de consola; 24 pruebas y compilación aprobadas. No equivale a una medición de FPS en todos los dispositivos.
- Fotos reales de referencia: Jae Park (Pexels 8664298) y Erik Mclean (Pexels 27258919). WebP de 118,076 y 73,130 bytes. No son fotos del negocio ni de sus clientes.
- Originales respaldados en private-backups/assets-before-optimization dentro del espacio Codex. No se incluyen los archivos originales sin uso en la nueva publicación.

## Challenger e inicio de sesión — 26 de noviembre de 2026
- Modelo actual: Dodge Challenger R/T de vecarz, licencia CC BY 4.0 incluida en public/models/CHALLENGER-LICENSE.md. Fuente original respaldada en Documents/Codex/model-research.
- Descarga optimizada de 17.48 MB a 1.29 MB; vista exterior e inferior con giro y zoom.
- Limitación verificada visualmente: fondo cerrado, sin chasis/escape/motor detallados; sin puertas/cofre independientes ni animaciones. NO es un Hellcat supercargado. Estas funciones solicitadas siguen pendientes de un modelo adecuado con licencia de publicación.
- Se corrigió validación de correo/perfil en login, revocación de sesión nueva al elegir perfil incorrecto, JSON inválido que devolvía 500 y selección de perfil desconocido por URL.
- 28 pruebas automáticas y compilación aprobadas. Prueba real local contra Supabase: login, sesión, lectura y aislamiento entre los tres roles aprobados con cuentas temporales. No se alteraron cuentas existentes.
- El propietario aún no tiene una cuenta con su correo indicado; no se creó contraseña en su nombre ni se verificó envío de correo.
- Publicación dpl_8c1NyfXsFEDZVMiAVMWHaEPXAeN5 READY; login, sesión, lectura y aislamiento de los tres roles comprobados también en HTTPS público. Cuentas QA eliminadas tras cerrar sesiones; comprobación cero cuentas de prueba restantes.

## Visor interior y exterior — 26 de noviembre de 2026
- Sustituido Challenger por Car Concept con habitáculo completo. Archivo deportivo-interactivo.glb de 1.93 MB; jerarquías y pivotes conservados durante optimización.
- Controles Exterior, Interior, Parte inferior y Abrir/Cerrar puertas. Cámara interior ajustada frente al asiento central, con volante/tablero visibles; giro, zoom y restablecimiento.
- Comprobación visual local de interior y puertas abiertas/cerradas, sin errores de consola. Se conserva la licencia CC BY 4.0 y atribución original.

