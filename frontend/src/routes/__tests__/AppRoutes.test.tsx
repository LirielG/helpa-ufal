import { describe, expect, it } from "vitest";
import { Link, useLocation, useNavigate } from "react-router";
import {
  API,
  HttpResponse,
  http,
  makeLoginRequest,
  render,
  screen,
  server,
  restoreSession,
  signIn,
  userEvent,
  waitFor,
  within,
  queryLoadingStatus,
} from "@/test";
import { useAuthStore } from "@/stores/authStore";
import { AppRoutes } from "../AppRoutes";

type TestUser = ReturnType<typeof userEvent.setup>;

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="pathname">{location.pathname}</div>;
}

function BackButton() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Voltar
    </button>
  );
}

function findHowItWorks() {
  return screen.findByRole("heading", { name: /como o helpa funciona/i });
}

function findHome() {
  return screen.findByRole("heading", { name: /como nasceu o helpa/i });
}

function findDashboard() {
  return screen.findByRole("combobox", { name: "Situação" });
}

async function submitLogin(user: TestUser) {
  const credentials = makeLoginRequest();

  await user.type(screen.getByLabelText("Usuário"), credentials.email);
  await user.type(screen.getByLabelText("Senha"), credentials.password);
  await user.click(screen.getByRole("button", { name: "Entrar" }));
}

