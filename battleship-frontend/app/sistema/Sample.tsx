"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from "react";
import {
  AccessPanel, Button, ButtonLink, Card, CloseIcon, Dialog, Empty, EntryLayout, Field, IconButton, List, ListRow, Loading, Logo, MusicIcon,
  Notice, Section, Segmented, SegmentedTabs, Select, SiteHeader, SpeakerIcon, Table, TextInput, TextLink, Tile, Toaster, toast,
  type ButtonVariant, type TableColumn,
} from "../components/ui";

/** 32 letras sin un espacio: lo más largo que puede ser un nombre. */
const LONG_NAME = "capitanadelaflotadelnorteinvicta";

const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

type Held = "hover" | "focus" | "pressed";
const PSEUDO: [held: Held, pseudo: string, instead: string][] = [
  ["hover", ":hover", ""],
  ["focus", ":focus-visible", ":not([type=radio]:not(:checked))"], // en un grupo de opciones, el foco va en la elegida
  ["pressed", ":active", ""],
];

/**
 * Puntero, foco y presionado solo existen mientras se toca algo. Esto copia sus reglas, tal como están en el CSS,
 * a lo que lleve `data-held`: así se ven quietos y nunca muestran otra cosa que la pieza real.
 */
function holdStates() {
  const copies: string[] = [];
  const copy = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        for (const [held, pseudo, instead] of PSEUDO) {
          if (rule.selectorText.includes(pseudo)) copies.push(`[data-held=${held}] { ${rule.selectorText.replaceAll(pseudo, instead)} { ${rule.style.cssText} } }`);
        }
      } else if (rule instanceof CSSGroupingRule) copy(rule.cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) copy(sheet.cssRules);
  const style = document.createElement("style");
  style.textContent = copies.join("\n");
  document.head.append(style);
  return () => style.remove();
}

