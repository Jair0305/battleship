# Sistema visual de NightlyGames

Lo comparten Buscaminas y Battleship. Estos archivos son iguales byte a byte en los dos repos: `app/styles/nightly.css`, `tailwind.nightly.ts`, `app/components/ui/`, `app/sistema/`, `e2e/sistema.spec.ts`, `public/brand/`, `scripts/`, `sound/` menos `effects.py` y `music.py`, y este documento. Lo de un solo juego, como los números, los barcos o el agua, va en `app/styles/game.css` y en los componentes de ese juego.

La idea: **el cuadro del logo es la casilla**. Lo que parece cuadro se puede tocar; lo abierto es piso plano. La interfaz es blanco, negro y gris. El color solo informa del juego.

Para ver todas las piezas en todos sus estados, abre `/sistema` en el servidor de desarrollo. En producción esa página no existe.

## Conectarlo

En `tailwind.config.ts`, agrega el preset. Solo suma nombres: ninguna clase que ya uses cambia.

```ts
import nightly from "./tailwind.nightly";

const config: Config = { presets: [nightly], content: ["./app/**/*.{ts,tsx}"] };
```

En `app/layout.tsx`, el orden de los estilos importa y `Toaster` va una sola vez:

```tsx
import "./styles/nightly.css"; // antes que globals.css
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });

<body className={geist.variable}>
  {children}
  <Toaster />
</body>
```

Todo se importa de `app/components/ui`.

## Qué pieza usar

| Para | Usa | Ten en cuenta |
|---|---|---|
| Hacer algo | `Button` | Un solo `primary` por zona |
| Ir a otra página | `ButtonLink` | Si no cambia la dirección, es un `Button` |
| Un enlace en un párrafo o junto a un título | `TextLink` | "Ver completa", "Volver a la mesa" |
| Un botón de solo icono | `IconButton` | `aria-label` obligatorio |
| Pedir un dato | `Field` con `TextInput`, `Select` o `Segmented` | La etiqueta siempre se ve |
| Elegir uno de 2 a 4 valores | `Segmented`, suelto o en un `Field` | Con más valores, `Select` |
| Cambiar de panel en la misma página | `SegmentedTabs` | Si cada opción tiene su dirección, usa enlaces |
| Elegir modo o llenar un formulario | `Card` | Una sección normal no lleva tarjeta |
| Un título y lo suyo | `Section` | Sin caja, sin línea y sin antetítulo |
| Filas con su detalle o su botón | `List` y `ListRow` | Mesas, historial, los mejores del lobby |
| Cifras que se comparan por columna | `Table` | La clasificación completa y las marcas |
| Confirmar o pedir algo aparte | `Dialog` | Siempre montado; cambia `open` |
| Un error o un dato junto a su causa | `Notice` | Siempre montado; cambia su texto |
| Confirmar algo que ya pasó | `toast()` | Nunca para un error que hay que atender |
| Esperar datos, o que no haya | `Loading`, `Empty` | `Empty` dice qué se puede hacer |
| La marca | `Logo`, `Tile` | Mínimo 210 y 32 px |
| Cabecera y pie | `SiteHeader`, `SiteFooter` | El pie no va en una partida |
| Quitar la música o los efectos | `SoundControls` | Ya va en la cabecera y en la entrada |
| La entrada | `EntryLayout` con `AccessPanel` | Ya trae el logo y el pie |
| La animación al abrir el juego | `Opening` | Una sola vez, al principio de `<body>` |

`className` sirve para colocar una pieza, no para cambiar su aspecto. Si a una pieza le falta algo, amplíala aquí para los dos juegos; no copies sus clases.

## Ejemplos

### Botones y enlaces

```tsx
<Button variant="primary" pending={creating} onClick={create}>Crear mesa</Button>
<ButtonLink href="/solo" size="lg">Jugar</ButtonLink>
<IconButton aria-label="Cerrar"><CloseIcon /></IconButton>
<p>Si es tu primera vez, empieza por el <TextLink href="/tutorial">tutorial</TextLink>.</p>
```

