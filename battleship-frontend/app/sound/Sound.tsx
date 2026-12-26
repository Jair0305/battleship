"use client";

import { useEffect } from "react";
import { sound } from ".";

/** Lets every page sound. It lives in the layout, so the music does not start again from one screen to the next. */
export function Sound() {
  useEffect(() => sound.listen(), []);
  return null;
}
