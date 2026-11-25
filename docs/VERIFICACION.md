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
