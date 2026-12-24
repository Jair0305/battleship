import type { ReactNode } from "react";
import { SiteFooter, cx } from "./ui";

/** The column every screen lives in. The footer stays out of a match: the boards need the height. */
export function Page({ footer = true, className, children }: { footer?: boolean; className?: string; children: ReactNode }) {
  return (
    <>
      <main className={cx("mx-auto w-page flex-1 pb-12 pt-4 lg:pt-8", className)}>{children}</main>
      {footer && <SiteFooter />}
    </>
  );
}