- **Al migrar:** en las piezas viejas, el botón sin `variant` era el principal. Aquí es el secundario. Ponle `variant="primary"` al principal de cada zona.
- `primary` es lo principal; `secondary`, lo demás y el valor por defecto; `ghost`, el apoyo en una barra ("Repetir", "Salir"); `danger`, lo que no se puede deshacer ("Rendirse").
- Un `ghost` chico en la orilla de un renglón lleva `mr-hang` o `ml-hang`: así llega a la orilla su letra y no su caja, que no se ve.
- `sm` va en barras y listas, `md` es el normal y `lg` va en tarjetas de modo y formularios. `wide` ocupa todo el ancho.
- Para esperar usa `pending`, no `disabled`: la caja mide lo mismo, el foco se queda y el segundo clic no cuenta. La etiqueta no cambia. Si la respuesta llega antes de 120 ms, el giro ni asoma.
- `TextLink` toma el tamaño del texto que lo rodea. Suelto crece a 44 px de alto en táctil; dentro de un párrafo se queda como texto.

### Campos

```tsx
<Field label="Nombre de la mesa" help="La ven quienes buscan rival." error={error}>
  <TextInput name="table" maxLength={40} />
</Field>

<Field label="Quién puede jugarlo" help={chosen.note}>
  <Segmented options={VISIBILITY} value={chosen.value} onValueChange={setVisibility} />
</Field>

<Select size="sm" aria-label="Dificultad" value={level} onChange={event => setLevel(event.target.value)}>
  <option value="9">Principiante, 9×9</option>
</Select>
```

`Field` une la etiqueta, la ayuda y el error con el control. Una ayuda que cambia con lo elegido, como la segunda, se anuncia sola. Suelto, un `TextInput` o un `Select` necesita `aria-label`, y un `Segmented`, `label`.

### Elegir

```tsx
<Segmented label="Al tocar una casilla" value={tool} onValueChange={setTool}
  options={[{ value: "open", label: "Abrir" }, { value: "flag", label: "Marcar", disabled: opening }]} />

<SegmentedTabs label="Cómo entrar" value={tab} onValueChange={setTab}
  tabs={[{ value: "guest", label: "Invitado", panel: <Guest /> }, { value: "login", label: "Entrar", panel: <Login /> }]} />
```

En `Segmented`, `disabled` deshabilita todo el grupo; en una opción, solo esa.

### Secciones, listas y tablas

```tsx
<div className="grid gap-section">
  <Section title="Mesas">
    <List>
      <ListRow title="bruno espera rival" detail="Territorio, 16×16" action={<Button size="sm">Entrar</Button>} />
    </List>
  </Section>
  <Section title="Los mejores" action={<TextLink href="/clasificacion">Ver completa</TextLink>}>
    <List ordered>
      <ListRow lead={1} title="diego" action={<span className="font-semibold tabular-nums">1342</span>} />
      <ListRow lead={2} title="alba" own action={<span className="font-semibold tabular-nums">1216</span>} />
    </List>
  </Section>
</div>
```

```tsx
const COLUMNS: TableColumn<Mark>[] = [
  { label: "Lugar", kind: "place", value: mark => mark.place },
  { label: "Nombre", kind: "name", value: mark => mark.player },
  { label: "Tiempo", strong: true, value: mark => mark.time },
  { label: "Minas", wideOnly: true, value: mark => mark.mines },
];

<Section size="lg" title="Mejores marcas">
  <Table columns={COLUMNS} rows={marks} rowKey={mark => mark.id} isOwn={mark => mark.player === me} />
</Section>
```

- El título de `Section` mide 20, o 24 con `size="lg"` si es la única de la página. `level` cambia el nivel del encabezado, que es 2.
- El aire entre secciones lo pone quien las contiene, con `gap-section`, también si van lado a lado. Lo que va bajo un título empieza a ras: `List`, `Table` y `Empty` no traen aire propio.
- `own` en `ListRow` e `isOwn` en `Table` marcan la fila de quien mira: su nombre en seminegrita con "(tú)" al lado, y `aria-current`.
- En una `Table`, las cifras van a la derecha y el nombre crece y parte renglón. A 320 px caben cinco columnas cortas. Si una sobra en móvil, `wideOnly` la esconde ahí.

### Vacíos, esperas y tarjetas

```tsx
<Loading label="Cargando mesas" />
<Empty action={<Button>Crear mesa</Button>}>Nadie espera rival. Crea una mesa y te avisamos cuando llegue alguien.</Empty>

<Card>
  <h2 className="text-title">Contra alguien</h2>
  <Button variant="primary" size="lg" className="mt-6">Buscar rival</Button>
</Card>
```

### Diálogos

