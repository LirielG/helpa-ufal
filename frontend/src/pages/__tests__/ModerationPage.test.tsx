import { describe, expect, it } from "vitest";
import { Route, Routes } from "react-router";
import {
  API,
  delay,
  http,
  HttpResponse,
  makeModerationDecision,
  makeModerationReport,
  makeReportedActivity,
  render,
  screen,
  server,
  signIn,
  waitFor,
  within,
} from "@/test";
import type {
  CreateModerationDecisionRequest,
  ReportedActivity,
} from "@/services/contracts/moderation";
import { ModerationPage } from "@/pages/ModerationPage";

function renderModerationPage() {
  return render(
    <Routes>
      <Route path="/moderation" element={<ModerationPage />} />
      <Route path="/activity/:id" element={<h1>Detalhe da ação</h1>} />
    </Routes>,
    { route: "/moderation" },
  );
}

function errorBody(status: number, code: string, message = "Error.") {
  return HttpResponse.json({ status, code, message }, { status });
}

/**
 * Serves a queue that behaves like the real API: GET slices the activities of
 * the requested tab by page, and POST moves the activity from "open" to
 * "decided", so deciding one shifts the following activities into earlier
 * pages.
 *
 * `beforeGet` and `beforePost` run before each request is answered, so a test
 * can hold a request back or make it fail by resolving to a Response. The
 * answer is computed after them, from the queue state at that moment.
 */
function serveQueue(
  initialOpen: ReportedActivity[],
  hooks: {
    beforeGet?: (requestNumber: number) => Promise<Response | void>;
    beforePost?: (activityId: string) => Promise<Response | void>;
  } = {},
) {
  const limit = 20;
  let open = [...initialOpen];
  let decided: ReportedActivity[] = [];
  const queries: Array<{ status: string | null; page: string | null }> = [];
  const decisions: Array<{
    activityId: string;
    body: CreateModerationDecisionRequest;
  }> = [];

  server.use(
    http.get(`${API}/reported-activities`, async ({ request }) => {
      const params = new URL(request.url).searchParams;
      const status = params.get("status");
      queries.push({ status, page: params.get("page") });

      const override = await hooks.beforeGet?.(queries.length);
      if (override) return override;

      const source = status === "decided" ? decided : open;
      const page = Number(params.get("page") ?? "1");
      const start = (page - 1) * limit;
      return HttpResponse.json({
        items: source.slice(start, start + limit),
        total: source.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(source.length / limit)),
      });
    }),
    http.post(
      `${API}/activities/:activityId/moderation-decisions`,
      async ({ params, request }) => {
        const activityId = String(params.activityId);
        const body = (await request.json()) as CreateModerationDecisionRequest;
        decisions.push({ activityId, body });

        const override = await hooks.beforePost?.(activityId);
        if (override) return override;

        const item = open.find((entry) => entry.activity.id === activityId);
        if (!item) return errorBody(409, "NO_OPEN_REPORTS");

        const decision = makeModerationDecision({
          verdict: body.verdict,
          justification: body.justification,
          reports: item.openReports,
        });
        open = open.filter((entry) => entry !== item);
        decided = [
          {
            activity: {
              ...item.activity,
              removedByModerationAt:
                body.verdict === "UPHELD" ? "2026-06-10T14:00:00.000Z" : null,
            },
            openReports: [],
            decisions: [decision, ...item.decisions],
          },
          ...decided,
        ];
        return HttpResponse.json(decision, { status: 201 });
      },
    ),
  );

  return { queries, decisions, openIds: () => open.map((i) => i.activity.id) };
}

function threeReports(activityId = "act-1") {
  return makeReportedActivity({
    activity: { id: activityId, title: "Mutirão de limpeza" },
    openReports: [
      makeModerationReport({ id: "r-1", category: "SPAM", description: "A" }),
      makeModerationReport({
        id: "r-2",
        category: "DUPLICATE",
        description: "B",
      }),
      makeModerationReport({ id: "r-3", category: "OTHER", description: "C" }),
    ],
  });
}

