# Estado verificado — 25 de noviembre de 2026

Proyecto: C:\Users\luisb\OneDrive\Documentos\Taller_Express.
Respaldo previo al inicio público: private-backups/taller-before-public-home-20261125 en el espacio de Codex.

## Abrir
Ejecutar INICIAR.cmd en esta carpeta; abrir http://127.0.0.1:5190.
npm run dev sirve la interfaz y API juntas. npm run build compila; npm run preview sirve la compilación con la API.
Publicada y verificada: https://taller-express-20.vercel.app/ (Vercel). El entorno local sigue disponible para desarrollar.

## Entregado
- Inicio público negro/naranja, imagen original generada, servicios y accesos por perfil.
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
2. Configurar/verificar correo transaccional de Supabase y URL de retorno. La entrega de confirmaciones a usuarios reales NO está probada. El proveedor predeterminado puede restringir destinatarios; no se debe afirmar que el alta pública completa está verificada.
3. Publicación completada con HTTPS y funciones /api. Proyecto Vercel prj_UWvdPCtKRHIphoqZ0mWMiqqtpwb7; despliegue dpl_AZiC4KTcUiZdPcMPcUQZaSggUneU en estado READY.
4. Las sesiones ya funcionan sin memoria compartida. El límite adicional de intentos de esta aplicación es por instancia; Supabase también aplica sus límites de Auth. Revisar límites compartidos antes de un uso de alto volumen.
5. Migrar por separado los otros módulos de demostración a operación real (agenda, cotizaciones, inventario, caja, notificaciones). IA, pagos y correo comercial no están activados.
6. El visor 3D conserva el modelo conceptual y atribución; optimizar sus 11.8 MB antes de publicación. Su carga dinámica genera advertencia de fragmento grande, no error de compilación.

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
- Pendiente de intervención del propietario: el navegador solicita iniciar sesión en Supabase para configurar URL de retorno y revisar el envío de confirmación. No se han deshabilitado verificaciones de correo ni creado contraseñas para el propietario.