```tsx
<Dialog open={open} onClose={() => setOpen(false)} title="Rendirse" closeOnOutsideClick={false} locked={leaving}
  description="bruno gana la partida y pierdes 12 puntos de rating."
  actions={<>
    <Button onClick={() => setOpen(false)} disabled={leaving}>Seguir jugando</Button>
    <Button variant="danger" pending={leaving} onClick={resign}>Rendirse</Button>
  </>}
/>

<Dialog open={open} onClose={close} title="Crear mesa" closeOnOutsideClick={false} locked={sending} initialFocus={first}>
  {open && <TableForm first={first} sending={sending} onSend={send} />}
</Dialog>
```

- **`Dialog` se queda montado, y con él lo que lleve dentro.** Si tiene campos, dibújalos solo mientras está abierto, como en el segundo ejemplo: así cada vez empieza limpio. El formulario lleva su propio botón de enviar.
- `description` es lo que hay que saber antes de decidir, y un lector de pantalla lo lee al abrir. Los campos y todo lo demás van como contenido.
- `closeOnOutsideClick={false}` si confirma algo o tiene campos. `locked` mientras se envía. `initialFocus` si lo primero es escribir.
- El foco vuelve al botón que lo abrió. Si ese botón desapareció al cerrar, va a la `Section` donde estaba. Si desaparece después, cuando responde el servidor, llévalo tú al resultado.
- Dentro de un diálogo los avisos van con `Notice`: `toast()` queda detrás.

### Avisos

```tsx
<Notice tone="error" action={<Button size="sm" onClick={retry}>Reintentar</Button>}>{error}</Notice>
toast("Enlace copiado");
```

### Cabecera, pie y marca

```tsx
<SiteHeader game="Buscaminas" user={{ name: "alba", rating: 1216 }} onLogout={logout}
  nav={[{ href: "/", label: "Duelos" }, { href: "/solo", label: "Un jugador" }]} />
<SiteFooter />

<Tile size={48} /> <p className="text-title">Ganaste</p>
```

La página actual se marca sola por su dirección; `current` lo decide a mano. Si `onLogout` devuelve una promesa, el botón espera, y si falla se avisa ahí mismo. En móvil, el menú se cierra cuando termina: lo que siga, como preguntar antes de perder una partida, se abre sobre la página.

### Entrada

```tsx
<EntryLayout game="Buscaminas" description="Despeja el campo a tu ritmo o disputa cada casilla contra otra persona.">
  <AccessPanel
    guestActions={[{ label: "Jugar solo", onSelect: name => playSolo(name) }, { label: "Buscar rival", onSelect: name => findRival(name) }]}
    onLogin={({ username, password }) => login(username, password)}
    onRegister={values => register(values)}
    limits={{ name: 20, username: 20, password: 72 }}
  />
</EntryLayout>
```

- Cada función devuelve nada si salió bien, un texto si falló, o `{ field: "username", message: "Ese usuario ya existe. Elige otro." }` si el error es de un campo. El panel espera, lo muestra y conserva lo escrito.
- El panel solo revisa que no falte nada y que la contraseña se repita igual. Las reglas de un juego, como el mínimo de letras, van en su función y se devuelven como cualquier otro error. `limits` es el largo máximo que acepta su servidor; sin él no se corta nada.
- Si la función cambia de página con `router.push`, el botón sigue esperando hasta que aparece la nueva.
- Desde el enlace de una mesa se pasa una sola acción: "Entrar a la mesa". La frase puede llegar después: su lugar ya está apartado.
- Un aviso que no es del formulario, como el de una sesión que terminó, va antes del panel en un `<p role="alert">`: llega junto con la pantalla, y un `Notice` solo se oye cuando su texto cambia.

## Apertura

```tsx
<body>
  <Opening except="^/juego/" />
  {children}
</body>
```

- La animación de Diego tapa la página una vez por pestaña, al abrir el juego. Un clic, un toque o cualquier tecla la salta, y esa tecla no presiona nada de lo que está detrás.
- `except` son las direcciones que nunca tapa: las de una partida, que se abren desde un enlace y pueden estar en juego.
- Con movimiento reducido, con una red lenta o si el video falla, sale el logo quieto un segundo y medio.
- Lo que se abre solo al llegar espera con `afterOpening(() => setOpen(true))`: un diálogo queda encima de todo, también de la apertura.
- Para cambiarla, reemplaza `public/brand/opening.mp4` y `public/brand/opening-vertical.mp4`. Van sin sonido, con fondo `#0a0a0a` y marcados como sRGB.
- `nightly-opening` con el valor `off` en `localStorage` la apaga. Así corren las pruebas: está en `playwright.config.ts`.

