import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Mail } from "lucide-react";
import { Button, Alert, HomeLogoLink } from "../components";
import { useAuth } from "../hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { LoginSchema } from "../validators/auth";
import helpaBlueLogo from "../assets/helpa-logo-blue.svg";
import { AuthField } from "../features/auth/components/AuthField";
import { AuthFooterLink } from "../features/auth/components/AuthFooterLink";
import { AuthShell } from "../features/auth/components/AuthShell";
import { PasswordField } from "../features/auth/components/PasswordField";
import type { ReturnToState } from "../routes/GuestRoute";
import { PageTitle } from "../components/PageTitle";
import type { VerifyEmailRouteState } from "./VerifyEmail";

type LoginFields = {
  email: string;
  password: string;
};

type LoginRouteState = ReturnToState & {
  successMessage?: string;
  /** Prefills the field, as after confirming the e-mail. */
  email?: string;
};

export function Login() {
  const { login, isLoading, error: authError, clearError } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  // A failed login's message lives in the global store, so leaving the screen
  // must drop it; otherwise it greets the visitor on the next visit and hides
  // the notice a sign-up hands over.
  useEffect(() => clearError, [clearError]);

  const routeState = state as LoginRouteState | null;
  const successMessage = routeState?.successMessage ?? null;
  // Carried to the sign-up so a new account still returns to the origin.
  const returnTo: ReturnToState = { from: routeState?.from };

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<LoginFields>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: routeState?.email ?? "", password: "" },
    mode: "onSubmit",
  });

  const email = useWatch({ control, name: "email", defaultValue: "" });

  const onSubmit = async (data: LoginFields) => {
    const outcome = await login(data);
    if (outcome !== "emailNotVerified") return;

    const verifyState: VerifyEmailRouteState = {
      ...returnTo,
      email: data.email,
      reason: "login",
    };
    navigate("/verify-email", { state: verifyState });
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
          <h1 className="text-2xl font-semibold text-gray-900">Bem vindo</h1>
        </div>
      }
      footer={
        <AuthFooterLink
          prefix="Não tem uma conta?"
          linkText="Criar conta"
          to="/register"
          state={returnTo}
        />
      }
    >
      <PageTitle title="Entrar" />
      {successMessage && !authError && (
        <div className="mb-6">
          <Alert type="success" message={successMessage} />
        </div>
      )}

      {authError && (
        <div className="mb-6">
          <Alert type="error" message={authError} />
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <AuthField
          label="Usuário"
          type="email"
          placeholder="seu.email@exemplo.com"
          icon={<Mail className="size-5" />}
          error={errors.email?.message}
          registration={register("email")}
        />

        <div className="space-y-2">
          <PasswordField
            label="Senha"
            error={errors.password?.message}
            registration={register("password")}
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword((current) => !current)}
          />

          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              state={{ ...returnTo, email }}
              className="text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              Esqueci minha senha
            </Link>
          </div>
        </div>

        <Button type="submit" size="lg" isLoading={isLoading} variant="primary">
          Entrar
        </Button>
      </form>
    </AuthShell>
  );
}
