# Activar Google y la revisión de fotos

## Acceso con Google

1. En [Google Auth Platform](https://console.cloud.google.com/auth/clients), crea un cliente OAuth de tipo **Aplicación web** en el proyecto de Taller Express. Configura la pantalla de consentimiento si Google la solicita.
2. Agrega `https://taller-express-20.vercel.app` como origen autorizado y `https://tzgnunvnwducgzhdckdk.supabase.co/auth/v1/callback` como URI de redirección autorizado.
3. En [el proveedor Google de Supabase](https://supabase.com/dashboard/project/tzgnunvnwducgzhdckdk/auth/providers), activa Google y guarda el ID y el secreto de cliente.
4. En [la configuración de URL de Supabase](https://supabase.com/dashboard/project/tzgnunvnwducgzhdckdk/auth/url-configuration), agrega `https://taller-express-20.vercel.app/api/google` a las URL de redirección. Si haces pruebas locales, agrega también `http://127.0.0.1:5190/api/google`.
5. Prueba **Continuar con Google** con una cuenta de prueba. La aplicación abre el panel según el rol de Supabase.

[Guía de Google para Supabase Auth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## Revisión de fotos

El detector COCO-SSD de TensorFlow.js se ejecuta en el servidor. Descarga los pesos públicos al inicializarse y procesa cada foto en memoria. La app guarda las fotos aprobadas con su servicio. El cliente, el trabajador asignado y administración pueden consultarlas.

Si se configura otra instalación, aplica `supabase/photo-detector-access.sql` después de `supabase/service-photos.sql`. Genera un valor aleatorio de 32 bytes en hexadecimal para `PHOTO_APPROVAL_KEY`, guárdalo como variable sensible en el servidor y registra únicamente su SHA-256 en `private.photo_detector_key.key_hash`. El hash se calcula sobre el texto UTF-8 de la clave hexadecimal.

Prueba con una foto en la que el auto sea el sujeto principal y con una imagen sin autos. Las solicitudes sin foto siguen disponibles. La clasificación automática puede equivocarse.

[Modelo de detección de objetos de TensorFlow.js](https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd)