## Sonido

Cada juego tiene su música y sus efectos. Cómo se hacen está en `sound/README.md`; aquí, cómo se usan.

```tsx
// app/sound/index.ts
export const sound = createSound(KIT, { theme: "lobby", layers: { base: 1 }, level: 0.56 });

// app/layout.tsx, una sola vez y dentro de <body>
<Sound />

// En una pantalla o en una jugada
useScene(sound, playing ? { theme: "game", layers: { base: 1, hurry: 1 }, level: 0.42 } : null);
sound.play("flag", { pan: -0.3 });
```

- Nada se baja ni suena antes del primer clic, toque o tecla: antes, el navegador no lo permite.
- `SoundControls` quita la música y los efectos por separado. Lo elegido se guarda en `localStorage` como `nightly-sound` y vale para todas las pestañas. Con el ahorro de datos encendido, la música empieza apagada.
- Las piezas ya suenan solas: los botones y los enlaces al usarlos, las opciones al elegirlas, `Dialog` al abrir y al cerrar, y `Notice` y `Field` cuando muestran un error. Un sonido que pidas al atender un clic toma el lugar del que trae el botón.
- Las casillas de un `ui-board` no suenan solas: lo que pasa en ellas lo decide el juego.
- `alert: true` es para lo que alguien está esperando, como su turno o un rival que llega. Suena también con la pestaña escondida, donde todo lo demás se calla.
- `duck` son los segundos que la música baja para dejar oír algo importante. `far` lo aleja, `rate` lo hace más grave o más agudo y `delay` lo atrasa.
- La música va por escenas. `useScene` pone la suya mientras esa pantalla esté; con `null` sigue la de la portada. Al cambiar de tema, el de antes sigue hasta que el otro termine de bajar. Las capas de un tema empiezan juntas, así que subir o bajar una no corta la canción.
- Qué suena y cuándo se decide en `app/sound/cues.ts` y `app/sound/scenes.ts`, que comparan lo de antes con lo de ahora. Así, una respuesta repetida del servidor no suena dos veces y cada caso tiene su prueba.
- Lleva sonido lo que alguien hizo o está esperando. No lo llevan pasar el puntero, cargar ni desplazarse. Todo lo que suena también se ve: nadie debe perderse nada por jugar en silencio.

## Tablero

```tsx
<div className="ui-board" style={{ "--cell": "32px", gridTemplateColumns: "repeat(9, var(--cell))" } as CSSProperties}>
  <button type="button" className="ui-cell" data-open={open ? "" : undefined} aria-label={label}>{glyph}</button>
</div>
```

- La rejilla pinta las casillas cerradas, todas juntas. Una casilla solo pinta cuando cambia: `data-open` la vuelve piso. El territorio, la mina pisada y el impacto los pone cada juego en `game.css`.
- `--cell` va en píxeles enteros y, en escritorio, en múltiplos de 4.
- Una casilla no lleva `gap`, `border-radius`, transición ni `transform`: recortan la zona de clic o retrasan la jugada.
- `aria-disabled="true"` le quita la reacción al puntero cuando no es tu turno.
- El tablero es una sola parada del tabulador: `tabIndex` 0 en una casilla y -1 en las demás. Se recorre con flechas, Inicio y Fin.
- El aviso flotante esquiva todo lo que lleve `ui-board`. Si el tablero tiene su propio scroll, pon `data-board` en la caja que hace scroll.
- El SVG de la casilla no lee variables. Para otro color, copia `--tile-closed`, `--tile-hover` y `--tile-pressed` en `game.css` y cambia ahí `fill` y `stroke`. En Battleship: cerrada `1b2630` y `55687a`, al pasar el puntero `1b2630` y `f2f2f2`, presionada `111a22` y `3b4a58`.

## Tokens

El producto usa estos nombres, nunca un color o una medida sueltos. Uno nuevo se agrega a `nightly.css` si es de los dos juegos, o a `game.css` si es de uno.

