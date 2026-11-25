> Histórico. Para la revisión con Supabase del 25/11/2026, consulta [ESTADO-ACTUAL.md](ESTADO-ACTUAL.md).

# Verificación — 24 de noviembre de 2026

## Comprobado
- TypeScript y compilación de producción correctos.
- Siete pruebas de dominio: importes, caja, conflictos de cita, cancelación, autorización de reparación, etapa terminal e inventario no negativo.
- Navegador real sobre servidor de producción local, puerto 5190.
- Formulario de agenda rechazó una cita solapada con mensaje visible.
- Creación de OT-004 «QA · revisión de demostración» y conservación tras recargar.
- Consumo y reposición de una balata, con stock regresando de 2 a 1 y de 1 a 2.
- Búsqueda sin resultados mostró un estado vacío explícito.
- Visor WebGL cargó el modelo y mostró iluminación/materiales.
- Revisión visual en escritorio 1440 × 900 y móvil 360 × 800; comprobación de anchura en tablet 768.
- Sin errores de consola en la sesión de prueba.

## Límites
Los flujos son locales. No se han validado integraciones de nube, pagos, correo, autenticación, usuarios simultáneos, ni datos reales. No hay despliegue público de esta versión. La biblioteca 3D genera un aviso de tamaño de fragmento (~716 KB sin compresión); se carga separada del módulo principal. El modelo es un archivo de aproximadamente 11.8 MB y conviene optimizarlo para una futura publicación.

## Diseño
Se conservaron negro grafito y naranja, con nueva marca, tipografía, distribución y CSS. La profundidad (materiales, iluminación y sombras) responde a la instrucción del usuario de evitar una interfaz plana. No se copió la página anterior.

La revisión estilística automática señaló gradientes y sombras. Se conservan como excepción deliberada: el usuario pidió profundidad y rechazó un resultado plano. También se conservan cifras de dos dígitos y placas monoespaciadas como parte del lenguaje automotriz. La inspección visual se realizó mediante navegador controlado, no mediante un segundo navegador automático.

## Segunda ronda — continuación del proyecto

- Respaldo previo: commit `8ef072f`.
- Tres pruebas nuevas reprodujeron fallos y fallaron antes de corregirlos: fechas imposibles, recurso inexistente e inventario no entero/no finito/desbordado. Las tres pasan después de la corrección.
- Cinco pruebas de almacenamiento: recuperación de la versión anterior, notas persistentes, JSON/versiones inválidas, registros incompletos y referencias/IDs/importes dañados. La validación no escribe ni altera los registros originales rechazados.
- Total actual: **15 pruebas aprobadas**; TypeScript y compilación correctos.
- Se eliminó el desplazamiento animado del menú móvil para mantener estables los objetivos de clic; el foco no desplaza la página al abrirlo. Navegación comprobada en los nueve destinos adicionales a Agenda, todos mostrando el encabezado esperado.
- Anchura 360: todas las vistas recorridas sin desbordamiento horizontal (contenido de 345 o 360 px). Tablet 768: contenido 753 px. Escritorio 1440 × 900: revisión visual del centro de control y modelo 3D.
- Borrador ficticio de revisión guardado; cambio a Vehículos; regreso y recarga; formulario de nueva orden recibió las mismas observaciones.
- Servicio compuesto solo de espacios fue rechazado con mensaje visible.
- Sin errores en la consola de esta sesión.
- Archivos confirmados en el explorador de Antigravity, proyecto `Taller_Express`.

Próxima fase: formularios y permisos de operación real en un servidor independiente; conexión de infraestructura propia y después pruebas de integración. No se reutilizan secretos ni datos de Vulcanizadora Express.

