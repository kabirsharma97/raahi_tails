"use client";

import { cloneElement, useId, type ReactElement } from "react";

export const selectCls = "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm";

/** Label linked by id (not by wrapping), so a dropdown's option text never leaks into its accessible name. */
export function F({ label, children, hint, className }: { label: string; children: ReactElement<{ id?: string }>; hint?: string; className?: string }) {
  const id = useId();
  return <div className={`text-sm ${className ?? ""}`}><label htmlFor={id} className="mb-1 block font-medium">{label}</label>{cloneElement(children, { id })}{hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}</div>;
}
