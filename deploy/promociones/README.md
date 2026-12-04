# Panel de promociones

El panel usa la API Node existente mediante `/api/promociones`; no requiere PHP ni abrir puertos públicos nuevos. Instalar como el usuario `soporte`, propietario de la API y del proceso PM2 `ceitsa-api`. Se requiere Node 18 o superior y una sola instancia de ese proceso (modo fork, como en el servidor actual).

## Instalación en el droplet

```bash
cd /var/www/ceitsa.mx
git pull --ff-only origin main
bash deploy/promociones/install.sh
```

La primera instalación pide una contraseña de 12 a 256 caracteres, sin mostrarla. Después sudo puede pedir la contraseña del usuario del servidor: es diferente. No enviar contraseñas por chat ni guardarlas en Git.

El instalador agrega la ruta antes del parser general de 5 MB, conserva `/api/catalogo`, respalda `server.js`, configura un límite de 25 MB en el bloque `/api/` de Nginx, verifica la configuración antes de recargar y reinicia únicamente `ceitsa-api`. No inicia la API si no se reconoce el archivo del servidor. Repetir la instalación conserva el catálogo publicado y la contraseña.

Los datos viven en `/var/www/ceitsa-api/data/promociones/`, fuera de la raíz web y del repositorio del sitio. `config.json` guarda la sal y el hash scrypt, nunca la contraseña; `catalog.json` guarda productos y fotos; `catalog.previous.json` conserva la publicación inmediatamente anterior. Respaldar esta carpeta de forma privada. Las fotos aceptadas son PNG/JPEG/WebP de hasta 1 MB cada una; el catálogo completo admite 25 MB. Si se supera, reducir las fotos antes de publicar.

## Uso desde cualquier computadora

1. Abrir **https://ceitsa.mx/promociones-admin.html** (HTTPS y dominio sin www).
2. Ingresar la contraseña asignada. No necesita SSH, Git ni acceso al droplet.
3. Elegir un producto, editar sus datos o cargar una foto desde el equipo.
4. Guardar el borrador y pulsar **Publicar**. Guardar una ficha por sí solo no publica.
5. Comprobar **https://ceitsa.mx/promociones** y cerrar sesión al terminar.

La sesión dura ocho horas y termina si se reinicia la API. Las cookies son HttpOnly, Secure y SameSite=Strict; las publicaciones verifican origen y CSRF. Tras diez intentos fallidos hay una pausa de quince minutos; detrás del proxy este límite se comparte entre los accesos. El panel rechaza publicaciones sobre una revisión antigua. Los borradores se guardan en la pestaña, no se comparten entre computadoras; las publicaciones sí. Los visitantes consultan una revisión ligera cada cinco segundos y descargan el catálogo solo cuando cambia.

## Verificación

```bash
curl --fail 'http://127.0.0.1:3000/api/promociones?action=version'
curl --fail 'https://ceitsa.mx/api/promociones?action=version'
pm2 logs ceitsa-api --lines 30 --nostream
```

Desde una segunda pestaña o equipo verificar una foto publicada y luego cerrar sesión. Un 404 significa que falta montar la ruta; un 502 indica que la API no arrancó; un 413 requiere revisar el límite del proxy o reducir el catálogo. El instalador no configura el inicio de PM2 al reiniciar el sistema: se conserva la configuración existente del droplet.

Para cambiar la contraseña, detener temporalmente `ceitsa-api`, mover `config.json` a un respaldo privado fuera de la raíz pública y repetir el instalador; esto conserva `catalog.json`. No borrar el catálogo.

## Pruebas locales

```bash
node --test deploy/promociones/router.test.cjs deploy/promociones/install.test.cjs
```