function cardFor(title: string) {
  return screen
    .getAllByRole("article")
    .find((article) => within(article).queryByRole("link", { name: title }))!;
}

async function openDecision(
  user: ReturnType<typeof renderModerationPage>["user"],
  title: string,
  button: "Manter ação" | "Remover ação",
) {
  await screen.findByRole("link", { name: title });
  await user.click(
    within(cardFor(title)).getByRole("button", { name: button }),
  );
  return screen.getByRole("dialog");
}

describe("ModerationPage", () => {
  describe("open queue", () => {
    it("shows an activity with three open reports as a single item listing all three", async () => {
      signIn({ isManager: true });
      const queue = serveQueue([threeReports()]);

      renderModerationPage();

      const link = await screen.findByRole("link", {
        name: "Mutirão de limpeza",
      });
      expect(screen.getAllByRole("article")).toHaveLength(1);
      const card = cardFor("Mutirão de limpeza");
      expect(within(card).getByText("3 denúncias abertas")).toBeInTheDocument();
      expect(
        within(card).getByText("Spam ou divulgação indevida"),
      ).toBeInTheDocument();
      expect(within(card).getByText("Ação duplicada")).toBeInTheDocument();
      expect(within(card).getByText("Inscrições Abertas")).toBeInTheDocument();
      expect(link).toHaveAttribute("href", "/activity/act-1");
      expect(queue.queries[0]).toEqual({ status: "open", page: "1" });
    });

    it("renders 'Sem descrição' and 'Conta removida' for missing values", async () => {
      signIn({ isManager: true });
      serveQueue([
        makeReportedActivity({
          openReports: [
            makeModerationReport({ description: null, reporter: null }),
          ],
        }),
      ]);

      renderModerationPage();

      expect(await screen.findByText("Sem descrição")).toBeInTheDocument();
      expect(
        screen.getByText("Denunciado por: Conta removida"),
      ).toBeInTheDocument();
      expect(screen.queryByText(/null/)).not.toBeInTheDocument();
    });

    it("lists past decisions in a collapsed section", async () => {
      signIn({ isManager: true });
      serveQueue([
        makeReportedActivity({
          decisions: [
            makeModerationDecision({
              verdict: "REJECTED",
              justification: "Conferido com a coordenação.",
              decidedBy: null,
            }),
          ],
        }),
      ]);

      const { user } = renderModerationPage();

      const summary = await screen.findByText("Decisões anteriores (1)");
      const details = summary.closest("details")!;
      expect(details).not.toHaveAttribute("open");

      await user.click(summary);

      expect(details).toHaveAttribute("open");
      expect(within(details).getByText("Ação mantida")).toBeInTheDocument();
      expect(
        within(details).getByText("Conferido com a coordenação."),
      ).toBeInTheDocument();
      expect(within(details).getByText(/Conta removida/)).toBeInTheDocument();
    });

    it("shows the loading state while the queue is in flight", async () => {
      signIn({ isManager: true });
      server.use(
        http.get(`${API}/reported-activities`, async () => {
          await delay(50);
          return HttpResponse.json({
            items: [],
            total: 0,
            page: 1,
            limit: 20,
            totalPages: 1,
          });
        }),
      );

      renderModerationPage();

      expect(screen.getByRole("status")).toHaveTextContent(
        "Carregando ações denunciadas…",
      );
      expect(
        await screen.findByText("Nenhuma ação com denúncias abertas."),
      ).toBeInTheDocument();
    });
  });

  describe("long report lists", () => {
    function manyReports(count: number, title = "Muito denunciada") {
      return makeReportedActivity({
        activity: { title },
        openReports: Array.from({ length: count }, (_, index) =>
          makeModerationReport({
            id: `many-${index + 1}`,
            description: `Denúncia ${index + 1}`,
          }),
        ),
      });
    }

    function openList() {
      return within(cardFor("Muito denunciada")).getByRole("list", {
        name: "Denúncias abertas",
      });
    }

    it("shows the first five open reports and reveals five more at a time", async () => {
      signIn({ isManager: true });
      serveQueue([manyReports(12)]);

      const { user } = renderModerationPage();
      await screen.findByRole("link", { name: "Muito denunciada" });

      expect(within(openList()).getAllByRole("listitem")).toHaveLength(5);
      expect(screen.getByText("5 de 12 denúncias abertas")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Mostrar mais 5" }));

      expect(within(openList()).getAllByRole("listitem")).toHaveLength(10);
      expect(screen.getByText("Denúncia 6").closest("li")).toHaveFocus();

      await user.click(screen.getByRole("button", { name: "Mostrar mais 2" }));

      expect(within(openList()).getAllByRole("listitem")).toHaveLength(12);
      expect(
        screen.queryByRole("button", { name: /Mostrar/ }),
      ).not.toBeInTheDocument();
    });

    it("reveals every report at once with 'Mostrar todas'", async () => {
      signIn({ isManager: true });
      serveQueue([manyReports(40)]);

      const { user } = renderModerationPage();
      await screen.findByRole("link", { name: "Muito denunciada" });
      await user.click(screen.getByRole("button", { name: "Mostrar todas" }));

      expect(within(openList()).getAllByRole("listitem")).toHaveLength(40);
      expect(screen.getByText("Denúncia 6").closest("li")).toHaveFocus();
    });

    it("shows no expand buttons for five reports or fewer", async () => {
      signIn({ isManager: true });
      serveQueue([manyReports(5)]);

      renderModerationPage();
      await screen.findByRole("link", { name: "Muito denunciada" });

      expect(within(openList()).getAllByRole("listitem")).toHaveLength(5);
      expect(
        screen.queryByRole("button", { name: /Mostrar/ }),
      ).not.toBeInTheDocument();
    });

    it("places the decision buttons above the report list", async () => {
      signIn({ isManager: true });
      serveQueue([manyReports(12)]);

      renderModerationPage();
      await screen.findByRole("link", { name: "Muito denunciada" });

      const keep = within(cardFor("Muito denunciada")).getByRole("button", {
        name: "Manter ação",
      });
      expect(
        keep.compareDocumentPosition(openList()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("limits the reports closed by a past decision the same way", async () => {
      signIn({ isManager: true });
      serveQueue([
        makeReportedActivity({
          activity: { title: "Com histórico" },
          decisions: [
            makeModerationDecision({
              reports: Array.from({ length: 8 }, (_, index) =>
                makeModerationReport({ id: `closed-${index + 1}` }),
              ),
            }),
          ],
        }),
      ]);

      const { user } = renderModerationPage();
      await user.click(await screen.findByText("Decisões anteriores (1)"));

      const closed = screen.getByRole("list", {
        name: "Denúncias encerradas por esta decisão",
      });
      expect(within(closed).getAllByRole("listitem")).toHaveLength(5);

      await user.click(screen.getByRole("button", { name: "Mostrar mais 3" }));

      expect(within(closed).getAllByRole("listitem")).toHaveLength(8);
    });
  });

  describe("tabs", () => {
    it("fetches status=decided on 'Decididas' and shows the removal badge without decision buttons", async () => {
      signIn({ isManager: true });
      server.use(
        http.get(`${API}/reported-activities`, ({ request }) => {
          const decided =
            new URL(request.url).searchParams.get("status") === "decided";
          return HttpResponse.json({
            items: decided
              ? [
                  makeReportedActivity({
                    activity: {
                      title: "Ação removida",
                      removedByModerationAt: "2026-06-10T14:00:00.000Z",
                    },
                    openReports: [],
                    decisions: [makeModerationDecision({ verdict: "UPHELD" })],
                  }),
                ]
              : [],
            total: decided ? 1 : 0,
            page: 1,
            limit: 20,
            totalPages: 1,
          });
        }),
      );

      const { user } = renderModerationPage();

      expect(
        await screen.findByText("Nenhuma ação com denúncias abertas."),
      ).toBeInTheDocument();

      await user.click(screen.getByRole("tab", { name: "Decididas" }));

      expect(
        await screen.findByText("Removida pela moderação"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Manter ação" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Remover ação" }),
      ).not.toBeInTheDocument();
    });

    it("switches tabs with the arrow keys and moves between cards", async () => {
      signIn({ isManager: true });
      serveQueue([
        makeReportedActivity({ activity: { title: "Primeira" } }),
        makeReportedActivity({ activity: { title: "Segunda" } }),
      ]);

      const { user } = renderModerationPage();

      await screen.findByRole("link", { name: "Primeira" });
      const articles = screen.getAllByRole("article");
      articles[0].focus();
      await user.keyboard("{ArrowDown}");
      expect(articles[1]).toHaveFocus();
      await user.keyboard("{ArrowUp}");
      expect(articles[0]).toHaveFocus();

      screen.getByRole("tab", { name: "Abertas" }).focus();
      await user.keyboard("{ArrowRight}");

      const decidedTab = screen.getByRole("tab", { name: "Decididas" });
      expect(decidedTab).toHaveFocus();
      expect(decidedTab).toHaveAttribute("aria-selected", "true");
    });
  });

  describe("deciding", () => {
    it("keeps the activity, closing its three reports, and moves it to 'Decididas'", async () => {
      signIn({ isManager: true });
      const queue = serveQueue([threeReports()]);

      const { user } = renderModerationPage();
      const dialog = await openDecision(
        user,
        "Mutirão de limpeza",
        "Manter ação",
      );

      expect(dialog).toHaveAccessibleName("Manter ação publicada");
      expect(
        within(dialog).getByText(
          "As 3 denúncias abertas serão encerradas sem alterar a ação.",
        ),
      ).toBeInTheDocument();

      await user.type(
        within(dialog).getByLabelText("Justificativa"),
        "  Informações conferidas.  ",
      );
      await user.click(
        within(dialog).getByRole("button", { name: "Manter ação" }),
      );

      expect(
        await screen.findByText("Decisão registrada."),
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Mutirão de limpeza" }),
      ).not.toBeInTheDocument();
      expect(queue.decisions).toEqual([
        {
          activityId: "act-1",
          body: {
            verdict: "REJECTED",
            justification: "Informações conferidas.",
            reportIds: ["r-1", "r-2", "r-3"],
          },
        },
      ]);

      await user.click(screen.getByRole("tab", { name: "Decididas" }));
      expect(
        await screen.findByRole("link", { name: "Mutirão de limpeza" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Removida pela moderação"),
      ).not.toBeInTheDocument();
    });

    it("warns about the effects of removal and then shows the removal badge in 'Decididas'", async () => {
      signIn({ isManager: true });
      const queue = serveQueue([threeReports()]);

      const { user } = renderModerationPage();
      const dialog = await openDecision(
        user,
        "Mutirão de limpeza",
        "Remover ação",
      );

      expect(dialog).toHaveAccessibleName("Remover ação");
      expect(
        within(dialog).getByText(
          "A ação deixa de aparecer para o público e as inscrições ativas são canceladas. Certificados já emitidos continuam válidos. Esta decisão não pode ser desfeita.",
        ),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByText("O autor da ação verá esta justificativa."),
      ).toBeInTheDocument();

      await user.type(
        within(dialog).getByLabelText("Justificativa"),
        "Conteúdo falso.",
      );
      await user.click(
        within(dialog).getByRole("button", { name: "Remover ação" }),
      );

      expect(
        await screen.findByText("Decisão registrada."),
      ).toBeInTheDocument();
      expect(queue.decisions[0].body.verdict).toBe("UPHELD");

      await user.click(screen.getByRole("tab", { name: "Decididas" }));
      expect(
        await screen.findByText("Removida pela moderação"),
      ).toBeInTheDocument();
    });

    it("keeps confirm disabled for an empty or blank justification and caps it at 500 characters", async () => {
      signIn({ isManager: true });
      serveQueue([threeReports()]);

      const { user } = renderModerationPage();
      const dialog = await openDecision(
        user,
        "Mutirão de limpeza",
        "Manter ação",
      );
      const confirm = within(dialog).getByRole("button", {
        name: "Manter ação",
      });
      const field = within(dialog).getByLabelText("Justificativa");

      expect(confirm).toBeDisabled();
      await user.type(field, "    ");
      expect(confirm).toBeDisabled();

      await user.clear(field);
      await user.click(field);
      await user.paste("a".repeat(501));

      expect(field).toHaveValue("a".repeat(500));
      expect(within(dialog).getByText("500/500")).toBeInTheDocument();
      expect(confirm).toBeEnabled();
    });

    it("closes the modal on Escape without sending a decision", async () => {
      signIn({ isManager: true });
      const queue = serveQueue([threeReports()]);

      const { user } = renderModerationPage();
      await openDecision(user, "Mutirão de limpeza", "Remover ação");
      await user.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(queue.decisions).toEqual([]);
    });

    it("sends a single request on a fast double click", async () => {
      signIn({ isManager: true });
      let calls = 0;
      serveQueue([threeReports()]);
      server.use(
        http.post(
          `${API}/activities/:activityId/moderation-decisions`,
          async () => {
            calls += 1;
            await delay(50);
            return HttpResponse.json(makeModerationDecision(), {
              status: 201,
            });
          },
        ),
      );

      const { user } = renderModerationPage();
      const dialog = await openDecision(
        user,
        "Mutirão de limpeza",
        "Manter ação",
      );
      await user.type(within(dialog).getByLabelText("Justificativa"), "Ok.");
      await user.dblClick(
        within(dialog).getByRole("button", { name: "Manter ação" }),
      );

      expect(
        await screen.findByText("Decisão registrada."),
      ).toBeInTheDocument();
      expect(calls).toBe(1);
    });

    it("backfills the activity that shifts in from the next page", async () => {
      signIn({ isManager: true });
      const queue = serveQueue(
        Array.from({ length: 21 }, (_, index) =>
          makeReportedActivity({
            activity: { id: `act-${index + 1}`, title: `Ação ${index + 1}` },
          }),
        ),
      );

      const { user } = renderModerationPage();
      const dialog = await openDecision(user, "Ação 1", "Manter ação");
      expect(screen.getAllByRole("article")).toHaveLength(20);

      await user.type(within(dialog).getByLabelText("Justificativa"), "Ok.");
      await user.click(
        within(dialog).getByRole("button", { name: "Manter ação" }),
      );

      expect(
        await screen.findByRole("link", { name: "Ação 21" }),
      ).toBeInTheDocument();
      expect(screen.getAllByRole("article")).toHaveLength(20);
      expect(queue.openIds()).toHaveLength(20);
    });

    function twentyOneActivities() {
      return Array.from({ length: 21 }, (_, index) =>
        makeReportedActivity({
          activity: { id: `act-${index + 1}`, title: `Ação ${index + 1}` },
        }),
      );
    }

    function gate() {
      let release!: () => void;
      const opened = new Promise<void>((resolve) => {
        release = resolve;
      });
      return { opened, release };
    }

    async function keep(
      user: ReturnType<typeof renderModerationPage>["user"],
      title: string,
    ) {
      const dialog = await openDecision(user, title, "Manter ação");
      await user.type(within(dialog).getByLabelText("Justificativa"), "Ok.");
      await user.click(
        within(dialog).getByRole("button", { name: "Manter ação" }),
      );
    }

    it("keeps the list a backfill brought in when a later decision finishes after it", async () => {
      signIn({ isManager: true });
      const backfill = gate();
      const secondDecision = gate();
      serveQueue(twentyOneActivities(), {
        beforeGet: (requestNumber) =>
          requestNumber === 2 ? backfill.opened : Promise.resolve(),
        beforePost: (activityId) =>
          activityId === "act-2" ? secondDecision.opened : Promise.resolve(),
      });

      const { user } = renderModerationPage();
      await keep(user, "Ação 1");
      await waitFor(() =>
        expect(
          screen.queryByRole("link", { name: "Ação 1" }),
        ).not.toBeInTheDocument(),
      );

      await keep(user, "Ação 2");
      backfill.release();
      expect(
        await screen.findByRole("link", { name: "Ação 21" }),
      ).toBeInTheDocument();

      secondDecision.release();
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );

      expect(
        screen.queryByRole("link", { name: "Ação 2" }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Ação 21" })).toBeInTheDocument();
      expect(screen.getAllByRole("article")).toHaveLength(19);
    });

    it("keeps the list and shows a toast when the backfill fails", async () => {
      signIn({ isManager: true });
      serveQueue(twentyOneActivities(), {
        beforeGet: async (requestNumber) =>
          requestNumber === 2 ? HttpResponse.error() : undefined,
      });

      const { user } = renderModerationPage();
      await keep(user, "Ação 1");

      expect(
        await screen.findByText(
          "Não foi possível conectar ao servidor. Tente novamente.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Ação 1" }),
      ).not.toBeInTheDocument();
      expect(screen.getAllByRole("article")).toHaveLength(19);
      expect(
        screen.queryByRole("button", { name: "Tentar novamente" }),
      ).not.toBeInTheDocument();
    });

    it("replaces the list with the permission message when the backfill gets 403", async () => {
      signIn({ isManager: true });
      serveQueue(twentyOneActivities(), {
        beforeGet: async (requestNumber) =>
          requestNumber === 2 ? errorBody(403, "FORBIDDEN") : undefined,
      });

      const { user } = renderModerationPage();
      await keep(user, "Ação 1");

      expect(
        await screen.findByText(
          "Você não tem permissão para acessar a moderação de denúncias.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole("article")).not.toBeInTheDocument();
    });
  });

  describe("who can decide", () => {
    it("disables both buttons with an explanation for the activity's author", async () => {
      const manager = signIn({ isManager: true });
      serveQueue([
        makeReportedActivity({
          activity: { title: "Minha ação", authorId: manager.id },
        }),
      ]);

      renderModerationPage();

      await screen.findByRole("link", { name: "Minha ação" });
      const card = cardFor("Minha ação");
      expect(
        within(card).getByRole("button", { name: "Manter ação" }),
      ).toBeDisabled();
      expect(
        within(card).getByRole("button", { name: "Remover ação" }),
      ).toBeDisabled();
      expect(
        within(card).getByText("Outro gestor precisa decidir sobre esta ação."),
      ).toBeInTheDocument();
    });

    it("shows the activity's author only each report's category", async () => {
      const manager = signIn({ isManager: true });
      serveQueue([
        makeReportedActivity({
          activity: { title: "Minha ação", authorId: manager.id },
          openReports: [
            makeModerationReport({
              category: "SPAM",
              description: null,
              createdAt: null,
              reporter: null,
            }),
          ],
        }),
      ]);

      renderModerationPage();

      await screen.findByRole("link", { name: "Minha ação" });
      const card = cardFor("Minha ação");
      expect(
        within(card).getByText("Spam ou divulgação indevida"),
      ).toBeInTheDocument();
      expect(within(card).queryByText("Sem descrição")).not.toBeInTheDocument();
      expect(
        within(card).queryByText(/Denunciado por/),
      ).not.toBeInTheDocument();
      expect(within(card).queryByText(/\d{2}\/\d{2}\/\d{4}/)).toBeNull();
      expect(within(card).queryByText("Data não definida")).toBeNull();
    });

    it("disables only removal for a completed activity", async () => {
      signIn({ isManager: true });
      serveQueue([
        makeReportedActivity({
          activity: { title: "Ação concluída", status: "COMPLETED" },
        }),
      ]);

      renderModerationPage();

      await screen.findByRole("link", { name: "Ação concluída" });
      const card = cardFor("Ação concluída");
      expect(
        within(card).getByRole("button", { name: "Manter ação" }),
      ).toBeEnabled();
      expect(
        within(card).getByRole("button", { name: "Remover ação" }),
      ).toBeDisabled();
      expect(
        within(card).getByText("Ações concluídas não podem ser removidas."),
      ).toBeInTheDocument();
    });
  });

  describe("decision errors", () => {
    async function decideWith(response: () => Response) {
      signIn({ isManager: true });
      const queue = serveQueue([threeReports()]);
      server.use(
        http.post(
          `${API}/activities/:activityId/moderation-decisions`,
          response,
        ),
      );

      const view = renderModerationPage();
      const dialog = await openDecision(
        view.user,
        "Mutirão de limpeza",
        "Manter ação",
      );
      await view.user.type(
        within(dialog).getByLabelText("Justificativa"),
        "Ok.",
      );
      await view.user.click(
        within(dialog).getByRole("button", { name: "Manter ação" }),
      );
      return { dialog, queue };
    }

    it.each([
      ["NO_OPEN_REPORTS", "Essas denúncias já foram decididas."],
      [
        "REPORTS_CHANGED",
        "As denúncias desta ação mudaram. Confira a lista atualizada.",
      ],
    ])("shows a toast and reloads the queue on %s", async (code, message) => {
      const { queue } = await decideWith(() => errorBody(409, code));

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      await waitFor(() => expect(queue.queries).toHaveLength(2));
    });

    it("reloads the queue so the card disables removal on ACTIVITY_COMPLETED", async () => {
      const { queue } = await decideWith(() =>
        errorBody(409, "ACTIVITY_COMPLETED"),
      );

      expect(
        await screen.findByText("Ações concluídas não podem ser removidas."),
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      await waitFor(() => expect(queue.queries).toHaveLength(2));
    });

    it("moves focus to the active tab after a stale decision reloads the queue", async () => {
      await decideWith(() => errorBody(409, "REPORTS_CHANGED"));

      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Abertas" })).toHaveFocus(),
      );
    });

    it("tells the manager on 403 that another manager must decide", async () => {
      const { dialog } = await decideWith(() => errorBody(403, "FORBIDDEN"));

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Outro gestor precisa decidir sobre esta ação.",
      );
      expect(
        within(dialog).getByRole("button", { name: "Manter ação" }),
      ).toBeDisabled();
    });

    it("shows the generic message for any other failure and allows a retry", async () => {
      const { dialog } = await decideWith(() =>
        errorBody(400, "VALIDATION_ERROR"),
      );

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Não foi possível registrar a decisão. Tente novamente.",
      );
      expect(
        within(dialog).getByRole("button", { name: "Manter ação" }),
      ).toBeEnabled();
    });
  });

  describe("queue errors", () => {
    it("shows a pt-BR permission message and no data when a regular user gets 403", async () => {
      signIn({ isManager: false });
      server.use(
        http.get(`${API}/reported-activities`, () =>
          errorBody(403, "FORBIDDEN", "User is not a manager."),
        ),
      );

      renderModerationPage();

      expect(
        await screen.findByText(
          "Você não tem permissão para acessar a moderação de denúncias.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Tentar novamente" }),
      ).not.toBeInTheDocument();
    });

    it("offers a retry after a connection failure", async () => {
      signIn({ isManager: true });
      let fail = true;
      server.use(
        http.get(`${API}/reported-activities`, () => {
          if (fail) {
            fail = false;
            return HttpResponse.error();
          }
          return HttpResponse.json({
            items: [makeReportedActivity({ activity: { title: "Voltou" } })],
            total: 1,
            page: 1,
            limit: 20,
            totalPages: 1,
          });
        }),
      );

      const { user } = renderModerationPage();

      await user.click(
        await screen.findByRole("button", { name: "Tentar novamente" }),
      );

      expect(
        await screen.findByRole("link", { name: "Voltou" }),
      ).toBeInTheDocument();
    });
  });
});
