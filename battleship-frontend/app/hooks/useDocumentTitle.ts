"use client";

import { useEffect } from "react";

/** Shows the state of the match on the browser tab and gives the title back on the way out. */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    if (!title) return;
    const before = document.title;
    document.title = title;
    return () => {
      // Another page may have put its own title already.
      if (document.title === title) document.title = before;
    };
  }, [title]);
}
