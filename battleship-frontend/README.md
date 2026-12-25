# Interfaz de Battleship

Cómo correrla, comprobarla y publicarla está en el [README del proyecto](../README.md). Las reglas de diseño y sus piezas están en [docs/design-system.md](docs/design-system.md).

`npm run check:system` busca estilos que no salen del sistema. Acepta cuatro, contados en `scripts/check-allowlist.json`: los tres botones que son del juego y no tienen pieza (la casilla, el barco que se coloca y el nivel de práctica) y el color de `app/lib/site.ts`, que el navegador necesita escrito para su barra y su pantalla de inicio.
