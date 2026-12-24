"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { useSessionNotice } from "../hooks/useSessionUser";
import { ApiError, errorText, login, register } from "../lib/api";
import { GameButton, cn, gameButtonClassName } from "./nightly/primitives";

export type EntryTab = "guest" | "login" | "register";

type Fields = { name: string; username: string; password: string; repeat: string };
/** What is wrong, next to its field. `form` is for everything else. */
type Problems = Partial<Record<keyof Fields | "form", string>>;

const TABS: Array<{ key: EntryTab; label: string }> = [
  { key: "guest", label: "Invitado" },
  { key: "login", label: "Entrar" },
  { key: "register", label: "Crear cuenta" },
];

/** The only way in: the home page, /login, /register and a link to a table show this same screen. */
export function EntryScreen({
  tab: firstTab = "guest",
  about = "Diez barcos por bando en un mar de 10×10, contra alguien o contra la CPU.",
  play,
  practice = false,
  onPlay,
}: {
  tab?: EntryTab;
  about?: ReactNode;
  /** What the guest's button does. */
  play: string;
  /** Offer a match against the computer, which needs no session. */
  practice?: boolean;
  onPlay: (name: string) => Promise<unknown>;
}) {
  const id = useId();
  const notice = useSessionNotice();
  const form = useRef<HTMLFormElement>(null);
  const [tab, setTab] = useState(firstTab);
  const [fields, setFields] = useState<Fields>({ name: "", username: "", password: "", repeat: "" });
  const [problems, setProblems] = useState<Problems>({});
  const [pending, setPending] = useState(false);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [problems]);

  const choose = (next: EntryTab) => {
    setTab(next);
    setProblems({});
  };

  const moveTab = (event: KeyboardEvent) => {
    const index = TABS.findIndex(({ key }) => key === tab);
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const { key } = TABS[(next + TABS.length) % TABS.length];
    choose(key);
    document.getElementById(`${id}-${key}`)?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const found = tab === "guest" ? {} : check(tab, fields);
    setProblems(found);
    if (Object.keys(found).length) return;
    setPending(true);
    try {
      if (tab === "guest") await onPlay(fields.name);
      else if (tab === "login") await login(fields.username.trim(), fields.password);
      else await register(fields.username.trim(), fields.password, fields.repeat);
      // It stays pending: whoever showed this screen replaces it now that there is a session.
    } catch (error) {
      setProblems(explain(tab, error));
      setPending(false);
    }
  };

  const field = (key: keyof Fields) => ({
    value: fields[key],
    problem: problems[key],
    onChange: (value: string) => setFields((current) => ({ ...current, [key]: value })),
  });

  return (
    <main className="entry px-gutter py-6">
      <div className="min-w-0">
        <h1 className="font-display text-4xl uppercase leading-none sm:text-5xl lg:text-6xl">Battleship</h1>
        <p className="mt-3 min-h-12 max-w-xl leading-6 text-night-muted [overflow-wrap:anywhere]">{about}</p>
        <div className="night-scene mt-6 hidden lg:block" aria-hidden="true" />
      </div>

      <div className="nightly-frame-strong min-w-0 rounded-night p-4 sm:p-5">
        {notice && <p role="alert" className="mb-4 leading-6">{notice}</p>}
        <div role="tablist" aria-label="Cómo entrar" className="entry-tabs" onKeyDown={moveTab}>
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              id={`${id}-${key}`}
              type="button"
              role="tab"
              aria-selected={key === tab}
              aria-controls={`${id}-panel`}
              tabIndex={key === tab ? 0 : -1}
              disabled={pending}
              onClick={() => choose(key)}
              className="nightly-segment"
            >
              {label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
          <form ref={form} onSubmit={submit} noValidate className="mt-5 grid gap-4">
            {tab === "guest" ? (
              <Field {...field("name")} label="Nombre" name="nickname" autoComplete="nickname" placeholder="Opcional" maxLength={32} />
            ) : (
              <>
                <Field {...field("username")} label="Usuario" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={64} />
                <Field
                  {...field("password")}
                  label="Contraseña"
                  name="password"
                  type="password"
                  autoComplete={tab === "login" ? "current-password" : "new-password"}
                />
                {tab === "register" && (
                  <Field {...field("repeat")} label="Repite la contraseña" name="password-repeat" type="password" autoComplete="new-password" />
                )}
              </>
            )}

            {problems.form && <p role="alert" className="text-sm leading-6 text-[#ffb3b8]">{problems.form}</p>}
            <GameButton type="submit" size="lg" pending={pending} className="w-full">
              {tab === "guest" ? play : TABS.find(({ key }) => key === tab)!.label}
            </GameButton>
            {tab === "guest" && practice && (
              <Link href="/practica" className={cn(gameButtonClassName("secondary", "lg"), "w-full")}>Jugar contra la CPU</Link>
            )}
          </form>
        </div>
      </div>
    </main>
  );
}

function check(tab: "login" | "register", { username, password, repeat }: Fields) {
  const problems: Problems = {};
  if (!username.trim()) problems.username = "Escribe tu usuario.";
  if (!password) problems.password = tab === "login" ? "Escribe tu contraseña." : "Escribe una contraseña.";
  else if (tab === "register" && repeat !== password) problems.repeat = "Las contraseñas no coinciden.";
  return problems;
}

/** The server answers with a phrase; its status says which field it talks about. */
function explain(tab: EntryTab, error: unknown): Problems {
  const status = error instanceof ApiError ? error.status : 0;
  const text = errorText(error);
  if (tab === "login" && status === 401) return { password: text };
  if (tab === "register" && status === 409) return { username: text };
  if (tab === "register" && status === 400) return { password: text };
  return { form: text };
}

function Field({
  label,
  problem,
  onChange,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> & {
  label: string;
  problem?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input
        {...input}
        id={id}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        className="nightly-input mt-1.5"
      />
      {problem && <p id={`${id}-problem`} className="mt-1.5 text-sm leading-5 text-[#ffb3b8]">{problem}</p>}
    </div>
  );
}
