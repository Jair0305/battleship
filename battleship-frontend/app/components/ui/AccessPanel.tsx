"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "./Button";
import { cx } from "./cx";
import { Field, TextInput } from "./Field";
import { Notice } from "./Notice";
import { SegmentedTabs } from "./Segmented";

export type AccessTab = "guest" | "login" | "register";
export type AccessField = "name" | "username" | "password" | "confirmation";

/** Nada si salió bien. Un texto si el error es general; con `field`, si es de un campo. */
export type AccessResult = void | string | { field: AccessField; message: string };

export interface GuestAction {
  /** Lo que pasa al tocarlo: "Jugar solo", "Buscar rival", "Entrar a la mesa". */
  label: string;
  /** Recibe el nombre escrito, o una cadena vacía. */
  onSelect: (name: string) => AccessResult | Promise<AccessResult>;
}

/** Hasta cuánto se puede escribir en cada campo. */
export type AccessLimits = Partial<Record<"name" | "username" | "password", number>>;

export interface AccessPanelProps {
  /** Uno o dos. El primero es el principal y es el que corre al pulsar Enter. */
  guestActions: readonly GuestAction[];
  onLogin: (values: { username: string; password: string }) => AccessResult | Promise<AccessResult>;
  onRegister: (values: { username: string; password: string; confirmation: string }) => AccessResult | Promise<AccessResult>;
  /** Lo que acepta el servidor de cada juego. Sin límite, no se corta nada de lo que se escribe. */
  limits?: AccessLimits;
  initialTab?: AccessTab;
  className?: string;
}

type Errors = Partial<Record<AccessField | "general", string>>;

const UNEXPECTED = "No se pudo entrar. Revisa tu conexión e inténtalo de nuevo.";

const read = (form: HTMLFormElement, field: AccessField) => String(new FormData(form).get(field) ?? "");

/** Lo que comparten los tres formularios: esperar, guardar cada error donde toca y no aceptar dos envíos. */
function useAccess() {
  const [errors, setErrors] = useState<Errors>({});
  const [failures, setFailures] = useState(0);
  const [running, setRunning] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function fail(next: Errors) {
    setErrors(next);
    setFailures(count => count + 1);
  }

  function run(id: string, action: () => AccessResult | Promise<AccessResult>) {
    if (pending) return;
    setErrors({});
    setRunning(id);
    startTransition(async () => {
      let result: AccessResult;
      try {
        result = await action();
      } catch {
        result = UNEXPECTED;
      }
      if (result) fail(typeof result === "string" ? { general: result } : { [result.field]: result.message });
    });
  }

  /** Corregir un campo quita su error; los demás se quedan. */
  function clear(field: AccessField) {
    if (errors[field]) setErrors(previous => ({ ...previous, [field]: undefined }));
  }

  return { errors, failures, fail, clear, run, pendingId: pending ? running : null };
}

interface AccessFormProps {
  access: ReturnType<typeof useAccess>;
  /** `button` es el que se pulsó. Con Enter, el navegador elige el primero. */
  onSubmit: (form: HTMLFormElement, button: HTMLElement | null) => void;
  children: ReactNode;
}

function AccessForm({ access, onSubmit, children }: AccessFormProps) {
  const { errors, failures, pendingId } = access;
  const form = useRef<HTMLFormElement>(null);

  // El foco va al primer campo con error cuando su mensaje ya está en la página, y solo al enviar.
  useEffect(() => {
    if (failures) form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
  }, [failures]);

  return (
    // `method` evita que una contraseña acabe en la dirección si se envía antes de que cargue la página.
    <form
      ref={form}
      method="post"
      noValidate
      className="grid gap-4 pt-6"
      onSubmit={event => {
        event.preventDefault();
        if (!pendingId) onSubmit(event.currentTarget, event.nativeEvent.submitter);
      }}
    >
      {children}
      <Notice tone="error" className="text-small">{errors.general}</Notice>
    </form>
  );
}

