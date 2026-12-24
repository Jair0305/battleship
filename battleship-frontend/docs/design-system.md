# Sistema visual de NightlyGames

Lo comparten Buscaminas y Battleship. Estos archivos son iguales byte a byte en los dos repos: `app/styles/nightly.css`, `tailwind.nightly.ts`, `app/components/ui/`, `public/brand/`, `scripts/` y este documento. Lo de un solo juego, como los números, los barcos o el agua, va en `app/styles/game.css` y en los componentes de ese juego.

La idea: **el cuadro del logo es la casilla**. Lo que parece cuadro se puede tocar; lo abierto es piso plano. La interfaz es blanco, negro y gris. El color solo informa del juego.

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
| Un botón de solo icono | `IconButton` | `aria-label` obligatorio |
| Pedir un dato | `Field` con `TextInput` o `Select` | La etiqueta siempre se ve |
| Elegir uno de 2 a 4 valores | `Segmented` | Con más valores, `Select` |
| Cambiar de panel en la misma página | `SegmentedTabs` | Si cada opción tiene su dirección, usa enlaces |
| Elegir modo o llenar un formulario | `Card` | Una sección normal no lleva tarjeta |
| Mesas, clasificación, historial | `List` y `ListRow` | Los nombres parten renglón, no se cortan |
| Confirmar o pedir algo aparte | `Dialog` | Siempre montado; cambia `open` |
| Un error o un dato junto a su causa | `Notice` | Siempre montado; cambia su texto |
| Confirmar algo que ya pasó | `toast()` | Nunca para un error que hay que atender |
| Esperar datos, o que no haya | `Loading`, `Empty` | `Empty` dice qué se puede hacer |
| La marca | `Logo`, `Tile` | Mínimo 210 y 32 px |
| Cabecera y pie | `SiteHeader`, `SiteFooter` | El pie no va en una partida |
| La entrada | `EntryLayout` con `AccessPanel` | Ya trae la animación y el pie |

`className` sirve para colocar una pieza, no para cambiar su aspecto. Si a una pieza le falta algo, amplíala aquí para los dos juegos; no copies sus clases.

## Ejemplos

### Botones

```tsx
<Button variant="primary" pending={creating} onClick={create}>Crear mesa</Button>
<ButtonLink href="/solo" size="lg">Jugar</ButtonLink>
<IconButton aria-label="Cerrar"><CloseIcon /></IconButton>
```

- `primary` es lo principal; `secondary`, lo demás y el valor por defecto; `ghost`, el apoyo en una barra ("Repetir", "Salir"); `danger`, lo que no se puede deshacer ("Rendirse").
- `sm` va en barras y listas, `md` es el normal y `lg` va en tarjetas de modo y formularios. `wide` ocupa todo el ancho.
- Para esperar usa `pending`, no `disabled`: la caja mide lo mismo, el foco se queda y el segundo clic no cuenta. La etiqueta no cambia. Si la respuesta llega antes de 120 ms, el giro ni asoma.

### Campos

```tsx
<Field label="Nombre de la mesa" help="La ven quienes buscan rival." error={error}>
  <TextInput name="table" maxLength={40} />
</Field>

<Select size="sm" aria-label="Dificultad" value={level} onChange={event => setLevel(event.target.value)}>
  <option value="9">Principiante, 9×9</option>
</Select>
```

`Field` une la etiqueta, la ayuda y el error con el control. Suelto, un control necesita `aria-label`.

### Elegir

```tsx
<Segmented label="Al tocar una casilla" value={tool} onValueChange={setTool}
  options={[{ value: "open", label: "Abrir" }, { value: "flag", label: "Marcar" }]} />

<SegmentedTabs label="Cómo entrar" value={tab} onValueChange={setTab}
  tabs={[{ value: "guest", label: "Invitado", panel: <Guest /> }, { value: "login", label: "Entrar", panel: <Login /> }]} />
```

### Listas y tarjetas

```tsx
<h2 className="text-title-sm">Mesas</h2>
<List className="mt-2">
  <ListRow title="bruno espera rival" detail="Territorio, 16×16" action={<Button size="sm">Entrar</Button>} />
</List>

<List ordered>
  <ListRow lead={1} title="diego" action={<span className="font-semibold tabular-nums">1342</span>} />
</List>

<Loading label="Cargando mesas" />
<Empty action={<Button>Crear mesa</Button>}>Nadie espera rival. Crea una mesa y te avisamos cuando llegue alguien.</Empty>

<Card>
  <h2 className="text-title">Contra alguien</h2>
  <Button variant="primary" size="lg" className="mt-6">Buscar rival</Button>
</Card>
```

### Diálogo

```tsx
<Dialog open={open} onClose={() => setOpen(false)} title="Rendirse" closeOnOutsideClick={false} locked={leaving}
  description="bruno gana la partida y pierdes 12 puntos de rating."
  actions={<>
    <Button onClick={() => setOpen(false)} disabled={leaving}>Seguir jugando</Button>
    <Button variant="danger" pending={leaving} onClick={resign}>Rendirse</Button>
  </>}
/>
```

- `description` es lo que hay que saber antes de decidir, y un lector de pantalla lo lee al abrir. Los campos y todo lo demás van como contenido.
- `closeOnOutsideClick={false}` si confirma algo o tiene campos. `locked` mientras se envía. `initialFocus` si lo primero es escribir.
- El foco vuelve al botón que lo abrió. Si ese botón ya no está, llévalo tú al resultado.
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

La página actual se marca sola por su dirección; `current` lo decide a mano. Si `onLogout` devuelve una promesa, el botón espera, y si falla se avisa ahí mismo.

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
- Un aviso que no es del formulario, como el de una sesión que terminó, va en un `Notice` antes del panel.
- La animación corre una vez por sesión y no bloquea nada. En la segunda visita, con movimiento reducido, sin JavaScript o si el video falla, queda el logo en el mismo sitio.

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
- Medidas con nombre: `w-page`, `px-gutter`, `p-card`, `h-header`, `h-control`, `h-field`, `rounded-control`, `rounded-card`, `z-header`, `z-toast`, `duration-fast`.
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
- Un enlace dentro de un párrafo va subrayado: `underline underline-offset-4`.

## Comprobar y cambiar

Desde la carpeta del frontend:

```
node scripts/check-system.mjs --root .
```

Señala colores y medidas sueltos, controles nativos donde ya hay pieza y lo que está prohibido: mayúsculas por CSS, letra monoespaciada, punto medio, raya larga, signos de exclamación, emojis, degradados, sombras y el amarillo de la marca. La única excepción esperada es el `<button>` de cada casilla.

Para cambiar un archivo compartido, haz el mismo cambio en los dos repos y anota su huella en cada uno:

```
node scripts/check-system.mjs --root . --rehash app/components/ui/Button.tsx --note "por qué cambió"
```
