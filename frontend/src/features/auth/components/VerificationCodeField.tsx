import type { UseFormRegisterReturn } from "react-hook-form";
import { KeyRound } from "lucide-react";
import { AuthField } from "./AuthField";

type VerificationCodeFieldProps = {
  error?: string;
  registration: UseFormRegisterReturn;
};

/**
 * The field for a code the API e-mails as XXXX-XXXX. The length leaves room
 * for the hyphen and stray spaces, which the API strips along with the case.
 */
export function VerificationCodeField({
  error,
  registration,
}: VerificationCodeFieldProps) {
  return (
    <AuthField
      label="Código"
      type="text"
      placeholder="Ex.: 7KQ4-MX9T"
      icon={<KeyRound className="size-5" />}
      autoComplete="one-time-code"
      autoCapitalize="characters"
      spellCheck={false}
      maxLength={12}
      className="uppercase placeholder:normal-case"
      error={error}
      registration={registration}
    />
  );
}
