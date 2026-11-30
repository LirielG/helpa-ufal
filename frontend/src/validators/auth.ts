import { z } from "zod";
import { PASSWORD_REQUIREMENTS } from "../features/auth/constants/passwordRequirements";
import { FULL_NAME_MAX_LENGTH, FULL_NAME_TOO_LONG_MESSAGE } from "./limits";

export interface ValidationError {
  field: string;
  message: string;
}

// ---- ZOD SCHEMAS ----

// Login only requires the fields to be filled in: the password policy belongs
// to sign-up (RegisterSchema). Enforcing it here would block older passwords.
export const LoginSchema = z.object({
  email: z.string().min(1, "E-mail é obrigatório").email("E-mail inválido"),
  password: z.string().min(1, "Senha é obrigatória"),
});

export const RegisterSchema = z
  .discriminatedUnion("userType", [
    z.object({
      userType: z.literal("student"),
      fullName: z
        .string()
        .min(1, "Nome é obrigatório")
        .max(FULL_NAME_MAX_LENGTH, FULL_NAME_TOO_LONG_MESSAGE),
      email: z.string().min(1, "E-mail é obrigatório").email("E-mail inválido"),
      password: z
        .string()
        .min(8, "Senha deve ter no mínimo 8 caracteres")
        .max(128, "Senha deve ter no máximo 128 caracteres")
        .regex(/[A-Z]/, "A senha deve ter pelo menos 1 letra maiúscula")
        .regex(/[a-z]/, "A senha deve ter pelo menos 1 letra minúscula")
        .regex(
          /[^A-Za-z0-9]/,
          "A senha deve ter pelo menos 1 caractere especial",
        ),
      confirmPassword: z.string().min(1, "Confirmação de senha é obrigatória"),
      course: z.string().min(1, "Curso é obrigatório"),
      registrationCode: z.string().min(1, "Código de matrícula é obrigatório"),
    }),

    z.object({
      userType: z.literal("teacher"),
      fullName: z
        .string()
        .min(1, "Nome é obrigatório")
        .max(FULL_NAME_MAX_LENGTH, FULL_NAME_TOO_LONG_MESSAGE),
      email: z.string().min(1, "E-mail é obrigatório").email("E-mail inválido"),
      password: z
        .string()
        .min(8, "Senha deve ter no mínimo 8 caracteres")
        .max(128, "Senha deve ter no máximo 128 caracteres")
        .regex(/[A-Z]/, "A senha deve ter pelo menos 1 letra maiúscula")
        .regex(/[a-z]/, "A senha deve ter pelo menos 1 letra minúscula")
        .regex(
          /[^A-Za-z0-9]/,
          "A senha deve ter pelo menos 1 caractere especial",
        ),
      confirmPassword: z.string().min(1, "Confirmação de senha é obrigatória"),
      course: z.string().optional(),
      registrationCode: z.string().min(1, "Número de matrícula é obrigatório"),
      cndb: z.string().min(1, "CNDB é obrigatório"),
    }),
  ])
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não correspondem",
    path: ["confirmPassword"],
  });

export type RegisterFields = z.infer<typeof RegisterSchema>;

const resetEmailField = z
  .string()
  .trim()
  .min(1, "E-mail é obrigatório")
  .email("E-mail inválido");

export const ForgotPasswordSchema = z.object({
  email: resetEmailField,
});

export type ForgotPasswordFields = z.infer<typeof ForgotPasswordSchema>;

// Normalization (case, hyphens, O/0, I/L/1) is performed by the backend.
const codeField = z.string().trim().min(1, "Código é obrigatório");

export const VerifyResetCodeSchema = z.object({
  email: resetEmailField,
  code: codeField,
});

export type VerifyResetCodeFields = z.infer<typeof VerifyResetCodeSchema>;

export const VerifyEmailSchema = z.object({
  email: resetEmailField,
  code: codeField,
});

export type VerifyEmailFields = z.infer<typeof VerifyEmailSchema>;

export const ResetPasswordSchema = z
  .object({
    newPassword: z.string(),
    confirmNewPassword: z.string(),
  })
  .superRefine(({ newPassword, confirmNewPassword }, ctx) => {
    if (!newPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "Informe a nova senha",
      });
    } else if (!PASSWORD_REQUIREMENTS.every((req) => req.test(newPassword))) {
      // Which rule failed is already shown by the checklist under the field.
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "A nova senha não atende aos requisitos.",
      });
    }

    if (confirmNewPassword !== newPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmNewPassword"],
        message: "As senhas não coincidem.",
      });
    }
  });

export type ResetPasswordFields = z.infer<typeof ResetPasswordSchema>;

// ---- UTILS PARA TRANSFORMAR ERROS ZOD PARA ValidationError ----

export function zodToValidationErrors(zodErr: z.ZodError): ValidationError[] {
  return zodErr.issues.map((err) => ({
    field: err.path[0]?.toString() || "form",
    message: err.message,
  }));
}

// ---- VALIDATORS NOVOS (wrapper para retrocompatibilidade) ----

export function validateLoginForm(
  email: string,
  password: string,
): ValidationError[] {
  const result = LoginSchema.safeParse({ email, password });
  if (result.success) return [];
  return zodToValidationErrors(result.error);
}

export function validateRegisterForm(formData: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  course?: string;
  registrationCode?: string;
  cndb?: string;
  userType: string;
}): ValidationError[] {
  const result = RegisterSchema.safeParse(formData);
  if (result.success) return [];
  return zodToValidationErrors(result.error);
}
