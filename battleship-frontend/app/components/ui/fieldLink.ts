import { createContext } from "react";

/** Lo que un `Field` le pasa al control que lleva dentro. */
export interface FieldLink {
  id: string;
  labelId: string;
  describedBy?: string;
  invalid: boolean;
}

export const FieldContext = createContext<FieldLink | null>(null);