/** Una pieza en un estado, con su nombre encima. */
function State({ name, held, children }: { name: string; held?: Held; children: ReactNode }) {
  return (
    <div role="group" aria-label={name} data-held={held} className="grid min-w-0 content-start gap-2">
      <span aria-hidden="true" className="text-small text-subtle">{name}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const VARIANTS: ButtonVariant[] = ["primary", "secondary", "ghost", "danger"];
const BUTTON_STATES: { name: string; held?: Held; pending?: boolean; disabled?: boolean }[] = [
  { name: "normal" },
  { name: "puntero", held: "hover" },
  { name: "foco", held: "focus" },
  { name: "presionado", held: "pressed" },
  { name: "pendiente", pending: true },
  { name: "deshabilitado", disabled: true },
];

function Buttons() {
  const [created, setCreated] = useState(0);
  const [creating, setCreating] = useState(false);

  async function create() {
    setCreated(count => count + 1);
    setCreating(true);
    await wait(700);
    setCreating(false);
  }

  return (
    <Section id="botones" title="Botones y enlaces">
      <div className="grid gap-6">
        {VARIANTS.map(variant => (
          <div key={variant} className="flex flex-wrap gap-6">
            {BUTTON_STATES.map(({ name, held, ...state }) => (
              <State key={name} name={`${variant} ${name}`} held={held}><Button variant={variant} {...state}>Buscar rival</Button></State>
            ))}
          </div>
        ))}
        <div className="flex flex-wrap items-end gap-6">
          <State name="tamaño sm"><Button size="sm">Entrar</Button></State>
          <State name="tamaño md"><Button>Entrar</Button></State>
          <State name="tamaño lg"><Button size="lg">Entrar</Button></State>
          <State name="icono normal"><IconButton aria-label="Cerrar"><CloseIcon /></IconButton></State>
          <State name="icono foco" held="focus"><IconButton aria-label="Cerrar"><CloseIcon /></IconButton></State>
          <State name="icono presionado" held="pressed"><IconButton aria-label="Cerrar"><CloseIcon /></IconButton></State>
          <State name="icono deshabilitado"><IconButton aria-label="Cerrar" disabled><CloseIcon /></IconButton></State>
          {[false, true].map(off => (
            <State key={String(off)} name={off ? "sonido apagado" : "sonido encendido"}>
              <div className="flex">
                <IconButton aria-label="Música" aria-pressed={!off}><MusicIcon off={off} /></IconButton>
                <IconButton aria-label="Efectos de sonido" aria-pressed={!off}><SpeakerIcon off={off} /></IconButton>
              </div>
            </State>
          ))}
        </div>
        <State name="texto largo"><Button>Retar a {LONG_NAME}</Button></State>
        <State name="ancho completo"><Button variant="primary" size="lg" wide>Entrar a la mesa</Button></State>
        <State name="un clic, una mesa">
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="primary" pending={creating} onClick={create}>Crear mesa</Button>
            <p role="status" className="tabular-nums">Mesas creadas: {created}</p>
          </div>
        </State>
        <div className="flex flex-wrap gap-6">
          <State name="lleva a otra página"><ButtonLink href="#campos">Ir a campos</ButtonLink></State>
          <State name="enlace normal"><TextLink href="#campos">Ver todos los retos</TextLink></State>
          <State name="enlace puntero" held="hover"><TextLink href="#campos">Ver todos los retos</TextLink></State>
          <State name="enlace foco" held="focus"><TextLink href="#campos">Ver todos los retos</TextLink></State>
          <State name="enlace presionado" held="pressed"><TextLink href="#campos">Ver todos los retos</TextLink></State>
        </div>
        <p className="max-w-lg text-subtle">Dentro de un párrafo se comporta como texto y parte renglón con él: <TextLink href="#campos">mira cómo se arma una mesa y quién puede entrar en ella</TextLink> antes de invitar a alguien.</p>
      </div>
    </Section>
  );
}

const VISIBILITY = [
  { value: "public", label: "Público", note: "Aparece en la lista de retos." },
  { value: "link", label: "Con enlace", note: "Solo entra quien tenga el enlace." },
  { value: "private", label: "Solo yo", note: "Nadie más puede verlo." },
];
const SERIES = [{ value: 1, label: "Una partida" }, { value: 3, label: "Al mejor de 3" }];
const SIZES = [{ value: "9", label: "9×9" }, { value: "16", label: "16×16" }, { value: "30", label: "30×16" }];

function Fields() {
  const [visibility, setVisibility] = useState("public");
  const [size, setSize] = useState("16");
  const [series, setSeries] = useState(1);
  return (
    <Section id="campos" title="Campos">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Nombre de la mesa" help="La ven quienes buscan rival."><TextInput placeholder="Mesa de alba" /></Field>
        <State name="foco" held="focus"><TextInput aria-label="Nombre" defaultValue="alba" /></State>
        <Field label="Usuario" help="De 3 a 32 letras o números." error="Ese usuario ya existe. Elige otro."><TextInput defaultValue={LONG_NAME} /></Field>
        <Field label="Correo"><TextInput disabled defaultValue="No se puede cambiar" /></Field>
        <Field label="Modo" help="Gana quien se quede con más casillas."><Select><option>Territorio</option><option>{LONG_NAME}</option></Select></Field>
        <Field label="Tablero" error="Elige un tablero."><Select defaultValue=""><option value="">Sin elegir</option><option>9×9</option></Select></Field>
        <Field label="Rival"><Select disabled><option>La CPU</option></Select></Field>
        <State name="foco del selector" held="focus"><Select aria-label="Modo"><option>Territorio</option></Select></State>
        <State name="suelto, sm y md">
          <div className="flex flex-wrap items-center gap-3">
            <Select size="sm" aria-label="Dificultad"><option>Principiante, 9×9</option></Select>
            <Select aria-label="Dificultad"><option>Principiante, 9×9</option></Select>
          </div>
        </State>
        <Field label="Quién puede jugarlo" help={VISIBILITY.find(option => option.value === visibility)?.note}>
          <Segmented options={VISIBILITY} value={visibility} onValueChange={setVisibility} />
        </Field>
        <Field label="Dificultad" error="Elige un tamaño más chico para jugar en este teléfono.">
          <Segmented options={SIZES} value={size} onValueChange={setSize} />
        </Field>
        <Field label="Partidas" help="En cooperativo siempre es una."><Segmented options={SERIES} value={series} onValueChange={setSeries} disabled /></Field>
      </div>
    </Section>
  );
}

function Choices() {
  const [tool, setTool] = useState("open");
  const [tab, setTab] = useState("guest");
  return (
    <Section id="opciones" title="Opciones y pestañas">
      <div className="grid gap-6 lg:grid-cols-2">
        <State name="opción normal"><Segmented label="Al tocar una casilla" options={[{ value: "open", label: "Abrir" }, { value: "chord", label: "Despejar", disabled: true }, { value: "flag", label: "Marcar" }]} value={tool} onValueChange={setTool} /></State>
        <State name="opción foco" held="focus"><Segmented label="Con foco" options={SIZES} value="16" onValueChange={() => {}} /></State>
        <Card>
          <SegmentedTabs label="Cómo entrar" value={tab} onValueChange={setTab} tabs={[
            { value: "guest", label: "Invitado", panel: <Field label="Apodo" className="pt-4"><TextInput /></Field> },
            { value: "login", label: "Entrar", panel: <p className="pt-4">Aquí van usuario y contraseña.</p> },
            { value: "register", label: "Crear cuenta", panel: <p className="pt-4">Aquí va la cuenta nueva.</p> },
          ]} />
        </Card>
      </div>
    </Section>
  );
}

const PLAYERS = [
  { place: 1, name: "diego", rating: 1342, wins: 48, losses: 12, time: "0:42.1", mines: 0, moves: 61 },
  { place: 2, name: LONG_NAME, rating: 1288, wins: 140, losses: 131, time: "0:58.4", mines: 1, moves: 74 },
  { place: 3, name: "alba", rating: 1216, wins: 21, losses: 19, time: "1:03.0", mines: 0, moves: 80 },
  { place: 12, name: "bruno", rating: 984, wins: 7, losses: 22, time: "12:41.7", mines: 3, moves: 212 },
];
type Player = (typeof PLAYERS)[number];

const isMe = (player: Player) => player.name === "alba";
const PLACE: TableColumn<Player> = { label: "Lugar", kind: "place", value: player => player.place };
const NAME: TableColumn<Player> = { label: "Nombre", kind: "name", value: player => player.name };
const DUELS: TableColumn<Player>[] = [
  PLACE,
  NAME,
  { label: "Rating", strong: true, value: player => player.rating },
  { label: "Ganadas", value: player => player.wins },
  { label: "Perdidas", value: player => player.losses },
];
const MARKS: TableColumn<Player>[] = [
  PLACE,
  NAME,
  { label: "Tiempo", strong: true, value: player => player.time },
  { label: "Minas", wideOnly: true, value: player => player.mines },
  { label: "Acciones", wideOnly: true, value: player => player.moves },
];

function Lists() {
  const [closing, setClosing] = useState(false);
  const [open, setOpen] = useState(true);
  return (
    <div id="listas" className="grid gap-section lg:grid-cols-2">
      <Section title="Mesas">
        <List>
          {open && <ListRow title="Tu mesa espera rival" detail="Territorio, 16×16" action={<Button size="sm" onClick={() => setClosing(true)}>Cerrar mesa</Button>} />}
          <ListRow title={`${LONG_NAME} espera rival`} detail="Carrera espejo, 9×9, van 1 a 0" action={<><Button size="sm" variant="ghost">Copiar enlace</Button><Button size="sm">Entrar</Button></>} />
        </List>
        <Dialog open={closing} onClose={() => setClosing(false)} title="Cerrar mesa" description="Quien tenga el enlace ya no podrá entrar." closeOnOutsideClick={false}
          actions={<><Button onClick={() => setClosing(false)}>Dejarla abierta</Button><Button variant="danger" onClick={() => { setClosing(false); setOpen(false); }}>Cerrar mesa</Button></>} />
      </Section>
      <Section title="Los mejores" action={<TextLink href="#clasificacion">Ver completa</TextLink>}>
        <List ordered>
          {PLAYERS.map(player => <ListRow key={player.place} lead={player.place} title={player.name} own={isMe(player)} action={<span className="font-semibold tabular-nums">{player.rating}</span>} />)}
        </List>
      </Section>
      <Section id="clasificacion" title="Clasificación"><Table columns={DUELS} rows={PLAYERS} rowKey={player => player.place} isOwn={isMe} /></Section>
      <Section title="Mejores marcas" action={<Button size="sm">Jugar</Button>}><Table columns={MARKS} rows={PLAYERS} rowKey={player => player.place} isOwn={isMe} /></Section>
      <Section title="Historial"><Empty action={<Button>Buscar rival</Button>}>Todavía no juegas ninguna partida. La primera aparecerá aquí.</Empty></Section>
      <Section title={`Marca de ${LONG_NAME}`} action={<TextLink href="#listas">Ver todos los retos</TextLink>}><Loading label="Cargando la marca" /></Section>
      <Section size="lg" title="La única de la página" action={<TextLink href="#listas">Volver a la mesa</TextLink>} className="lg:col-span-2"><p className="text-subtle">Su título mide 24 en vez de 20.</p></Section>
    </div>
  );
}
function Notices() {
  const [full, setFull] = useState(false);
  return (
    <Section id="avisos" title="Avisos">
      <div className="grid gap-6">
        <Notice>Guardamos tu avance en este navegador.</Notice>
        <Notice tone="error" action={<Button size="sm">Reintentar</Button>}>No se pudieron cargar las mesas. Revisa tu conexión.</Notice>
        <Notice>{LONG_NAME} se fue de la mesa.</Notice>
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={() => setFull(!full)}>Entrar a una mesa llena</Button>
          <Notice tone="error">{full && "La mesa ya está llena. Busca otra."}</Notice>
        </div>
      </div>
    </Section>
  );
}

const MODES = [
  { value: "territory", label: "Territorio", note: "Gana quien se quede con más casillas." },
  { value: "coop", label: "Cooperativo", note: "Despejan el campo juntos y nadie pierde rating." },
];

/** Se dibuja solo mientras el diálogo está abierto: así cada vez empieza limpio. */
function TableForm({ first, sending, onSend }: { first: RefObject<HTMLInputElement | null>; sending: boolean; onSend: () => void }) {
  const [mode, setMode] = useState(MODES[0]);
  const [size, setSize] = useState("16");
  const [series, setSeries] = useState(1);
  const together = mode.value === "coop";
  return (
    <form className="grid gap-4" onSubmit={event => { event.preventDefault(); if (!sending) onSend(); }}>
      <Field label="Nombre de la mesa"><TextInput ref={first} name="table" /></Field>
      <Field label="Modo" help={mode.note}>
        <Select value={mode.value} onChange={event => setMode(MODES.find(item => item.value === event.target.value) ?? MODES[0])}>
          {MODES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </Select>
      </Field>
      <Field label="Dificultad"><Segmented options={SIZES} value={size} onValueChange={setSize} /></Field>
      <Field label="Partidas"><Segmented options={SERIES} value={together ? 1 : series} onValueChange={setSeries} disabled={together} /></Field>
      <Button type="submit" variant="primary" size="lg" wide pending={sending} className="mt-2">Crear mesa</Button>
    </form>
  );
}

function Dialogs() {
  const [open, setOpen] = useState<"rules" | "table" | "resign" | null>(null);
  const [sending, setSending] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const close = () => setOpen(null);

  async function send() {
    setSending(true);
    await wait(700);
    setSending(false);
    close();
  }

  return (
    <Section id="dialogos" title="Diálogos">
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => setOpen("rules")}>Ver reglas</Button>
        <Button onClick={() => setOpen("table")}>Armar una mesa</Button>
        <Button variant="danger" onClick={() => setOpen("resign")}>Rendirse</Button>
      </div>
      <Dialog open={open === "rules"} onClose={close} title={`Reglas de la mesa de ${LONG_NAME}`} actions={<Button variant="primary" onClick={close}>Entendido</Button>}>
        {Array.from({ length: 12 }, (_, index) => <p key={index}>Cada número dice cuántas minas tocan esa casilla. Pisar una quita 8 puntos y te detiene dos segundos y medio.</p>)}
      </Dialog>
      <Dialog open={open === "table"} onClose={close} title="Armar una mesa" closeOnOutsideClick={false} locked={sending} initialFocus={first}>
        {open === "table" && <TableForm first={first} sending={sending} onSend={send} />}
      </Dialog>
      <Dialog open={open === "resign"} onClose={close} title="Rendirse" description="bruno gana la partida y pierdes 12 puntos de rating." closeOnOutsideClick={false}
        actions={<><Button onClick={close}>Seguir jugando</Button><Button variant="danger" onClick={close}>Rendirse</Button></>} />
    </Section>
  );
}

function Board() {
  const open = (index: number) => index % 9 < 4 || index > 62;
  return (
    <Section id="tablero" title="Tablero" action={<Button size="sm" onClick={() => toast("Enlace copiado")}>Copiar enlace</Button>}>
      <div className="flex flex-wrap gap-6">
        <div aria-hidden="true" className="ui-board" style={{ "--cell": "32px", gridTemplateColumns: "repeat(9, var(--cell))" } as CSSProperties}>
          {Array.from({ length: 81 }, (_, index) => <span key={index} className="ui-cell" data-open={open(index) ? "" : undefined}>{index === 3 && 1}</span>)}
        </div>
        {(["hover", "focus", "pressed"] as const).map(held => (
          <State key={held} name={{ hover: "puntero", focus: "foco", pressed: "presionada" }[held]} held={held}>
            <div aria-hidden="true" className="ui-board" style={{ "--cell": "48px" } as CSSProperties}><span tabIndex={-1} className="ui-cell" /></div>
          </State>
        ))}
      </div>
    </Section>
  );
}

function Brand() {
  return (
    <Section id="marca" title="Marca y tarjetas">
      <div className="grid gap-6">
        <div className="flex flex-wrap items-center gap-8"><Logo /><Tile size={34} alt="NightlyGames" /><Tile size={48} alt="NightlyGames" /></div>
        <Card className="max-w-lg">
          <h3 className="text-title">Contra alguien</h3>
          <p className="mt-2 text-subtle">Los dos en el mismo tablero. Gana quien se quede con más casillas.</p>
          <div className="mt-6 flex flex-wrap gap-3"><Button variant="primary" size="lg">Buscar rival</Button><Button size="lg">Crear mesa</Button></div>
        </Card>
      </div>
    </Section>
  );
}

const nothingToWatch = () => () => {};

/** Los avisos flotantes. Va uno por app: donde el layout ya lo trae, la muestra no pone otro. */
function OwnToaster() {
  const missing = useSyncExternalStore(nothingToWatch, () => !document.querySelector(".z-toast:not(#sistema *)"), () => false);
  return missing && <Toaster />;
}

export function Sample() {
  const root = useRef<HTMLDivElement>(null);
  const failedToLeave = useRef(false);
  useEffect(() => {
    root.current!.dataset.ready = ""; // desde aquí la página ya responde: lo esperan las pruebas
    return holdStates();
  }, []);

  return (
    <div ref={root} id="sistema" className="bg-page text-text">
      <SiteHeader game="Sistema visual" user={{ name: LONG_NAME, rating: 1216 }}
        nav={[{ href: "#botones", label: "Botones", current: true }, { href: "#campos", label: "Campos" }, { href: "#listas", label: "Listas" }, { href: "#dialogos", label: "Diálogos" }]}
        onLogout={async () => {
          await wait(300);
          if (failedToLeave.current) return;
          failedToLeave.current = true;
          throw new Error("sin conexión"); // solo la primera vez
        }} />
      <div className="mx-auto grid w-page gap-section py-8">
        <h1 className="text-title-lg">Sistema visual</h1>
        <Buttons />
        <Fields />
        <Choices />
        <Lists />
        <Notices />
        <Dialogs />
        <Board />
        <Brand />
      </div>
      <EntryLayout game="Battleship" description="Diez barcos por bando en un mar de 10×10, contra alguien o contra la CPU.">
        <AccessPanel
          guestActions={[{ label: "Jugar solo", onSelect: () => toast("Entraste como invitado") }, { label: "Buscar rival", onSelect: () => toast("Buscando rival") }]}
          onLogin={async () => { await wait(300); return "No se pudo conectar con el servidor. Inténtalo de nuevo."; }}
          onRegister={async () => { await wait(300); return { field: "username", message: "Ese usuario ya existe. Elige otro." }; }}
          limits={{ name: 32, username: 32, password: 72 }}
        />
      </EntryLayout>
      <OwnToaster />
    </div>
  );
}
