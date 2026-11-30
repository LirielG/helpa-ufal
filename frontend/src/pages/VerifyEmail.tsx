import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Mail } from "lucide-react";
import { toast } from "react-toastify";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Alert, Button, HomeLogoLink } from "../components";
import { PageTitle } from "../components/PageTitle";
import helpaBlueLogo from "../assets/helpa-logo-blue.svg";
import { AuthField } from "../features/auth/components/AuthField";
import { AuthFooterLink } from "../features/auth/components/AuthFooterLink";
import { AuthShell } from "../features/auth/components/AuthShell";
import { VerificationCodeField } from "../features/auth/components/VerificationCodeField";
import {
  EMAIL_VERIFIED_MESSAGE,
  VERIFICATION_CODE_RESENT_MESSAGE,
  VERIFY_EMAIL_LOGIN_NOTICE,
} from "../features/auth/constants/messages";
import {
  getVerifyEmailError,
  getVerifyEmailErrorMessage,
} from "../features/auth/errors";
import { useCountdown } from "../hooks/useCountdown";
import type { ReturnToState } from "../routes/GuestRoute";
import { ApiError } from "../services/apiError";
import { authService } from "../services/auth";
import { VerifyEmailSchema, type VerifyEmailFields } from "../validators/auth";

/** What the sign-up and the login hand over; both have just sent a code. */
export type VerifyEmailRouteState = ReturnToState & {
  email?: string;
  reason?: "signUp" | "login";
};

const RESEND_COOLDOWN_SECONDS = 60;

// A 429 on the per-e-mail quota can mean most of an hour, which reads
// better in minutes than in thousands of seconds.
function formatWait(seconds: number): string {
  return seconds < 60 ? `${seconds}s` : `${Math.ceil(seconds / 60)}min`;
}

export function VerifyEmail() {
  const location = useLocation();
  const navigate = useNavigate();
  const routeState = location.state as VerifyEmailRouteState | null;
  const returnTo: ReturnToState = { from: routeState?.from };

  // Read once: the state survives a reload, but a direct link has none, and
  // then the visitor types the e-mail.
  const [handedEmail] = useState(() => routeState?.email?.trim() || null);
  const fromLogin = routeState?.reason === "login";

  const [formError, setFormError] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const isVerifyingRef = useRef(false);

  // The sign-up has just sent a code, so asking for another one at once would
  // only spend the quota. The login sends one only when none is valid, so the
  // code the visitor is waiting for may never have arrived: no wait there.
  const { secondsLeft, start: startCooldown } = useCountdown(
    routeState?.reason === "signUp" ? RESEND_COOLDOWN_SECONDS : 0,
  );

  const {
    register,
    handleSubmit,
    getValues,
    setError,
    trigger,
    formState: { errors },
  } = useForm<VerifyEmailFields>({
    resolver: zodResolver(VerifyEmailSchema),
    defaultValues: { email: handedEmail ?? "", code: "" },
    mode: "onSubmit",
  });

  const onSubmit = async ({ email, code }: VerifyEmailFields) => {
    if (isVerifyingRef.current) return;

    setFormError(null);
    setResendNotice(null);
    isVerifyingRef.current = true;
    setIsVerifying(true);

    try {
      await authService.verifyEmail({ email, code });
    } catch (error) {
      const resolved = getVerifyEmailError(error);
      if (resolved.kind === "invalidCode") {
        setError("code", { type: "server", message: resolved.message });
      } else {
        setFormError(resolved.message);
      }
      return;
    } finally {
      isVerifyingRef.current = false;
      setIsVerifying(false);
    }

    toast.success(EMAIL_VERIFIED_MESSAGE);
    navigate("/login", { replace: true, state: { ...returnTo, email } });
  };

  const handleResend = async () => {
    if (isResending || secondsLeft > 0) return;
    if (!handedEmail && !(await trigger("email"))) return;

    const email = handedEmail ?? getValues("email").trim();
    setFormError(null);
    setResendNotice(null);
    setIsResending(true);

    try {
      await authService.resendVerificationEmail({ email });
      setResendNotice(VERIFICATION_CODE_RESENT_MESSAGE);
      startCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setFormError(getVerifyEmailErrorMessage(error));
      if (error instanceof ApiError && error.status === 429) {
        startCooldown(error.retryAfterSeconds ?? RESEND_COOLDOWN_SECONDS);
      }
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AuthShell
      header={
        <div className="flex items-center gap-2">
          <div className="shrink-0">
            <HomeLogoLink
              src={helpaBlueLogo}
              imageClassName="h-8 md:h-10 w-auto"
            />
          </div>
          <h1 className="text-2xl font-semibold text-gray-900">
            Confirme seu e-mail
          </h1>
        </div>
      }
      footer={
        <AuthFooterLink
          prefix="Já confirmou?"
          linkText="Entrar"
          to="/login"
          state={returnTo}
        />
      }
    >
      <PageTitle title="Confirme seu e-mail" />

      {fromLogin && !formError && (
        <div className="mb-6">
          <Alert type="info" message={VERIFY_EMAIL_LOGIN_NOTICE} />
        </div>
      )}

      {formError && (
        <div className="mb-6">
          <Alert type="error" message={formError} />
        </div>
      )}

      {resendNotice && !formError && (
        <div className="mb-6">
          <Alert type="success" message={resendNotice} />
        </div>
      )}

      <form
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="space-y-5"
        noValidate
      >
        <p className="text-sm text-gray-600">
          {handedEmail
            ? `Enviamos um código para ${handedEmail}. Ele vale por 24 horas.`
            : "Informe o e-mail da sua conta e o código que enviamos para ele. O código vale por 24 horas."}
        </p>

        {!handedEmail && (
          <AuthField
            label="E-mail"
            type="email"
            placeholder="seu.email@exemplo.com"
            icon={<Mail className="size-5" />}
            error={errors.email?.message}
            registration={register("email")}
          />
        )}

        <div className="space-y-2">
          <VerificationCodeField
            error={errors.code?.message}
            registration={register("code")}
          />

          <p className="text-sm">
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={isResending || secondsLeft > 0}
              className="text-blue-600 hover:text-blue-700 font-medium cursor-pointer disabled:cursor-not-allowed disabled:text-gray-400"
            >
              {secondsLeft > 0
                ? `Reenviar código em ${formatWait(secondsLeft)}`
                : "Reenviar código"}
            </button>
          </p>
        </div>

        <Button
          type="submit"
          size="lg"
          isLoading={isVerifying}
          variant="primary"
        >
          Confirmar
        </Button>
      </form>
    </AuthShell>
  );
}
