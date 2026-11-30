import { z } from "zod";

export type Mailbox = {
  name?: string;
  email: string;
};

const NAMED_MAILBOX = /^(.*?)\s*<([^<>]*)>$/;

// Accepts `Name <email>`, `"Name" <email>` or a bare address. Returns null for
// anything else, so callers decide how to report it.
export function parseMailbox(value: string): Mailbox | null {
  const trimmed = value.trim();
  const named = NAMED_MAILBOX.exec(trimmed);
  const email = (named?.[2] ?? trimmed).trim();

  if (!z.email().safeParse(email).success) return null;

  const name = named?.[1]
    ?.trim()
    .replace(/^"(.*)"$/, "$1")
    .trim();
  return name ? { name, email } : { email };
}
