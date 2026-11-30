import { afterEach, describe, expect, it, vi } from "vitest";
import {
  API,
  HttpResponse,
  act,
  http,
  makeLoginRequest,
  renderWithAuthPages,
  screen,
  server,
  submitLoginForm,
  submitStudentSignUpForm,
  submitVerifyEmailForm,
} from "@/test";
import {
  EMAIL_VERIFIED_MESSAGE,
  INVALID_VERIFICATION_CODE_MESSAGE,
  TOO_MANY_REQUESTS_MESSAGE,
  VERIFICATION_CODE_RESENT_MESSAGE,
  VERIFY_EMAIL_GENERIC_ERROR_MESSAGE,
  VERIFY_EMAIL_LOGIN_NOTICE,
} from "@/features/auth/constants/messages";
import { useAuthStore } from "@/stores/authStore";

const EMAIL = "maria@ufal.br";
const CODE_SENT_TEXT = `Enviamos um código para ${EMAIL}. Ele vale por 24 horas.`;

const EMAIL_NOT_VERIFIED_RESPONSE = HttpResponse.json(
  {
    status: 403,
    code: "EMAIL_NOT_VERIFIED",
    message: "Email address not verified.",
  },
  { status: 403 },
);

const INVALID_CODE_RESPONSE = {
  status: 422,
  code: "INVALID_VERIFICATION_CODE",
  message: "The verification code is invalid, expired or already used.",
  errors: [
    {
      field: "code",
      code: "INVALID_VERIFICATION_CODE",
      message: "The verification code is invalid, expired or already used.",
    },
  ],
};

function renderAt(route: string) {
  return renderWithAuthPages("/origin", <p>Origem</p>, route);
}

/** Lands on the code screen the way an unconfirmed account does. */
async function arriveFromLogin() {
  server.use(
    http.post(`${API}/auth/login`, () => EMAIL_NOT_VERIFIED_RESPONSE.clone()),
  );
  const view = renderAt("/login");
  await submitLoginForm(
    view.user,
    makeLoginRequest({ email: EMAIL, password: "Senha@123" }),
  );
  await screen.findByText(CODE_SENT_TEXT);
  return view;
}

function resendButton() {
  return screen.getByRole("button", { name: /^Reenviar código/ });
}

