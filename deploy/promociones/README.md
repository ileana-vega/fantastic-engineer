# Panel de promociones

El panel usa la API Node existente mediante `/api/promociones`; no requiere PHP ni abrir puertos públicos nuevos. Solo admite enlaces HTTPS a imágenes alojadas fuera de ceitsa.mx: el navegador las carga directamente del proveedor externo; la API no las descarga ni guarda sus archivos. Instalar como el usuario `soporte`, propietario de la API y del proceso PM2 `ceitsa-api`. Se requiere Node 18 o superior y una sola instancia de ese proceso (modo fork, como en el servidor actual).

## Instalación en el droplet

```bash
cd /var/www/ceitsa.mx
git pull --ff-only origin main
bash deploy/promociones/install.sh
```

La primera instalación pide una contraseña de 12 a 256 caracteres, sin mostrarla. Después sudo puede pedir la contraseña del usuario del servidor: es diferente. No enviar contraseñas por chat ni guardarlas en Git.

El instalador agrega la ruta antes del parser general de 5 MB, conserva `/api/catalogo`, respalda `server.js`, configura un límite de 25 MB en el bloque `/api/` de Nginx, verifica la configuración antes de recargar y reinicia únicamente `ceitsa-api`. No inicia la API si no se reconoce el archivo del servidor. Repetir la instalación conserva el catálogo publicado y la contraseña.

Los datos viven en `/var/www/ceitsa-api/data/promociones/`, fuera de la raíz web y del repositorio del sitio. `config.json` guarda la sal y el hash scrypt, nunca la contraseña; `catalog.json` guarda textos y enlaces, no archivos de imagen. No se generan respaldos del catálogo. Al reiniciar y consultar la API, se eliminan las fotos incrustadas de la versión anterior y los archivos conocidos `catalog.previous.json` y `catalog.tmp`; se conservan los productos y las imágenes con enlaces externos válidos. Los productos que tenían fotos incrustadas quedan sin foto hasta asignarles un enlace externo. No se afectan respaldos externos del droplet ni la caché del navegador o del proveedor de imágenes.

## Uso desde cualquier computadora

1. Abrir **https://ceitsa.mx/promociones-admin.html** (HTTPS y dominio sin www).
2. Ingresar la contraseña asignada. No necesita SSH, Git ni acceso al droplet.
3. Elegir un producto, editar sus datos o pegar el enlace directo HTTPS de una imagen externa. Para quitar una foto, vaciar ese campo.
4. Guardar el borrador y pulsar **Publicar**. Guardar una ficha por sí solo no publica.
5. Comprobar **https://ceitsa.mx/promociones** y cerrar sesión al terminar.

La sesión dura ocho horas y termina si se reinicia la API. Las cookies son HttpOnly, Secure y SameSite=Strict; las publicaciones verifican origen y CSRF. Tras diez intentos fallidos hay una pausa de quince minutos; detrás del proxy este límite se comparte entre los accesos. El panel rechaza publicaciones sobre una revisión antigua. Los borradores quedan solo en memoria: se pierden al cerrar o recargar la pestaña; los antiguos borradores de promociones en localStorage/sessionStorage se limpian al abrir la versión nueva. Los visitantes consultan una revisión ligera cada cinco segundos y descargan el catálogo solo cuando cambia. Al publicar una eliminación de producto también se retira su enlace de imagen; si se restaura, habrá que volver a asignar una imagen. Eliminar el enlace no elimina el archivo del proveedor externo.

## Verificación

```bash
curl --fail 'http://127.0.0.1:3000/api/promociones?action=version'
curl --fail 'https://ceitsa.mx/api/promociones?action=version'
pm2 logs ceitsa-api --lines 30 --nostream
```

Desde una segunda pestaña o equipo verificar una imagen enlazada, vaciar el enlace y publicar para confirmar que desaparece, y luego cerrar sesión. Un 404 significa que falta montar la ruta; un 502 indica que la API no arrancó; un 413 requiere revisar el límite del proxy o reducir el catálogo. El instalador no configura el inicio de PM2 al reiniciar el sistema: se conserva la configuración existente del droplet.

Para cambiar la contraseña, detener temporalmente `ceitsa-api`, mover `config.json` a un respaldo privado fuera de la raíz pública y repetir el instalador; esto conserva `catalog.json`. No borrar el catálogo.

## Pruebas locales

```bash
node --test deploy/promociones/router.test.cjs deploy/promociones/install.test.cjs
```
