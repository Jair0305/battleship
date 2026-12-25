import type { ReactNode } from "react";
import { Page } from "./Page";

/** A page that only says what happened. Its buttons, inside, are the ways on. */
export function MessagePage({ title, text, urgent = false, children }: {
  title: string;
  text: ReactNode;
  /** It took the place of what the person was doing. */
  urgent?: boolean;
  children: ReactNode;
}) {
  return (
    <Page>
      <div role={urgent ? "alert" : undefined} className="grid justify-items-start">
        <h1 className="text-title-lg">{title}</h1>
        <p className="mt-3 max-w-lg text-pretty text-subtle wrap-anywhere">{text}</p>
        <div className="mt-6 flex flex-wrap gap-3">{children}</div>
      </div>
    </Page>
  );
}