| Clase | Para |
|---|---|
| `bg-page`, `bg-surface`, `bg-raised` | Fondo de todo; tarjetas y diálogos; al pasar el puntero |
| `border-line`, `border-line-strong`, `border-control-line` | Divisores; campos; botón secundario |
| `text-text`, `text-subtle`, `text-coordinate` | Texto; segundo nivel, y no hay tercero; solo los ejes del tablero |
| `bg-action` con `text-on-action` | Botón primario y opción elegida |
| `text-danger`, `bg-danger` con `text-on-danger` | Errores y rendirse; mina pisada e impacto |
| `text-ok` | Confirmación y pista |
| `player-a`, `player-b`, `territory-a`, `territory-b` | Jugadores y piso conquistado en Buscaminas |
| `tile`, `tile-line`, `tile-line-hover`, `floor` | Casilla cerrada y abierta |

| Texto | px | Para |
|---|---|---|
| `text-display` | 52 a 88 | Nombre del juego en la entrada |
| `text-title-lg`, `text-title`, `text-title-sm` | 32, 24, 20 | Página; tarjeta de modo y resultado; sección y diálogo |
| `text-lead`, `text-body`, `text-control`, `text-small` | 20, 16, 15, 14 | Frase bajo un título grande; párrafo; navegación; detalle |
| `text-score`, `text-score-lg` | 28, 34 | Marcador |
| `text-axis` | 12 | Solo ejes del tablero |

- Los títulos ya traen peso, interlineado y tracking. Pesos: 400, `font-medium` y `font-semibold`; nunca más. Toda cifra que cambia lleva `tabular-nums`.
- Espacios: 1, 2, 3, 4, 6, 8, 12, 16 y 24 de Tailwind, que son de 4 a 96 px.
- Medidas con nombre: `w-page`, `px-gutter`, `p-card`, `gap-section`, `h-header`, `h-control`, `h-field`, `rounded-control`, `rounded-card`, `z-header`, `z-toast`, `duration-fast`.
- `can-hover:` solo actúa con ratón, `pressed:` al presionar y `touch:` en pantallas táctiles. Las dos primeras ignoran lo deshabilitado.

## Marca

- Se escribe `NightlyGames`, junto, con N y G mayúsculas. También en metadatos y en `alt`.
- El logo no cambia de color, no se estira, no se gira ni pierde el cuadro. Deja libre alrededor la mitad del alto del cuadro.
- El amarillo del ojo no existe en ningún otro lugar.
- El cuadro con cara aparece en el logo, en los iconos y junto a "Ganaste". No hay otras caras ni reacciones.

## Texto

- Español de México, de tú, con todos los acentos. Mayúscula solo al inicio y en nombres propios.
- El botón dice lo que pasa al tocarlo: "Buscar rival", "Copiar enlace". Un error dice qué pasó y qué hacer.
- Sin signos de exclamación, emojis, punto medio, raya larga ni flechas de adorno. En medidas sí va ×: 16×16.
- Una palabra por concepto: Buscaminas, Duelos, Un jugador, Práctica, Clasificación, mesa, partida, casilla, mina, marcar, abrir, rendirse, revancha, rating, CPU.
- Fuera los antetítulos, los subtítulos que repiten el título y los iconos que solo decoran.

## Comprobar y cambiar

Desde la carpeta del frontend:

```
node scripts/check-system.mjs --root .
```

Señala colores y medidas sueltos, controles nativos donde ya hay pieza y lo que está prohibido: mayúsculas por CSS, letra monoespaciada, punto medio, raya larga, signos de exclamación, emojis, degradados, sombras y el amarillo de la marca. Lo que se queda a propósito, como el `<button>` de cada casilla, está en `scripts/check-allowlist.json`.

```
npx playwright test e2e/sistema.spec.ts
```

Con el servidor de desarrollo arriba, comprueba en `/sistema` lo que hace cada pieza: foco, teclado, espera, errores, avisos y 320 px de ancho. Tarda menos de un minuto. Si cambias lo que hace una pieza, cambia ahí su prueba. Si le agregas un estado, ponlo en `app/sistema/Sample.tsx`.

Para cambiar un archivo compartido, haz el mismo cambio en los dos repos y anota su huella en cada uno:

```
node scripts/check-system.mjs --root . --rehash app/components/ui/Button.tsx --note "por qué cambió"
```

Uno nuevo necesita antes su renglón en `scripts/ui-drift.tsv`: ruta, `shared`, la huella vacía y una nota. `--hash-stock` llena la huella.
