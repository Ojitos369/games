# Sobremesa

El catálogo funciona de forma independiente del resto de Games. Usa Node.js 24, WebSocket en /ws y una API HTTP de respaldo. No necesita PostgreSQL ni cuentas.

## Arranque

Desde esta carpeta ejecuta `docker compose up -d --build games`. Abre http://localhost:3696. Para usar Node sin Docker, ejecuta `npm ci` y `npm start` y abre http://localhost:8080.

## Publicación

El perfil public añade un túnel dedicado de Cloudflare. Define GAMES_TUNNEL_ID y GAMES_TUNNEL_FILE en el entorno o en el archivo local .env. La segunda variable apunta al JSON de credenciales externo. No compartas ese archivo. Configura el CNAME del subdominio al túnel y ejecuta `docker compose --profile public up -d --build`. Verifica con `docker compose --profile public ps` y `docker compose logs --tail 30 tunnel`.

## Partida

Elige un juego, escribe tu nombre y comparte la invitación. Espera a que se unan los demás antes de empezar. El anfitrión cambia el juego o reinicia la partida. Para usar dados físicos en Cerditos, elige el modo guiado y toca el icono de dado físico antes de marcar el resultado. En libre basta con tocar la zona.

Cada pestaña guarda su sesión. Las partidas y fotos viven en la memoria del servidor y se pierden al reiniciar el contenedor de juegos. Si alguien que juega elige salir, la sala vuelve al selector; si se desconecta más de 15 minutos, se retira y la partida sigue. Caben 16 personas por sala: quien llega con la partida iniciada, no cabe en el juego o elige «Quedarme mirando» observa y juega en la siguiente ronda; si no caben todos, entra primero quien lleva más tiempo mirando y después quien ganó. Quien cierra la ventana recupera su lugar al entrar con el mismo nombre. La persona anfitriona puede sacar a cualquiera. El código da acceso a la sala. Compártelo solo con los participantes. Las imágenes del mazo se comparten con todos los integrantes.