function GuestForm({ actions, limits }: { actions: readonly GuestAction[]; limits?: AccessLimits }) {
  const access = useAccess();
  function submit(form: HTMLFormElement, button: HTMLElement | null) {
    const action = actions.find(item => item.label === button?.getAttribute("value")) ?? actions[0];
    access.run(action.label, () => action.onSelect(read(form, "name").trim()));
  }
  return (
    <AccessForm access={access} onSubmit={submit}>
      <Field label="Nombre" error={access.errors.name}>
        <TextInput name="name" autoComplete="nickname" placeholder="Opcional" maxLength={limits?.name} onChange={() => access.clear("name")} />
      </Field>
      <div className="mt-2 grid gap-3">
        {actions.map((action, index) => (
          <Button
            key={action.label}
            type="submit"
            value={action.label}
            variant={index === 0 ? "primary" : "secondary"}
            size="lg"
            wide
            pending={access.pendingId === action.label}
            disabled={access.pendingId !== null && access.pendingId !== action.label}
          >
            {action.label}
          </Button>
        ))}
      </div>
    </AccessForm>
  );
}

function LoginForm({ onLogin, limits }: Pick<AccessPanelProps, "onLogin" | "limits">) {
  const access = useAccess();
  function submit(form: HTMLFormElement) {
    const values = { username: read(form, "username").trim(), password: read(form, "password") };
    const errors: Errors = {};
    if (!values.username) errors.username = "Escribe tu usuario.";
    if (!values.password) errors.password = "Escribe tu contraseña.";
    if (Object.keys(errors).length) access.fail(errors);
    else access.run("login", () => onLogin(values));
  }
  return (
    <AccessForm access={access} onSubmit={submit}>
      <Field label="Usuario" error={access.errors.username}>
        <TextInput name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={limits?.username} required onChange={() => access.clear("username")} />
      </Field>
      <Field label="Contraseña" error={access.errors.password}>
        <TextInput name="password" type="password" autoComplete="current-password" maxLength={limits?.password} required onChange={() => access.clear("password")} />
      </Field>
      <Button type="submit" variant="primary" size="lg" wide pending={access.pendingId !== null} className="mt-2">Entrar</Button>
    </AccessForm>
  );
}

function RegisterForm({ onRegister, limits }: Pick<AccessPanelProps, "onRegister" | "limits">) {
  const access = useAccess();
  function submit(form: HTMLFormElement) {
    const values = { username: read(form, "username").trim(), password: read(form, "password"), confirmation: read(form, "confirmation") };
    const errors: Errors = {};
    if (!values.username) errors.username = "Escribe tu usuario.";
    if (!values.password) errors.password = "Escribe una contraseña.";
    else if (values.confirmation !== values.password) errors.confirmation = "No coincide con la contraseña.";
    if (Object.keys(errors).length) access.fail(errors);
    else access.run("register", () => onRegister(values));
  }
  return (
    <AccessForm access={access} onSubmit={submit}>
      <Field label="Usuario" error={access.errors.username}>
        <TextInput name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={limits?.username} required onChange={() => access.clear("username")} />
      </Field>
      <Field label="Contraseña" error={access.errors.password}>
        <TextInput name="password" type="password" autoComplete="new-password" maxLength={limits?.password} required onChange={() => access.clear("password")} />
      </Field>
      <Field label="Repite la contraseña" error={access.errors.confirmation}>
        <TextInput name="confirmation" type="password" autoComplete="new-password" maxLength={limits?.password} required onChange={() => access.clear("confirmation")} />
      </Field>
      <Button type="submit" variant="primary" size="lg" wide pending={access.pendingId !== null} className="mt-2">Crear cuenta</Button>
    </AccessForm>
  );
}

/**
 * Entrar a jugar: como invitado, con cuenta o creando una. No sabe de ningún juego: recibe las funciones, espera
 * a que terminen y muestra el error que devuelvan. Aquí solo se revisa que no falte nada y que la contraseña se
 * repita igual; las reglas de cada juego van en su función. Va dentro de `EntryLayout`.
 */
export function AccessPanel({ guestActions, onLogin, onRegister, limits, initialTab = "guest", className }: AccessPanelProps) {
  const [tab, setTab] = useState<AccessTab>(initialTab);
  return (
    <section aria-label="Entrar a jugar" className={cx("w-full lg:rounded-card lg:bg-surface lg:p-card lg:[--segmented-track:var(--color-page)]", className)}>
      <SegmentedTabs
        label="Cómo entrar"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: "guest", label: "Invitado", panel: <GuestForm actions={guestActions} limits={limits} /> },
          { value: "login", label: "Entrar", panel: <LoginForm onLogin={onLogin} limits={limits} /> },
          { value: "register", label: "Crear cuenta", panel: <RegisterForm onRegister={onRegister} limits={limits} /> },
        ]}
      />
    </section>
  );
}
