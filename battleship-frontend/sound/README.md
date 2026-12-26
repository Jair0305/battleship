# Los sonidos

Aquí está escrito todo lo que suena en este juego. [earshot](https://github.com/Leonxlnx/earshot) lo calcula a partir de grabaciones de dominio público, así que se puede usar en un producto sin pagar ni dar crédito.

| Archivo | Qué tiene |
|---|---|
| `effects.py` | Los efectos de este juego |
| `music.py` | Sus temas, nota por nota |
| `shared.py` | Los efectos de los botones, los diálogos, el chat y el reloj |
| `kit.py` | Hace las tomas de un efecto y revisa cada una |
| `score.py` | Toca una partitura en capas que se repiten sin costura |
| `pack.py` | Junta todo en los archivos que baja la página |
| `build.py` | Lo corre todo |

`effects.py` y `music.py` son de cada juego. Los demás son iguales en Buscaminas y en Battleship.

## Cambiar un sonido

Hace falta Python 3.10 o más nuevo, ffmpeg y earshot en el mismo commit con el que se hicieron:

```
pip install "earshot @ git+https://github.com/Leonxlnx/earshot@613c86743cc912c1dbbbf7a8c54ac472184b5b05"
```

Desde la carpeta del frontend:

```
python sound/build.py            # todo, unos tres minutos
python sound/build.py tap win    # solo esos efectos
python sound/build.py lobby      # solo ese tema
python sound/build.py --pack     # solo junta lo que ya estaba hecho
```

- Escribe `public/sound/` y `app/sound/kit.ts`. Los dos van en el commit.
- El nombre de cada archivo sale de su contenido. Uno que cambia se baja de nuevo; uno que no, se queda guardado un año en el navegador.
- Las tomas quedan en `sound/.takes/`, también como `.wav` para oírlas. No van en el commit: pesan cientos de megas. En una copia nueva del repo, la primera vez se hacen todas.

## Agregar un efecto

1. Escríbelo en `effects.py`. Qué significa cada campo está al principio de `kit.py`.
2. Constrúyelo. Su renglón dice cuánto dura, cuándo llega a su punto más fuerte, a qué volumen quedó y si pasó la revisión. Si no termina en `clean`, no lo uses.
3. Tócalo por su nombre desde `app/sound/cues.ts`. Si el nombre no existe, TypeScript lo dice.

`lufs` es su volumen frente a los demás. Lo que se oye en cada jugada va entre −26 y −18 y casi siempre con varias tomas, para que no canse. Una mina, un impacto o un final van entre −20 y −13.

Las medidas dicen si un sonido está limpio y a qué volumen quedó. Si gusta, solo lo dice quien lo oye: escúchalo dentro del juego antes de publicarlo.

## La música

`lobby` suena fuera de una partida y `game`, en ella. Cada tema tiene una capa `base` y las que agrega la partida; todas duran compases enteros y empiezan juntas. Cuándo sube cada una lo decide `app/sound/scenes.ts`.

Los dos juegos comparten un motivo de cinco notas: re, fa, la, si, la. En Battleship, la cuarta baja a si bemol.

## Los archivos

La página baja `webm` y, donde el navegador no lo abre, `mp3`. Al abrirlos, cada formato entrega el sonido unos milisegundos movido. Por eso cada archivo empieza con un clic en el segundo 0.05: la página lo busca (`findMark` en `app/components/ui/sound/engine.ts`) y corrige todo lo demás. Ese clic nunca se oye.