function spyOnResend(response: () => Response) {
  const onRequest = vi.fn();
  server.use(
    http.post(`${API}/auth/verify-email/resend`, async ({ request }) => {
      onRequest(await request.json());
      return response();
    }),
  );
  return onRequest;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("VerifyEmail", () => {
  describe("arriving from the login", () => {
    it("shows the notice and the e-mail typed on the login", async () => {
      await arriveFromLogin();

      expect(screen.getByText(VERIFY_EMAIL_LOGIN_NOTICE)).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Confirme seu e-mail" }),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText("E-mail")).toBeNull();
      expect(useAuthStore.getState().user).toBeNull();
      // The login's generic failure message must not show up anywhere.
      expect(
        screen.queryByText("Não foi possível entrar. Tente novamente."),
      ).toBeNull();
    });
  });

  describe("confirming", () => {
    it("sends the e-mail and the code, then lands on the login with the toast and the e-mail filled in", async () => {
      let body: unknown;
      server.use(
        http.post(`${API}/auth/verify-email`, async ({ request }) => {
          body = await request.json();
          return new HttpResponse(null, { status: 204 });
        }),
      );
      const { user } = await arriveFromLogin();

      await submitVerifyEmailForm(user, "7kq4-mx9t");

      expect(await screen.findByText(EMAIL_VERIFIED_MESSAGE)).toBeVisible();
      expect(screen.getByLabelText("Usuário")).toHaveValue(EMAIL);
      expect(screen.getByLabelText("Senha")).toHaveValue("");
      expect(body).toEqual({ email: EMAIL, code: "7kq4-mx9t" });
    });

    it("shows the error on the code field when the code is wrong or expired", async () => {
      server.use(
        http.post(`${API}/auth/verify-email`, () =>
          HttpResponse.json(INVALID_CODE_RESPONSE, { status: 422 }),
        ),
      );
      const { user } = await arriveFromLogin();

      await submitVerifyEmailForm(user, "ZZZZ-ZZZZ");

      expect(
        await screen.findByText(INVALID_VERIFICATION_CODE_MESSAGE),
      ).toBeInTheDocument();
      expect(screen.queryByText(VERIFY_EMAIL_GENERIC_ERROR_MESSAGE)).toBeNull();
      expect(screen.getByText(CODE_SENT_TEXT)).toBeInTheDocument();
    });

    it("requires the code before calling the API", async () => {
      const onVerify = vi.fn();
      server.use(
        http.post(`${API}/auth/verify-email`, () => {
          onVerify();
          return new HttpResponse(null, { status: 204 });
        }),
      );
      const { user } = await arriveFromLogin();

      await user.click(screen.getByRole("button", { name: "Confirmar" }));

      expect(
        await screen.findByText("Código é obrigatório"),
      ).toBeInTheDocument();
      expect(onVerify).not.toHaveBeenCalled();
    });
  });

  describe("resending the code", () => {
    it("waits 60 seconds after a sign-up, since a code was just sent", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { user } = renderAt("/register");
      await submitStudentSignUpForm(user);
      await screen.findByText(
        "Enviamos um código para jessica@ufal.br. Ele vale por 24 horas.",
      );

      expect(resendButton()).toBeDisabled();
      expect(resendButton()).toHaveTextContent("Reenviar código em 1min");

      act(() => vi.advanceTimersByTime(30_000));
      expect(resendButton()).toHaveTextContent(/em (29|30)s/);

      act(() => vi.advanceTimersByTime(30_000));
      expect(resendButton()).toBeEnabled();
      expect(resendButton()).toHaveTextContent(/^Reenviar código$/);
    });

    // The login sends a code only when none is valid, so the one the visitor
    // is waiting for may never have arrived.
    it("lets the visitor resend at once after the login", async () => {
      await arriveFromLogin();

      expect(resendButton()).toBeEnabled();
    });

    it("sends a new code to the same e-mail and waits 60 seconds again", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const onResend = spyOnResend(
        () => new HttpResponse(null, { status: 204 }),
      );
      const { user } = await arriveFromLogin();

      await user.click(resendButton());

      expect(
        await screen.findByText(VERIFICATION_CODE_RESENT_MESSAGE),
      ).toBeInTheDocument();
      expect(onResend).toHaveBeenCalledWith({ email: EMAIL });
      expect(resendButton()).toBeDisabled();

      act(() => vi.advanceTimersByTime(59_000));
      expect(resendButton()).toBeDisabled();

      act(() => vi.advanceTimersByTime(2_000));
      expect(resendButton()).toBeEnabled();
    });

    it("waits as long as Retry-After says on a 429", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      spyOnResend(() =>
        HttpResponse.json(
          {
            status: 429,
            code: "TOO_MANY_REQUESTS",
            message: "Too many requests. Please try again later.",
          },
          { status: 429, headers: { "Retry-After": "120" } },
        ),
      );
      const { user } = await arriveFromLogin();

      await user.click(resendButton());

      expect(
        await screen.findByText(TOO_MANY_REQUESTS_MESSAGE),
      ).toBeInTheDocument();
      expect(resendButton()).toHaveTextContent("Reenviar código em 2min");

      act(() => vi.advanceTimersByTime(60_000));
      expect(resendButton()).toBeDisabled();
      expect(resendButton()).toHaveTextContent(/em (1min|60s)/);

      act(() => vi.advanceTimersByTime(61_000));
      expect(resendButton()).toBeEnabled();
    });
  });

  it("shows a long wait in minutes", async () => {
    spyOnResend(() =>
      HttpResponse.json(
        {
          status: 429,
          code: "TOO_MANY_REQUESTS",
          message: "Too many requests. Please try again later.",
        },
        { status: 429, headers: { "Retry-After": "3541" } },
      ),
    );
    const { user } = await arriveFromLogin();

    await user.click(resendButton());

    expect(
      await screen.findByRole("button", { name: "Reenviar código em 60min" }),
    ).toBeDisabled();
  });

  describe("opened without an e-mail (direct link)", () => {
    it("asks for the e-mail and uses it to confirm", async () => {
      let body: unknown;
      server.use(
        http.post(`${API}/auth/verify-email`, async ({ request }) => {
          body = await request.json();
          return new HttpResponse(null, { status: 204 });
        }),
      );
      const { user } = renderAt("/verify-email");

      await user.type(screen.getByLabelText("E-mail"), EMAIL);
      await submitVerifyEmailForm(user, "7KQ4MX9T");

      expect(await screen.findByText(EMAIL_VERIFIED_MESSAGE)).toBeVisible();
      expect(body).toEqual({ email: EMAIL, code: "7KQ4MX9T" });
    });

    it("lets the visitor resend at once, to the e-mail typed", async () => {
      const onResend = spyOnResend(
        () => new HttpResponse(null, { status: 204 }),
      );
      const { user } = renderAt("/verify-email");

      expect(resendButton()).toBeEnabled();
      await user.type(screen.getByLabelText("E-mail"), EMAIL);
      await user.click(resendButton());

      expect(
        await screen.findByText(VERIFICATION_CODE_RESENT_MESSAGE),
      ).toBeInTheDocument();
      expect(onResend).toHaveBeenCalledWith({ email: EMAIL });
    });

    it("does not resend without a valid e-mail", async () => {
      const onResend = spyOnResend(
        () => new HttpResponse(null, { status: 204 }),
      );
      const { user } = renderAt("/verify-email");

      await user.click(resendButton());

      expect(
        await screen.findByText("E-mail é obrigatório"),
      ).toBeInTheDocument();
      expect(onResend).not.toHaveBeenCalled();
    });
  });
});
