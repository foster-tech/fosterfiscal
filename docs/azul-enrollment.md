# Registro de tarjeta con AZUL

Propuesta para nuevas empresas. El titular de una cuenta creada con Better Auth completa el registro de la tarjeta antes del alta fiscal. Las empresas existentes conservan el acceso. El registro no inicia una venta. Este cambio no realiza cobros, no crea suscripciones y no modifica el límite de emisión.

## Configuración

- Sin AZUL_CARD_MODE o con el valor off, el flujo anterior sigue activo y no consulta la tabla de tarjetas.
- Para homologar, usar una base de datos aislada. Ejecutar migrations/azul_card_enrollment.sql y asignar los permisos de lectura y escritura al usuario de la aplicación. Evitar usar la base de producción para pruebas.
- Configurar AZUL_CARD_MODE=test, AZUL_MERCHANT_ID, AZUL_MERCHANT_NAME, AZUL_MERCHANT_TYPE y AZUL_AUTH_KEY con la información de prueba de AZUL. Configurar BETTER_AUTH_URL con el origen HTTPS de la aplicación y BETTER_AUTH_SECRET en el entorno correspondiente. Usar AZUL_VAULT_KEY con 32 bytes aleatorios codificados en 64 caracteres hexadecimales, de forma independiente por entorno. Nunca publicar claves en el repositorio ni exponerlas al cliente.
- En producción solo se permite live u off. Reconstruir el sitio después de cambiar el modo para que los textos de la portada coincidan con el registro. Desactivar con off y reconstruir para volver al flujo de dos pasos.
- El token de la bóveda se cifra con AES-256-GCM y datos asociados de usuario, modo y comercio. Se almacena el IV de 12 bytes seguido de la etiqueta de 16 bytes y el texto cifrado, todo en base64. Conservar la clave en el gestor de secretos y prever migración de claves antes de rotarlas.

## Antes de activar

1. Confirmar costos, liquidación en DOP y verificación de tarjeta sin compra. Habilitar Página de Pago y Bóveda de Datos. Confirmar la lista de dominios de retorno y las rutas dinámicas aprobadas.
2. Revisar con AZUL la versión del protocolo y los vectores firmados para CREATE. El manual describe una tabla específica de creación y también remite al ejemplo de venta. Esta implementación usa el orden de la tabla CREATE para la solicitud y UTF-16LE para el retorno. Validar el orden, mayúsculas, formato del token, año y mes de expiración y el enlace de la respuesta con el intento. No aceptar una respuesta sin firma. El retorno del manual no firma un identificador de orden para CREATE.
3. Excluir la ruta de retorno completa de registros de URL y analítica en proxy, CDN y aplicación. AZUL envía datos sensibles en la consulta. El manejador redirige sin reenviar la consulta y sin almacenar el número enmascarado.
4. Ejecutar node --import tsx lib/billing/azul.test.ts y homologar éxito, rechazo, cancelación, sesión expirada, intentos repetidos y registro desde móvil. Verificar que una llamada directa al alta de empresa sin tarjeta confirmada reciba 403. Comprobar que no se genera una operación de venta.
5. Definir cómo eliminar una tarjeta en AZUL a petición del cliente, el plazo de conservación de registros incompletos y la política de privacidad antes de activar el servicio. Acordar aparte el control de las cinco facturas y la autorización del cambio de plan.

[Documentación de AZUL](https://dev.azul.com.do/Pages/developer/pages/documents/index.aspx) · Página de Pago, secciones Creación Token Datavault y Manejo de la Autenticación.
