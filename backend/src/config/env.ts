import { z } from "zod";
import dotenv from "dotenv";
import { FULL_NAME_MAX_LENGTH } from "@/schemas/common/FieldLimits.js";

if (process.env["NODE_ENV"]) {
  dotenv.config({ path: `.env.${process.env["NODE_ENV"]}`, quiet: true });
}

dotenv.config({ path: ".env", quiet: true });

const BaseEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default("1d"),
  TRUST_PROXY: z.coerce.number().int().nonnegative().default(0),
  RATE_LIMIT_ENABLED: z.stringbool().default(true),
  RATE_LIMIT_ANONYMOUS_PER_MINUTE: z.coerce
    .number()
    .int()
    .positive()
    .default(120),
  RATE_LIMIT_AUTHENTICATED_PER_MINUTE: z.coerce
    .number()
    .int()
    .positive()
    .default(300),
  RATE_LIMIT_GLOBAL_PER_MINUTE: z.coerce
    .number()
    .int()
    .positive()
    .default(3000),
  // Origin allowed by CORS (with credentials). Validated as an http(s) URL
  // and normalized to scheme://host[:port] — path and trailing slash are
  // dropped, since the Origin header never carries them.
  CORS_ORIGIN: z
    .string()
    .transform((value, ctx) => {
      try {
        const url = new URL(value);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          ctx.addIssue({
            code: "custom",
            message: "CORS_ORIGIN must use http or https.",
          });
          return z.NEVER;
        }
        return url.origin;
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "CORS_ORIGIN must be a valid URL.",
        });
        return z.NEVER;
      }
    })
    .default("http://localhost:5173"),
  // Public address of the frontend, printed in the certificate's QR code.
  // Kept apart from CORS_ORIGIN on purpose: if CORS ever accepts a second
  // origin, the printed link must not change with it. The frontend only works
  // at the domain root, so a path is refused instead of producing printed
  // links that open a 404; a trailing slash is still accepted and dropped so
  // `${APP_PUBLIC_URL}/validate` never doubles it. Query and fragment are
  // refused, since the appended path would land inside them.
  APP_PUBLIC_URL: z
    .url({ protocol: /^https?$/ })
    .transform((value, ctx) => {
      const url = new URL(value);
      if (url.search || url.hash) {
        ctx.addIssue({
          code: "custom",
          message: "APP_PUBLIC_URL must not have a query string or fragment.",
        });
        return z.NEVER;
      }
      // url.origin would drop it silently, printing an address other than
      // the one configured.
      if (url.username || url.password) {
        ctx.addIssue({
          code: "custom",
          message: "APP_PUBLIC_URL must not have a username or password.",
        });
        return z.NEVER;
      }
      if (url.pathname.replace(/\/+$/, "")) {
        ctx.addIssue({
          code: "custom",
          message: "APP_PUBLIC_URL must not have a path.",
        });
        return z.NEVER;
      }
      // URL.origin lowercases scheme and host.
      return url.origin;
    })
    .default("http://localhost:5173"),
  // SameSite policy for the session cookie. "none" only works with
  // secure=true (NODE_ENV=production) — see .env.example.
  COOKIE_SAME_SITE: z.enum(["strict", "lax", "none"]).default("strict"),
  SIGAA_SYNC_ENABLED: z.stringbool().default(true),
  SIGAA_BASE_URL: z
    .url()
    .default(
      "https://sigaa.sig.ufal.br/sigaa/public/extensao/consulta_extensao.jsf",
    ),
  SIGAA_CACHE_TTL_HOURS: z.coerce.number().int().positive().default(12),
  ADMIN_EMAIL: z.email().optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  ADMIN_FULL_NAME: z.string().min(1).max(FULL_NAME_MAX_LENGTH).optional(),
  ADMIN_REGISTRATION_CODE: z.string().min(1).optional(),
  ADMIN_CNDB: z.string().min(1).optional(),
  ADMIN_COURSE: z.string().min(1).optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  // true for implicit TLS (port 465); false upgrades with STARTTLS. When
  // omitted, the transport derives it from the port.
  SMTP_SECURE: z.stringbool().optional(),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASS: z.string().min(1).optional(),
  // Kept apart from SMTP_USER: providers such as Brevo log in with an
  // internal address, while the sender must be a verified one.
  MAIL_FROM: z.string().min(1).optional(),
  // OAuth2 credentials for the Gmail API, which sends over HTTPS for hosts
  // that block outbound SMTP ports. All three or none; when set, they replace
  // SMTP. The refresh token needs the gmail.send scope.
  GMAIL_CLIENT_ID: z.string().min(1).optional(),
  GMAIL_CLIENT_SECRET: z.string().min(1).optional(),
  GMAIL_REFRESH_TOKEN: z.string().min(1).optional(),
});

const GMAIL_VARIABLES = [
  "GMAIL_CLIENT_ID",
  "GMAIL_CLIENT_SECRET",
  "GMAIL_REFRESH_TOKEN",
] as const;

const PRODUCTION_SMTP_VARIABLES = [
  "SMTP_HOST",
  "SMTP_USER",
  "SMTP_PASS",
] as const;

export const EnvSchema = BaseEnvSchema.superRefine((value, ctx) => {
  // A partial set would silently fall back to SMTP, so it is refused instead.
  const missingGmail = GMAIL_VARIABLES.filter((v) => value[v] === undefined);
  const usesGmail = missingGmail.length === 0;
  if (!usesGmail && missingGmail.length < GMAIL_VARIABLES.length) {
    for (const variable of missingGmail) {
      ctx.addIssue({
        code: "custom",
        path: [variable],
        message: `${variable} is required when any GMAIL_* variable is set.`,
      });
    }
  }

  if (value.NODE_ENV !== "production") return;

  if (value.MAIL_FROM === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["MAIL_FROM"],
      message: "MAIL_FROM is required when NODE_ENV=production.",
    });
  }

  const requiredSmtpVariables = usesGmail ? [] : PRODUCTION_SMTP_VARIABLES;
  for (const variable of requiredSmtpVariables) {
    if (value[variable] === undefined) {
      ctx.addIssue({
        code: "custom",
        path: [variable],
        message: `${variable} is required when NODE_ENV=production without the GMAIL_* variables.`,
      });
    }
  }

  // Ethereal accepts every message and delivers none, so production would
  // "send" e-mails that nobody ever receives.
  if (value.SMTP_HOST?.toLowerCase().includes("ethereal.email")) {
    ctx.addIssue({
      code: "custom",
      path: ["SMTP_HOST"],
      message: "SMTP_HOST must not point to ethereal.email in production.",
    });
  }
});

export const env = EnvSchema.parse(process.env);
