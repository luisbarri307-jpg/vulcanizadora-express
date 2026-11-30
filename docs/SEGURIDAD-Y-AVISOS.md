# Seguridad y avisos de Taller Express

| Punto | Control revisado |
| --- | --- |
| ID ajeno | Las rutas validan los UUID y consultan con el token del usuario. Las políticas de filas limitan solicitudes, fotos, mensajes y avances a sus participantes autorizados. |
| Registro como administrador | El formulario registra nombre y correo y el rol lo determina la base. La inicialización del propietario requiere el correo confirmado y una entrada privada de un solo uso. |
| Acceso al panel | La página de operación obtiene sus datos desde una API que exige el rol de administrador. |
| Claves en código | La clave `sb_publishable` identifica el proyecto. Los permisos se aplican mediante RLS. Las claves privadas del correo se leen exclusivamente en el servidor. |
| Archivos de entorno en Git | `.env*` está en `.gitignore`. La revisión del historial local no encontró archivos de ese tipo ni coincidencias en la búsqueda de formatos comunes de claves privilegiadas. |
| Importe de cotizaciones | La API y PostgreSQL protegen el importe, concepto, orden y resolución de cotizaciones guardadas. Una cotización nueva empieza como pendiente. |
| Webhook de pago | Esta aplicación no tiene integración de cobros en línea. |
| Concurrencia de cupones | Esta aplicación no tiene cupones. La edición del panel usa una revisión para detectar cambios simultáneos. |
| Intentos de contraseña | El servidor limita los fallos y solicitudes simultáneas por correo e IP en cada instancia. Supabase aplica los límites de su proveedor. La protección adicional contra contraseñas filtradas requiere revisar la configuración del proveedor. |
| Chat del asistente | Las respuestas usan reglas locales y texto renderizado por React. El chat no envía instrucciones a un modelo ni ejecuta acciones del taller por sí solo. |
| Scripts en el perfil | React escapa el texto del perfil. La política de contenido limita scripts a recursos del sitio y evita que otras páginas inserten el panel en un marco. |
| Fotos | La API comprueba JPEG, limita tamaño y reconstruye las imágenes. Se sirven como `image/jpeg` con `nosniff`. |
| SQL | Los valores de formulario se validan y pasan por PostgREST o RPC tipadas. Las funciones nuevas usan consultas estáticas y permisos explícitos. |
| Recuperación de datos | Se revisaron el alcance de permisos y la existencia de la exportación operativa. La recuperación completa requiere una copia independiente y una restauración ensayada en un entorno separado. |
| Historial | El panel guarda en la base una auditoría de revisiones y ya conserva la actividad de los servicios. La API emite eventos de errores sin correos, contraseñas ni tokens. La retención de los registros de Vercel depende del plan y no sustituye el historial de la base. |

## Activar avisos por correo

### Opción Gmail

Usa la cuenta dedicada del taller como remitente. En Google activa la verificación en dos pasos y crea contraseñas de aplicación separadas para Supabase y Vercel si la cuenta ofrece esa opción. Ingresa cada contraseña directamente en su panel de destino.

- Para confirmaciones de registro, configura Supabase Auth con `smtp.gmail.com`, puerto `465`, y la dirección de Gmail del taller tanto para el usuario SMTP como para el remitente.
- En Vercel, configura `GMAIL_SMTP_USER` y `GMAIL_SMTP_APP_PASSWORD` en producción. Los avisos requieren además `SUPABASE_SECRET_KEY` y `CRON_SECRET`. Publica de nuevo después de guardar las variables.
- Aplica `supabase/service-stage-email.sql` y luego `supabase/service-message-email.sql`, si aún no están instaladas. La segunda requiere que la migración de fotos de mensajes ya esté activa.
- Verifica con cuentas de prueba un cambio de estado y un mensaje en cada dirección. Abre el correo para confirmar que el enlace lleva al servicio o a la conversación correcta.

Gmail aplica límites de envío. La cola de avisos usa un identificador de mensaje estable para SMTP. Si la conexión se interrumpe justo después de que Gmail acepte un aviso, un reintento aún puede duplicarlo.

### Opción Resend

Si solo tienes la dirección `taller-express-20.vercel.app`, conserva esa dirección para el sitio. Para enviar avisos reales con Resend necesitas otro dominio cuyo DNS puedas administrar. Puedes verificar un subdominio de un dominio que ya tengas, como `avisos.tudominio.mx`, sin mudar la página web. La dirección de prueba de Resend sirve para comprobar la integración en la cuenta del remitente. Para que el registro por contraseña envíe confirmaciones a clientes, configura también SMTP personalizado en Supabase Auth.

Los cambios de estado avisan al propietario del servicio. Los mensajes del equipo avisan al cliente y los mensajes del cliente avisan al trabajador asignado o a los administradores según el canal. Los avisos por fotos se preparan cuando la imagen se aprueba. La cola entrega únicamente al correo confirmado de una cuenta que conserva acceso a la conversación. El contenido y las fotos se consultan en el portal.

1. Verifica un dominio remitente en Resend y crea una clave con permiso de envío.
2. Configura en Vercel `SERVICE_EMAIL_FROM` con una dirección de ese dominio, `RESEND_API_KEY`, `SUPABASE_SECRET_KEY` y `CRON_SECRET`. Guarda las claves como valores sensibles.
3. Aplica las migraciones de avisos y publica el proyecto con las variables configuradas.
4. Avanza un servicio de prueba de una cuenta con un Gmail de prueba y comprueba la entrega en Resend y en esa bandeja. La aceptación por Resend solo confirma que el proveedor recibió la solicitud.

La cola de Vercel procesa lotes de tres avisos del mismo servicio fuera de la solicitud que guardó el cambio o mensaje. La tarea diaria revisa los avisos pendientes. La cola limita los intentos a cinco por aviso.
