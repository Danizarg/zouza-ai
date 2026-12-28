"use client";

import { useLocale, useT } from "@/lib/i18n/client";
import type { Params } from "@/lib/i18n/core";
import { Fragment, type ReactNode } from "react";
import { formatDate, formatPrice } from "@/lib/utils";

/** Puts elements (a link, an emphasised value) where a text has {name} placeholders. */
export function rich(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/\{(\w+)\}/).map((piece, i) => (
    <Fragment key={i}>{i % 2 ? (piece in parts ? parts[piece] : `{${piece}}`) : piece}</Fragment>
  ));
}

/** A translated text inside a server component: <T k="verify.title" />. */
export function T({ k, params, parts }: { k: string; params?: Params; parts?: Record<string, ReactNode> }) {
  const text = useT()(k, params);
  return <>{parts ? rich(text, parts) : text}</>;
}

/** A date inside a server component, in the reader's language. */
export function LocalDate({ iso }: { iso: string }) {
  return <>{formatDate(iso, useLocale())}</>;
}

/** A euro amount inside a server component, in the reader's language. */
export function Price({ amount, digits }: { amount: number; digits?: number }) {
  return <>{formatPrice(amount, useLocale(), digits)}</>;
}
