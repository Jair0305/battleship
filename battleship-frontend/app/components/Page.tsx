import type { ReactNode } from "react";
import { SiteFooter, cx } from "./ui";

/** The column every screen lives in. A match has no footer and keeps the air for its boards. */
export function Page({ match = false, className, children }: { match?: boolean; className?: string; children: ReactNode }) {
  return (
    <>
      <main className={cx("mx-auto w-page flex-1", match ? "match wide:pb-4 wide:pt-4" : "pb-12 pt-4 lg:pt-8", className)}>{children}</main>
      {!match && <SiteFooter />}
    </>
  );
}
