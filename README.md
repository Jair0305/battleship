# Battleship

Juego de barcos en línea de NightlyGames, contra otra persona o contra la CPU. Está publicado en [battleship.nightly.mx](https://battleship.nightly.mx).

## Reglas

- Cada bando coloca diez barcos en un mar de 10×10: un acorazado de 4 casillas, dos cruceros de 3, tres destructores de 2 y cuatro lanchas de 1. Los barcos no se tocan, tampoco en diagonal.
- Hay 60 segundos para colocar la flota. Lo que falte se coloca al azar.
- Cada turno dura 30 segundos. Quien acierta vuelve a tirar. Al hundir un barco, las casillas de alrededor quedan descartadas.
- Si se acaba el tiempo, el servidor tira al azar. Tres turnos perdidos seguidos pierden la partida.
- Cuando alguien marca "Listo", la otra persona tiene 15 segundos para confirmar o pierde el asiento.
- El rating empieza en 1200 y solo cambia en partidas entre dos cuentas.
- La práctica contra la CPU corre en el navegador y tiene tres niveles: Cadete, Capitán y Almirante.

El servidor decide todo lo que pasa en una partida. La posición de los barcos del rival no sale de él hasta que la partida termina.

## Carpetas

| Carpeta | Qué es |
|---|---|
| `battleship-frontend` | Next.js 16, React 19 y Tailwind 3. Las reglas de diseño y sus piezas están en [docs/design-system.md](battleship-frontend/docs/design-system.md) |
| `battleship-backend` | Spring Boot 4 y Java 21, con STOMP sobre SockJS en `/ws`. H2 en local, PostgreSQL 16 en producción |
| `deploy` | Compose, nginx, respaldos y los scripts de despliegue |

Lo demás es de versiones anteriores y no se usa: `src`, `pom.xml`, `Dockerfile` y `docker-compose.yml` de la raíz, y las copias que hay dentro de `battleship-backend` (`battleship-backend/` y `battleship-frontend/`).

## Correrlo en local

Hace falta Java 21 y Node.js 22.

```powershell
# En battleship-backend, con JAVA_HOME apuntando a Java 21
.\mvnw.cmd spring-boot:run

# En battleship-frontend
npm ci
npm run dev
```

Ábrelo en [http://localhost:3000](http://localhost:3000). Con `127.0.0.1` el navegador no llega al servidor del juego. El backend escucha en el puerto 8080 y guarda sus datos en `battleship-backend/data`.

En desarrollo, `/sistema` muestra todas las piezas de la interfaz en todos sus estados. En producción esa página no existe.

## Comprobar un cambio

```powershell
# En battleship-backend
.\mvnw.cmd test

# En battleship-frontend
npm run lint
npx tsc --noEmit --incremental false
npm test
npm run check:system
npm run build
npm run test:e2e
node --test ../deploy/migration/stomp-frames.test.mjs
npm audit --audit-level=moderate
```

`npm run test:e2e` necesita el sitio y su backend encendidos. Las pruebas de `deploy/security` y `deploy/migration` son de Python y se corren en Linux:

```bash
python3 -m unittest discover -s deploy/security -p 'test_*.py'
python3 -m unittest discover -s deploy/migration -p 'test_*.py'
```

## Publicar

Un push a `main` prueba, construye, escanea y publica con `.github/workflows/deploy.yml`. Si el mensaje del último commit lleva `[skip ci]`, no se ejecuta.

También se puede publicar a mano en `phosrvr`, sin GitHub:

1. Crear `source.tar.gz` con `git -c core.autocrlf=false -c core.eol=lf archive --format=tar.gz -o source.tar.gz REVISION`.
2. Copiar a `/opt/battleship/incoming/REVISION/` ese archivo y, sacados de él, `deploy/docker-compose.phosrvr.yml`, `deploy/nginx.conf` y, de `deploy/migration`, `build-phosrvr.sh`, `deploy-phosrvr.sh`, `consistent-backup.py` y `database-fingerprint.sql`.
3. `bash build-phosrvr.sh REVISION` construye las cuatro imágenes, corre las pruebas del backend y las escanea. No toca lo que está en marcha.
4. `bash deploy-phosrvr.sh REVISION USUARIO local` activa solo las imágenes que pasaron el paso anterior. Se detiene si hay partidas en curso, y respalda la base antes de cambiar nada.

`REVISION` es el identificador completo del commit. Los límites del servidor y la historia de la migración están en [deploy/migration](deploy/migration/README.md) y [deploy/security](deploy/security/README.md).
