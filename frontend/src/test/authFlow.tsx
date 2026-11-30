import type { ReactElement } from "react";
import { Route, Routes, useLocation } from "react-router";
import { screen } from "@testing-library/react";
import { GuestRoute } from "@/routes/GuestRoute";
import { DashboardShell } from "@/features/dashboard/components/DashboardShell";
import { Login } from "@/pages/Login";
import { Register } from "@/pages/Register";
import { VerifyEmail } from "@/pages/VerifyEmail";
import type { LoginRequest } from "@/types";
import { makeLoginRequest } from "./factories";
import { renderWithProviders, type RenderWithProvidersResult } from "./render";

type TestUser = RenderWithProvidersResult["user"];

/** Prints the full URL, so a test can tell a query string survived a redirect. */
export function CurrentUrl() {
  const { pathname, search } = useLocation();
  return <output aria-label="URL atual">{pathname + search}</output>;
}

/**
 * Mounts a page next to the real login and sign-up screens, both behind
 * GuestRoute as in AppRoutes, so a visitor's round trip through them ends
 * wherever GuestRoute decides. With `shell`, the page sits under the
 * DashboardShell layout route, as in AppRoutes.
 */
export function renderWithAuthPages(
  path: string,
  page: ReactElement,
  route: string,
  { shell = false }: { shell?: boolean } = {},
): RenderWithProvidersResult {
  const pageRoute = <Route path={path} element={page} />;

  return renderWithProviders(
    <Routes>
      {shell ? (
        <Route element={<DashboardShell />}>{pageRoute}</Route>
      ) : (
        pageRoute
      )}
      <Route
        path="/login"
        element={
          <GuestRoute>
            <Login />
          </GuestRoute>
        }
      />
      <Route
        path="/register"
        element={
          <GuestRoute>
            <Register />
          </GuestRoute>
        }
      />
      <Route
        path="/verify-email"
        element={
          <GuestRoute>
            <VerifyEmail />
          </GuestRoute>
        }
      />
      <Route path="/dashboard" element={<h1>Painel</h1>} />
    </Routes>,
    { route },
  );
}

export async function submitLoginForm(
  user: TestUser,
  credentials: LoginRequest = makeLoginRequest(),
) {
  // Awaited because a sign-up only lands here once its request resolves.
  const email = await screen.findByLabelText("Usuário");
  // Cleared because confirming the e-mail lands here with it prefilled.
  await user.clear(email);
  await user.type(email, credentials.email);
  await user.type(screen.getByLabelText("Senha"), credentials.password);
  await user.click(screen.getByRole("button", { name: "Entrar" }));
}

/**
 * Types a code on the e-mail confirmation screen a sign-up or login lands on;
 * the default handler accepts any code and sends the visitor to the login.
 */
export async function submitVerifyEmailForm(user: TestUser, code = "7KQ4MX9T") {
  await user.type(await screen.findByLabelText("Código"), code);
  await user.click(screen.getByRole("button", { name: "Confirmar" }));
}

/**
 * Fills and submits the student sign-up, which lands on the e-mail
 * confirmation screen.
 */
export async function submitStudentSignUpForm(user: TestUser) {
  await user.click(screen.getByRole("button", { name: /estudante/i }));
  await user.type(
    screen.getByPlaceholderText("Digite seu nome completo"),
    "Jéssica Pereira da Silva",
  );
  await user.type(
    screen.getByPlaceholderText("seu.email@exemplo.com"),
    "jessica@ufal.br",
  );
  await user.type(
    screen.getByPlaceholderText("Ex.: Ciência da Computação"),
    "Ciência da Computação",
  );
  await user.type(
    screen.getByPlaceholderText("Número de matrícula"),
    "2023001122",
  );
  await user.type(screen.getByPlaceholderText("Digite sua senha"), "Senha@123");
  await user.type(
    screen.getByPlaceholderText("Digite a senha novamente"),
    "Senha@123",
  );
  await user.click(screen.getByRole("button", { name: "Criar conta" }));
}
