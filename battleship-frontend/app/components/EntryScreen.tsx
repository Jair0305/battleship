"use client";

import { useRouter } from "next/navigation";
import { useSessionNotice } from "../hooks/useSessionUser";
import { ApiError, errorText, login, register } from "../lib/api";
import { AccessPanel, EntryLayout, type AccessField, type AccessResult, type AccessTab, type GuestAction } from "./ui";

/** What the server accepts. */
const LIMITS = { name: 32, username: 64 };

/** The only way in: the home page, /login, /register and a link to a table show this same screen. */
export function EntryScreen({
  tab,
  about = "Diez barcos por bando en un mar de 10×10, contra alguien o contra la CPU.",
  play,
  practice = false,
  onPlay,
}: {
  tab?: AccessTab;
  about?: string;
  /** What the guest's button does. */
  play: string;
  /** Offer a match against the computer, which needs no session. */
  practice?: boolean;
  onPlay: (name: string) => Promise<unknown>;
}) {
  const router = useRouter();
  const notice = useSessionNotice();
  const guestActions: GuestAction[] = [{ label: play, onSelect: (name) => attempt("guest", onPlay(name)) }];
  if (practice) guestActions.push({ label: "Jugar contra la CPU", onSelect: () => router.push("/practica") });

  return (
    <EntryLayout className="entry" game="Battleship" description={<span className="wrap-anywhere">{about}</span>}>
      {notice && <p role="alert" className="mb-6">{notice}</p>}
      <AccessPanel
        initialTab={tab}
        limits={LIMITS}
        guestActions={guestActions}
        onLogin={({ username, password }) => attempt("login", login(username, password))}
        onRegister={({ username, password, confirmation }) => attempt("register", register(username, password, confirmation))}
      />
    </EntryLayout>
  );
}

/** The server answers with a phrase; its status says which field it talks about. */
const FIELDS: Partial<Record<string, AccessField>> = {
  "login 401": "password",
  "register 409": "username",
  "register 400": "password",
};

async function attempt(tab: AccessTab, going: Promise<unknown>): Promise<AccessResult> {
  try {
    await going;
  } catch (error) {
    const message = errorText(error);
    const field = error instanceof ApiError ? FIELDS[`${tab} ${error.status}`] : undefined;
    return field ? { field, message } : message;
  }
}