describe("AppRoutes", () => {
  describe("protected routes", () => {
    it("sends a guest from /profile to the login screen without rendering the profile", async () => {
      render(<AppRoutes />, { route: "/profile" });

      expect(await screen.findByLabelText("Usuário")).toBeInTheDocument();
      // Profile announces "Carregando..." on mount, so its absence proves the
      // screen never mounted, rather than merely not having finished loading.
      expect(queryLoadingStatus("Carregando...")).toBeNull();
    });

    it("sends a guest from /my-activities to the login screen", async () => {
      render(<AppRoutes />, { route: "/my-activities" });

      expect(await screen.findByLabelText("Usuário")).toBeInTheDocument();
    });

    it("sends a guest from the action edit screen to the login screen", async () => {
      render(<AppRoutes />, { route: "/activity/1/edit" });

      expect(await screen.findByLabelText("Usuário")).toBeInTheDocument();
      expect(queryLoadingStatus("Carregando...")).toBeNull();
    });

    it("sends a guest from /moderation to the login screen without rendering moderation", async () => {
      render(<AppRoutes />, { route: "/moderation" });

      expect(await screen.findByLabelText("Usuário")).toBeInTheDocument();
      expect(screen.queryByText("Moderação de denúncias")).toBeNull();
    });

    it("returns the user to the route they tried to reach after logging in", async () => {
      const { user } = render(<AppRoutes />, { route: "/profile" });

      await screen.findByLabelText("Usuário");
      await submitLogin(user);

      expect(
        await screen.findByRole("heading", { name: "Dados Pessoais" }),
      ).toBeInTheDocument();
    });

    it("returns a guest to /my-certificates after logging in", async () => {
      const { user } = render(<AppRoutes />, { route: "/my-certificates" });

      await screen.findByLabelText("Usuário");
      await submitLogin(user);

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Meus certificados",
        }),
      ).toBeInTheDocument();
    });

    it("opens /my-certificates directly, with only its sidebar item active", async () => {
      signIn();

      render(<AppRoutes />, { route: "/my-certificates" });

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Meus certificados",
        }),
      ).toBeInTheDocument();
      const aside = screen.getByRole("complementary", {
        name: "Menu lateral do usuário",
      });
      expect(
        within(aside).getByRole("button", { name: /Certificados/i }),
      ).toHaveAttribute("aria-current", "page");
    });

    it("lets a signed-in user reach /profile", async () => {
      signIn();

      render(<AppRoutes />, { route: "/profile" });

      expect(
        await screen.findByRole("heading", { name: "Dados Pessoais" }),
      ).toBeInTheDocument();
    });

    it("drops the user on the login screen when they log out of /profile", async () => {
      signIn();
      const { user } = render(<AppRoutes />, { route: "/profile" });

      await user.click(await screen.findByRole("button", { name: /sair/i }));

      expect(await screen.findByLabelText("Usuário")).toBeInTheDocument();
    });
  });

  describe("guest-only routes", () => {
    it("sends a signed-in user from /login to the dashboard", async () => {
      signIn();

      render(<AppRoutes />, { route: "/login" });

      expect(await findDashboard()).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
    });

    it("sends a signed-in user from /register to the dashboard", async () => {
      signIn();

      render(<AppRoutes />, { route: "/register" });

      expect(await findDashboard()).toBeInTheDocument();
    });

    it("sends a signed-in user from /forgot-password to the dashboard", async () => {
      signIn();

      render(<AppRoutes />, { route: "/forgot-password" });

      expect(await findDashboard()).toBeInTheDocument();
    });

    it("sends a signed-in user from /reset-password to the dashboard", async () => {
      signIn();

      render(<AppRoutes />, {
        route: "/reset-password#email=ana%40ufal.br&code=ABCD1234",
      });

      expect(await findDashboard()).toBeInTheDocument();
    });
  });

  describe("public routes", () => {
    it("shows the home page to a guest at / without changing the URL", async () => {
      render(
        <>
          <AppRoutes />
          <LocationProbe />
        </>,
        { route: "/" },
      );

      expect(await findHome()).toBeInTheDocument();
      expect(screen.getByTestId("pathname")).toHaveTextContent(/^\/$/);
    });

    it("gives each home page tab its own route, so Back returns to the previous tab", async () => {
      const { user } = render(
        <>
          <AppRoutes />
          <LocationProbe />
          <BackButton />
        </>,
        { route: "/" },
      );

      await user.click(
        await screen.findByRole("button", { name: "Como Funciona" }),
      );

      expect(await findHowItWorks()).toBeInTheDocument();
      expect(screen.getByTestId("pathname")).toHaveTextContent("/how-it-works");

      await user.click(screen.getByRole("button", { name: "Voltar" }));

      expect(await findHome()).toBeInTheDocument();
      expect(screen.getByTestId("pathname")).toHaveTextContent(/^\/$/);
    });

    it("opens Como Funciona at /how-it-works with its header tab active", async () => {
      render(<AppRoutes />, { route: "/how-it-works" });

      expect(await findHowItWorks()).toBeInTheDocument();
      const navigation = screen.getByRole("navigation", {
        name: /navegação da página inicial/i,
      });
      expect(
        within(navigation).getByRole("button", { name: "Como Funciona" }),
      ).toHaveAttribute("aria-current", "page");
      expect(
        within(navigation).getByRole("button", { name: "Sobre o Projeto" }),
      ).not.toHaveAttribute("aria-current");
    });

    it("sends a guest from the Ações tab of the home page to the feed", async () => {
      const { user } = render(
        <>
          <AppRoutes />
          <LocationProbe />
        </>,
        { route: "/" },
      );

      await user.click(await screen.findByRole("button", { name: "Ações" }));

      expect(await findDashboard()).toBeInTheDocument();
      expect(screen.getByTestId("pathname")).toHaveTextContent("/dashboard");
    });

    it("sends a guest from the feed header to Como Funciona", async () => {
      const { user } = render(<AppRoutes />, { route: "/dashboard" });

      await findDashboard();
      await user.click(screen.getByRole("button", { name: "Como Funciona" }));

      expect(await findHowItWorks()).toBeInTheDocument();
    });

    it("sends Ir para o Feed de Ações from Como Funciona to the feed", async () => {
      const { user } = render(<AppRoutes />, { route: "/how-it-works" });

      await user.click(
        await screen.findByRole("button", { name: "Ir para o Feed de Ações" }),
      );

      expect(await findDashboard()).toBeInTheDocument();
    });

    it("lets a signed-in user open /how-it-works without being sent to the feed", async () => {
      signIn();

      render(
        <>
          <AppRoutes />
          <LocationProbe />
        </>,
        { route: "/how-it-works" },
      );

      expect(await findHowItWorks()).toBeInTheDocument();
      expect(screen.getByTestId("pathname")).toHaveTextContent("/how-it-works");
    });

    it("opens /how-it-works inside the signed-in shell, with the sidebar and without Criar uma ação", async () => {
      signIn();

      render(<AppRoutes />, { route: "/how-it-works" });

      expect(await findHowItWorks()).toBeInTheDocument();
      expect(
        screen.getByRole("complementary", { name: "Menu lateral do usuário" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("navigation", {
          name: /navegação da página inicial/i,
        }),
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Criar uma ação" }),
      ).toBeNull();
    });

    it("keeps the institutional header for a guest at /how-it-works", async () => {
      render(<AppRoutes />, { route: "/how-it-works" });

      expect(await findHowItWorks()).toBeInTheDocument();
      expect(
        screen.queryByRole("complementary", {
          name: "Menu lateral do usuário",
        }),
      ).toBeNull();
    });

    it("lets a guest reach the dashboard", async () => {
      render(<AppRoutes />, { route: "/dashboard" });

      expect(await findDashboard()).toBeInTheDocument();
    });

    it("selects the SIGAA tab when the dashboard opens with ?feed=sigaa", async () => {
      render(<AppRoutes />, { route: "/dashboard?feed=sigaa" });

      expect(
        await screen.findByRole("tab", { name: /sigaa/i }),
      ).toHaveAttribute("aria-selected", "true");
    });

    it("lets a guest reach an action detail", async () => {
      render(<AppRoutes />, { route: "/activity/1" });

      expect(
        await screen.findByText("Oficina de Programação"),
      ).toBeInTheDocument();
    });

    it("lets a guest validate a certificate without being sent to login", async () => {
      render(<AppRoutes />, { route: "/validate/7KQ4MX9T2R" });

      expect(
        await screen.findByText("Certificado autêntico"),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Entrar" })).toBeVisible();
      expect(screen.queryByRole("button", { name: /perfil/i })).toBeNull();
    });

    it("lets a signed-in user validate a certificate without being sent away", async () => {
      signIn();

      render(<AppRoutes />, { route: "/validate/7KQ4MX9T2R" });

      expect(
        await screen.findByText("Certificado autêntico"),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /perfil/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /sair/i })).toBeNull();
    });

    it("opens the empty validation form at /validate", async () => {
      render(<AppRoutes />, { route: "/validate" });

      expect(await screen.findByLabelText("Código de validação")).toHaveValue(
        "",
      );
    });

    it("shows the certificate journey to a signed-in user who opens Ajuda, and returns to the feed", async () => {
      signIn();
      const { user } = render(<AppRoutes />, { route: "/dashboard" });

      expect(await findDashboard()).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /ajuda/i }));

      expect(
        await screen.findByRole("heading", { name: /como o helpa funciona/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", {
          name: "Como funcionam as ações e certificados no Helpa?",
        }),
      ).toBeInTheDocument();

      await user.click(
        screen.getByRole("button", { name: /ir para o feed de ações/i }),
      );

      expect(await findDashboard()).toBeInTheDocument();
    });
  });

  describe("expired session", () => {
    // The screen itself does nothing about the 401: it just asks for its data
    // and the HTTP client takes the user back to the login page.
    it("sends the user to login when a request reports an expired session", async () => {
      server.use(
        http.get(
          `${API}/users/me/activities`,
          () => new HttpResponse(null, { status: 401 }),
        ),
      );
      restoreSession();
      render(<AppRoutes />, { route: "/my-activities" });

      // The login form's own field: the shell's header also offers an Entrar
      // button for the moment between the 401 and the redirect.
      expect(await screen.findByLabelText("Usuário")).toBeInTheDocument();
      expect(useAuthStore.getState().user).toBeNull();
    });
  });

  describe("certificate validation", () => {
    // The route is public: a 401 there says nothing about the visitor's
    // session, so it must not log a signed-in user out.
    it("keeps the session when the validation route answers 401", async () => {
      server.use(
        http.get(
          `${API}/certificate-validations/:validationCode`,
          () => new HttpResponse(null, { status: 401 }),
        ),
      );
      signIn();

      render(<AppRoutes />, { route: "/validate/7KQ4MX9T2R" });

      expect(
        await screen.findByText(/não foi possível consultar o certificado/i),
      ).toBeInTheDocument();
      expect(useAuthStore.getState().user).not.toBeNull();
      expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
    });

    // Someone who once signed in on this browser scans a certificate's QR code
    // after the cookie expired: the session check fails, but they came to see
    // the result, not the login screen. The header falls back to the visitor's.
    it("shows the result when the restored session turns out to be expired", async () => {
      server.use(
        http.get(
          `${API}/users/me`,
          () => new HttpResponse(null, { status: 401 }),
        ),
      );
      restoreSession();

      render(<AppRoutes />, { route: "/validate/7KQ4MX9T2R" });

      expect(
        await screen.findByText("Certificado autêntico"),
      ).toBeInTheDocument();
      await waitFor(() => expect(useAuthStore.getState().user).toBeNull());
      expect(
        screen.getByRole("heading", { name: "Validar certificado" }),
      ).toBeVisible();
      expect(screen.getByRole("button", { name: "Entrar" })).toBeVisible();
    });
  });

  describe("fallback routes", () => {
    it("takes a signed-in user from / to the dashboard", async () => {
      signIn();

      render(<AppRoutes />, { route: "/" });

      expect(await findDashboard()).toBeInTheDocument();
    });

    it("renders 404 page for unknown route", async () => {
      render(<AppRoutes />, { route: "/rota-inexistente" });

      expect(
        await screen.findByText("Página não encontrada"),
      ).toBeInTheDocument();
    });
  });

  describe("browser tab titles", () => {
    it.each([
      { route: "/", signedIn: false, title: "Sobre o Projeto | Helpa" },
      {
        route: "/how-it-works",
        signedIn: false,
        title: "Como Funciona | Helpa",
      },
      { route: "/login", signedIn: false, title: "Entrar | Helpa" },
      { route: "/register", signedIn: false, title: "Cadastrar-se | Helpa" },
      {
        route: "/forgot-password",
        signedIn: false,
        title: "Esqueci minha senha | Helpa",
      },
      {
        route: "/reset-password",
        signedIn: false,
        title: "Redefinir senha | Helpa",
      },
      { route: "/dashboard", signedIn: false, title: "Ações | Helpa" },
      {
        route: "/activity/1",
        signedIn: false,
        title: "Oficina de Programação | Helpa",
      },
      {
        route: "/activity/1/edit",
        signedIn: true,
        title: "Editar ação | Helpa",
      },
      {
        route: "/activity/1/enrollments",
        signedIn: true,
        title: "Inscritos | Helpa",
      },
      { route: "/profile", signedIn: true, title: "Dados Pessoais | Helpa" },
      {
        route: "/my-activities?filter=enrolled",
        signedIn: true,
        title: "Atividades Inscritas | Helpa",
      },
      {
        route: "/my-activities?filter=completed",
        signedIn: true,
        title: "Atividades Concluídas | Helpa",
      },
      {
        route: "/my-activities?filter=managed",
        signedIn: true,
        title: "Atividades Gerenciadas | Helpa",
      },
      { route: "/moderation", signedIn: true, title: "Denúncias | Helpa" },
      {
        route: "/validate",
        signedIn: false,
        title: "Validar certificado | Helpa",
      },
      {
        route: "/validate/7KQ4MX9T2R",
        signedIn: false,
        title: "Validar certificado | Helpa",
      },
      {
        route: "/rota-inexistente",
        signedIn: false,
        title: "Página não encontrada | Helpa",
      },
    ])("titles $route as $title", async ({ route, signedIn, title }) => {
      if (signedIn) signIn({ isManager: true });

      render(<AppRoutes />, { route });

      await waitFor(() => expect(document.title).toBe(title));
    });

    it("titles an action detail Ação until the action loads", async () => {
      server.use(
        http.get(`${API}/activities/:id`, () => new Promise<never>(() => {})),
      );

      render(<AppRoutes />, { route: "/activity/1" });

      await waitFor(() => expect(document.title).toBe("Ação | Helpa"));
    });

    it("titles an action detail Ação when it fails to load", async () => {
      server.use(
        http.get(`${API}/activities/:id`, () =>
          HttpResponse.json({ message: "Não encontrada" }, { status: 404 }),
        ),
      );

      render(<AppRoutes />, { route: "/activity/1" });

      expect(
        await screen.findByText("Ação não encontrada."),
      ).toBeInTheDocument();
      expect(document.title).toBe("Ação | Helpa");
    });

    it("drops the previous action's title while another action loads", async () => {
      const { user } = render(
        <>
          <AppRoutes />
          <Link to="/activity/2">Outra ação</Link>
        </>,
        { route: "/activity/1" },
      );
      await waitFor(() =>
        expect(document.title).toBe("Oficina de Programação | Helpa"),
      );
      server.use(
        http.get(`${API}/activities/:id`, () => new Promise<never>(() => {})),
      );

      await user.click(screen.getByRole("link", { name: "Outra ação" }));

      await waitFor(() => expect(document.title).toBe("Ação | Helpa"));
      expect(screen.queryByText("Oficina de Programação")).toBeNull();
    });

    it("changes the title when the sidebar switches to another list", async () => {
      signIn();
      const { user } = render(<AppRoutes />, {
        route: "/my-activities?filter=enrolled",
      });
      await waitFor(() =>
        expect(document.title).toBe("Atividades Inscritas | Helpa"),
      );

      await user.click(
        screen.getByRole("button", { name: "Atividades Gerenciadas" }),
      );

      await waitFor(() =>
        expect(document.title).toBe("Atividades Gerenciadas | Helpa"),
      );
    });
  });
});
