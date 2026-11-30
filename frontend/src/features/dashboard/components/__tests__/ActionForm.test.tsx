import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@/test";
import { ActionRegister } from "../ActionForm";
import { API, futureDateDisplay, http, HttpResponse, server } from "@/test";
import type { UserEvent } from "@testing-library/user-event";
import { ACTIVITY_TITLE_MAX_LENGTH } from "@/validators/limits";
import * as municipalities from "@/features/address/municipalities";

function getAreaField() {
  return screen.getByLabelText("Área de atuação");
}

/**
 * The area field is free text with a `<datalist>` of suggestions, so the
 * suggestions are the options of the list the input points to.
 */
function areaSuggestions(): string[] {
  const datalist = (getAreaField() as HTMLInputElement).list;

  if (!datalist) return [];

  return within(datalist)
    .queryAllByRole("option", { hidden: true })
    .map((option) => (option as HTMLOptionElement).value);
}

/** Replaces the create handler with a spy over the request body. */
function spyOnCreate() {
  const onRequest = vi.fn();

  server.use(
    http.post(`${API}/activities`, async ({ request }) => {
      onRequest(await request.json());
      return HttpResponse.json({ id: "nova-acao-123" }, { status: 201 });
    }),
  );

  return onRequest;
}

async function fillStep1(
  user: UserEvent,
  area = "Educação",
  title = "Mutirão de Saúde",
) {
  await user.type(
    screen.getByPlaceholderText("Digite o título da sua ação"),
    title,
  );
  await user.type(
    screen.getByLabelText("Descrição completa"),
    "Atendimento gratuito à comunidade.",
  );

  await user.type(getAreaField(), area);
  await user.selectOptions(screen.getByLabelText("Tipo da ação"), "EXTENSION");

  await user.click(screen.getByRole("button", { name: /Próximo/i }));

  await waitFor(() => {
    expect(
      screen.getByRole("heading", { name: "Conte-nos onde e quando será" }),
    ).toBeInTheDocument();
  });
}

/** The city is enabled once the cities of the chosen state are loaded. */
async function waitForCities() {
  await waitFor(() => expect(screen.getByLabelText("Cidade")).toBeEnabled());
}

/** The city is typed with a `<datalist>` of the state's municipalities. */
function citySuggestions(): string[] {
  const datalist = (screen.getByLabelText("Cidade") as HTMLInputElement).list;
  if (!datalist) return [];

  return within(datalist)
    .queryAllByRole("option", { hidden: true })
    .map((option) => (option as HTMLOptionElement).value);
}

async function chooseStateAndCity(
  user: UserEvent,
  state: string,
  city: string,
) {
  await user.selectOptions(screen.getByLabelText("Estado"), state);
  await waitForCities();
  await user.type(screen.getByLabelText("Cidade"), city);
}

function getUrlField() {
  return screen.getByPlaceholderText(/Ex: https:\/\/meet.google.com/i);
}

async function fillStep2(user: UserEvent, url = "https://meet.google.com/abc") {
  const selects = screen.getAllByRole("combobox");
  await user.selectOptions(selects[0], "ARAPIRACA");
  await user.selectOptions(selects[1], "ONLINE");

  const numberInputs = screen.getAllByRole("spinbutton");
  await user.type(numberInputs[0], "4");
  await user.type(numberInputs[1], "50");

  await user.type(getUrlField(), url);

  fireEvent.change(screen.getByLabelText("Data de início"), {
    target: { value: futureDateDisplay() },
  });
  fireEvent.change(screen.getByLabelText("Data de encerramento"), {
    target: { value: futureDateDisplay() },
  });
}

describe("ActionRegister", () => {
  it.each([
    ["", "O título é obrigatório"],
    ["   ", "O título é obrigatório"],
    ["Ab", "O título deve ter no mínimo 3 caracteres"],
    ["  Ab  ", "O título deve ter no mínimo 3 caracteres"],
  ])("blocks an invalid title %j on step 1", async (title, message) => {
    const onCreate = spyOnCreate();
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    if (title) {
      await user.type(screen.getByLabelText("Título da ação"), title);
    }
    await user.type(
      screen.getByLabelText("Descrição completa"),
      "Atendimento gratuito à comunidade.",
    );
    await user.type(getAreaField(), "Educação");
    await user.selectOptions(
      screen.getByLabelText("Tipo da ação"),
      "EXTENSION",
    );
    await user.click(screen.getByRole("button", { name: /Próximo/i }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Conte-nos onde e quando será" }),
    ).not.toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("creates an action with a trimmed three-character title", async () => {
    const onCreate = spyOnCreate();
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    await fillStep1(user, "Educação", "  Abc  ");
    await fillStep2(user);
    await user.click(screen.getByRole("button", { name: /Criar ação/i }));

    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Abc" }),
      ),
    );
    expect(await screen.findByText("Ação criada.")).toBeInTheDocument();
  });

  it("closes the modal directly without confirmation if the form is untouched", async () => {
    const onCloseMock = vi.fn();
    const { user } = render(
      <ActionRegister
        isOpen={true}
        onClose={onCloseMock}
        onSuccess={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Cancelar/i }));

    expect(screen.queryByText("Descartar esta ação?")).toBeNull();
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it("asks for confirmation before discarding a modified form", async () => {
    const onCloseMock = vi.fn();
    const { user } = render(
      <ActionRegister
        isOpen={true}
        onClose={onCloseMock}
        onSuccess={vi.fn()}
      />,
    );

    await user.type(
      screen.getByPlaceholderText("Digite o título da sua ação"),
      "Ação de Limpeza",
    );
    await user.click(screen.getByRole("button", { name: /Cancelar/i }));

    expect(screen.getByText("Descartar esta ação?")).toBeInTheDocument();
    expect(onCloseMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /Descartar/i }));
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape and on the overlay when the form is untouched", async () => {
    const onCloseMock = vi.fn();
    const { user } = render(
      <ActionRegister isOpen onClose={onCloseMock} onSuccess={vi.fn()} />,
    );

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Fechar modal" }));

    expect(screen.queryByText("Descartar esta ação?")).toBeNull();
    expect(onCloseMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["Escape", "keyboard"],
    ["a click on the overlay", "overlay"],
  ] as const)(
    "asks to discard a modified form on %s",
    async (_label, trigger) => {
      const onCloseMock = vi.fn();
      const { user } = render(
        <ActionRegister isOpen onClose={onCloseMock} onSuccess={vi.fn()} />,
      );

      await user.type(
        screen.getByPlaceholderText("Digite o título da sua ação"),
        "Ação de Limpeza",
      );
      if (trigger === "keyboard") {
        await user.keyboard("{Escape}");
      } else {
        await user.click(screen.getByRole("button", { name: "Fechar modal" }));
      }

      expect(
        screen.getByRole("dialog", { name: "Descartar esta ação?" }),
      ).toBeInTheDocument();
      expect(onCloseMock).not.toHaveBeenCalled();
    },
  );

  it("closes only the discard prompt on Escape and keeps the typed data", async () => {
    const onCloseMock = vi.fn();
    const { user } = render(
      <ActionRegister isOpen onClose={onCloseMock} onSuccess={vi.fn()} />,
    );

    await user.type(
      screen.getByPlaceholderText("Digite o título da sua ação"),
      "Ação de Limpeza",
    );
    await user.click(screen.getByRole("button", { name: /Cancelar/i }));
    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("dialog", { name: "Descartar esta ação?" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Criar uma ação" }),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Digite o título da sua ação"),
    ).toHaveValue("Ação de Limpeza");
    expect(onCloseMock).not.toHaveBeenCalled();
  });

  it("closes the modal, shows a toast, and passes the created id to onSuccess without a second modal", async () => {
    const onCloseMock = vi.fn();
    const onSuccessMock = vi.fn();

    server.use(
      http.post("*/activities", () => {
        return HttpResponse.json({ id: "nova-acao-123" }, { status: 201 });
      }),
    );

    const { user } = render(
      <ActionRegister
        isOpen={true}
        onClose={onCloseMock}
        onSuccess={onSuccessMock}
      />,
    );

    await fillStep1(user);
    await fillStep2(user);

    await user.click(screen.getByRole("button", { name: /Criar ação/i }));

    expect(await screen.findByText("Ação criada.")).toBeInTheDocument();
    expect(
      screen.queryByText("Sua ação foi registrada com sucesso!"),
    ).not.toBeInTheDocument();
    expect(onCloseMock).toHaveBeenCalledTimes(1);
    expect(onSuccessMock).toHaveBeenCalledTimes(1);
    expect(onSuccessMock).toHaveBeenCalledWith("nova-acao-123");
  });

  it("returns to Step 1 if the API returns a validation error for a Step 1 field", async () => {
    server.use(
      http.post("*/activities", () => {
        return HttpResponse.json(
          {
            errors: [{ field: "title", message: "Title is required" }],
          },
          { status: 400 },
        );
      }),
    );

    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    await fillStep1(user);
    await fillStep2(user);

    await user.click(screen.getByRole("button", { name: /Criar ação/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Dê um nome para a sua ação" }),
      ).toBeInTheDocument();
    });
  });

  it.each([0, 500])(
    "displays the connection error for status %i",
    async (status) => {
      server.use(
        http.post("*/activities", () => {
          return status === 0
            ? HttpResponse.error()
            : new HttpResponse(null, { status });
        }),
      );

      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await fillStep1(user);
      await fillStep2(user);

      await user.click(screen.getByRole("button", { name: /Criar ação/i }));

      await waitFor(() => {
        expect(screen.getByRole("alert")).toHaveTextContent(
          "Não foi possível conectar ao servidor. Tente novamente.",
        );
      });
    },
  );

  it("keeps a title over the length limit on step 1 without creating the action", async () => {
    const onCreate = spyOnCreate();
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    await user.click(
      screen.getByPlaceholderText("Digite o título da sua ação"),
    );
    await user.paste("a".repeat(ACTIVITY_TITLE_MAX_LENGTH + 1));
    await user.type(getAreaField(), "Educação");
    await user.selectOptions(
      screen.getByLabelText("Tipo da ação"),
      "EXTENSION",
    );
    await user.click(screen.getByRole("button", { name: /Próximo/i }));

    expect(
      await screen.findByText("O título deve ter no máximo 150 caracteres."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Conte-nos onde e quando será" }),
    ).toBeNull();
    expect(onCreate).not.toHaveBeenCalled();
  });

  describe("area field", () => {
    function serveAreas(areas: string[]) {
      server.use(
        http.get(`${API}/activities/filters`, () =>
          HttpResponse.json({ areas }),
        ),
      );
    }

    async function createWithArea(user: UserEvent, area: string) {
      await fillStep1(user, area);
      await fillStep2(user);
      await user.click(screen.getByRole("button", { name: /Criar ação/i }));
    }

    it("suggests the areas returned by GET /activities/filters and nothing else", async () => {
      serveAreas(["Robótica Educacional", "Saúde", "Saude"]);

      render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await waitFor(() =>
        expect(areaSuggestions()).toEqual([
          "Robótica Educacional",
          "Saúde",
          "Saude",
        ]),
      );
    });

    it("creates the action with an area that is not among the suggestions", async () => {
      serveAreas(["Educação", "Saúde"]);
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await createWithArea(user, "Astronomia Amadora");

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({ area: "Astronomia Amadora" }),
        ),
      );
      expect(await screen.findByText("Ação criada.")).toBeInTheDocument();
    });

    it("sends a chosen suggestion exactly as suggested", async () => {
      serveAreas(["Saúde da Família", "Meio Ambiente"]);
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await waitFor(() => expect(areaSuggestions()).toHaveLength(2));
      const [suggestion] = areaSuggestions();

      await createWithArea(user, suggestion);

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({ area: "Saúde da Família" }),
        ),
      );
    });

    it("trims the spaces around the area before sending it", async () => {
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await createWithArea(user, "  Astronomia Amadora  ");

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({ area: "Astronomia Amadora" }),
        ),
      );
    });

    it("rejects an area made only of spaces", async () => {
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await user.type(
        screen.getByPlaceholderText("Digite o título da sua ação"),
        "Mutirão de Saúde",
      );
      await user.type(getAreaField(), "   ");
      await user.selectOptions(
        screen.getByLabelText("Tipo da ação"),
        "EXTENSION",
      );
      await user.click(screen.getByRole("button", { name: /Próximo/i }));

      expect(
        await screen.findByText("Informe uma área de atuação válida."),
      ).toBeInTheDocument();
      expect(onCreate).not.toHaveBeenCalled();
    });

    it("still creates the action when the suggestions fail to load", async () => {
      server.use(
        http.get(`${API}/activities/filters`, () =>
          HttpResponse.json(
            { message: "Internal server error." },
            { status: 500 },
          ),
        ),
      );
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await createWithArea(user, "Astronomia Amadora");

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({ area: "Astronomia Amadora" }),
        ),
      );
      expect(await screen.findByText("Ação criada.")).toBeInTheDocument();
    });
  });

  describe("description field", () => {
    async function submitStep1WithDescription(
      user: UserEvent,
      description: string,
    ) {
      await user.type(
        screen.getByPlaceholderText("Digite o título da sua ação"),
        "Mutirão de Saúde",
      );
      if (description) {
        await user.type(
          screen.getByLabelText("Descrição completa"),
          description,
        );
      }
      await user.type(getAreaField(), "Educação");
      await user.selectOptions(
        screen.getByLabelText("Tipo da ação"),
        "EXTENSION",
      );
      await user.click(screen.getByRole("button", { name: /Próximo/i }));
    }

    function step2Heading() {
      return screen.queryByRole("heading", {
        name: "Conte-nos onde e quando será",
      });
    }

    it("keeps an empty description on step 1 and says it is required", async () => {
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await submitStep1WithDescription(user, "");

      expect(
        await screen.findByText("A descrição é obrigatória"),
      ).toBeInTheDocument();
      expect(step2Heading()).toBeNull();
    });

    it("keeps a description shorter than 10 characters on step 1", async () => {
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await submitStep1WithDescription(user, "123456789");

      expect(
        await screen.findByText("A descrição deve ter no mínimo 10 caracteres"),
      ).toBeInTheDocument();
      expect(step2Heading()).toBeNull();
    });

    it("advances with a description of exactly 10 characters", async () => {
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await submitStep1WithDescription(user, "1234567890");

      expect(
        await screen.findByRole("heading", {
          name: "Conte-nos onde e quando será",
        }),
      ).toBeInTheDocument();
    });

    it("sends the typed description without the spaces around it", async () => {
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await submitStep1WithDescription(user, "  Oficina de leitura  ");
      await screen.findByRole("heading", {
        name: "Conte-nos onde e quando será",
      });
      await fillStep2(user);
      await user.click(screen.getByRole("button", { name: /Criar ação/i }));

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({ description: "Oficina de leitura" }),
        ),
      );
    });
  });

  // A browser runs the click's default action after React has already
  // rendered step 2, so a reused button would submit the form on arrival.
  // jsdom does not reproduce that ordering, hence the check on the element.
  it("does not reuse the next button as the submit button", async () => {
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );
    const next = screen.getByRole("button", { name: /Próximo/i });

    await fillStep1(user);

    expect(next).not.toBeInTheDocument();
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it("shows the step indicator at the top of the modal", async () => {
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    expect(
      screen.getByText("Passo 1 de 2 · Identificação"),
    ).toBeInTheDocument();

    await fillStep1(user);

    expect(screen.getByText("Passo 2 de 2 · Logística")).toBeInTheDocument();
  });

  it("labels the fields the same way as the edit form", async () => {
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    expect(screen.getByLabelText("Tipo da ação")).toBeInTheDocument();

    await fillStep1(user);

    for (const label of [
      "Número de vagas",
      "Data de início",
      "Data de encerramento",
      "Horário de início",
      "Horário de encerramento",
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it("shows the link field only for online and hybrid actions", async () => {
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    await fillStep1(user);
    const format = screen.getByLabelText("Formato da ação");

    await user.selectOptions(format, "IN_PERSON");
    expect(screen.queryByLabelText(/link/i)).not.toBeInTheDocument();

    await user.selectOptions(format, "ONLINE");
    expect(screen.getByLabelText("Link para o evento")).toBeInTheDocument();

    await user.selectOptions(format, "HYBRID");
    expect(screen.getByLabelText("Link para o evento")).toBeInTheDocument();
  });

  it.each([
    ["Horário de início", "8:3"],
    ["Horário de início", "25:70"],
    ["Horário de encerramento", "8:3"],
    ["Horário de encerramento", "25:70"],
  ])("blocks %s %s without sending the request", async (label, value) => {
    const onCreate = vi.fn();
    server.use(
      http.post("*/activities", async ({ request }) => {
        onCreate(await request.json());
        return HttpResponse.json({ id: "nova-acao" }, { status: 201 });
      }),
    );

    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    await fillStep1(user);
    await fillStep2(user);

    const field = screen.getByLabelText(label);
    await user.clear(field);
    await user.type(field, value);
    await user.click(screen.getByRole("button", { name: /Criar ação/i }));

    expect(
      await screen.findByText("Informe um horário válido (hh:mm)."),
    ).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  describe("link field", () => {
    it.each([
      ["meet.google.com/abc-defg-hij", "https://meet.google.com/abc-defg-hij"],
      ["www.exemplo.com", "https://www.exemplo.com"],
      ["http://exemplo.com", "http://exemplo.com"],
    ])("sends %j as %j", async (typed, sent) => {
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await fillStep1(user);
      await fillStep2(user, typed);
      await user.click(screen.getByRole("button", { name: /Criar ação/i }));

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({ url: sent }),
        ),
      );
    });

    it("shows the link with https:// once the field loses focus", async () => {
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await fillStep1(user);
      await user.selectOptions(screen.getAllByRole("combobox")[1], "ONLINE");
      await user.type(getUrlField(), "meet.google.com/abc");
      await user.tab();

      expect(getUrlField()).toHaveValue("https://meet.google.com/abc");
    });

    it.each(["javascript:alert(1)", "ftp://x", "nao-e-um-link"])(
      "blocks %j without creating the action",
      async (typed) => {
        const onCreate = spyOnCreate();
        const { user } = render(
          <ActionRegister
            isOpen={true}
            onClose={vi.fn()}
            onSuccess={vi.fn()}
          />,
        );

        await fillStep1(user);
        await fillStep2(user, typed);
        await user.click(screen.getByRole("button", { name: /Criar ação/i }));

        expect(
          await screen.findByText(
            "Informe um link válido, como https://meet.google.com/abc-defg-hij.",
          ),
        ).toBeInTheDocument();
        expect(onCreate).not.toHaveBeenCalled();
      },
    );
  });

  it("disables days before the start date in the end-date calendar", async () => {
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    await fillStep1(user);

    fireEvent.change(screen.getByLabelText("Data de início"), {
      target: { value: "15/03/2099" },
    });

    await user.click(
      screen.getByRole("button", {
        name: "Abrir calendário: Data de encerramento",
      }),
    );

    expect(
      screen.getByRole("button", { name: /(^|\s)14 de março/ }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /(^|\s)15 de março/ }),
    ).toBeEnabled();
  });

  it("closes the modal from the header close button when untouched", async () => {
    const onCloseMock = vi.fn();
    const { user } = render(
      <ActionRegister
        isOpen={true}
        onClose={onCloseMock}
        onSuccess={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Fechar" }));

    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it("creates an in-person action with address fields", async () => {
    const onCreate = spyOnCreate();
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    await fillStep1(user);
    const selects = screen.getAllByRole("combobox");
    await user.selectOptions(selects[0], "ARAPIRACA");
    await user.selectOptions(selects[1], "IN_PERSON");

    const numberInputs = screen.getAllByRole("spinbutton");
    await user.type(numberInputs[0], "4");
    await user.type(numberInputs[1], "30");

    fireEvent.change(screen.getByLabelText("Data de início"), {
      target: { value: futureDateDisplay() },
    });
    fireEvent.change(screen.getByLabelText("Data de encerramento"), {
      target: { value: futureDateDisplay() },
    });

    await user.type(screen.getByLabelText("Logradouro"), "Rua Dois, 100");
    await user.type(screen.getByLabelText("Bairro"), "Centro");
    await user.type(screen.getByLabelText("CEP"), "57300-000");
    await chooseStateAndCity(user, "AL", "Arapiraca");

    await user.click(screen.getByRole("button", { name: /Criar ação/i }));

    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          format: "IN_PERSON",
          address: {
            addressLine: "Rua Dois, 100",
            district: "Centro",
            zipCode: "57300000",
            city: "Arapiraca",
            state: "AL",
          },
        }),
      ),
    );
  });

  it("creates a hybrid action with both link and address fields", async () => {
    const onCreate = spyOnCreate();
    const { user } = render(
      <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    await fillStep1(user);
    const selects = screen.getAllByRole("combobox");
    await user.selectOptions(selects[0], "ARAPIRACA");
    await user.selectOptions(selects[1], "HYBRID");

    const numberInputs = screen.getAllByRole("spinbutton");
    await user.type(numberInputs[0], "4");
    await user.type(numberInputs[1], "30");

    fireEvent.change(screen.getByLabelText("Data de início"), {
      target: { value: futureDateDisplay() },
    });
    fireEvent.change(screen.getByLabelText("Data de encerramento"), {
      target: { value: futureDateDisplay() },
    });

    await user.type(
      screen.getByLabelText("Link para o evento"),
      "https://meet.google.com/hibrido",
    );
    await user.type(screen.getByLabelText("Logradouro"), "Av. Central");
    await user.type(screen.getByLabelText("Bairro"), "Bom Sucesso");
    await user.type(screen.getByLabelText("CEP"), "57309-005");
    await chooseStateAndCity(user, "AL", "Arapiraca");

    await user.click(screen.getByRole("button", { name: /Criar ação/i }));

    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          format: "HYBRID",
          url: "https://meet.google.com/hibrido",
          address: {
            addressLine: "Av. Central",
            district: "Bom Sucesso",
            zipCode: "57309005",
            city: "Arapiraca",
            state: "AL",
          },
        }),
      ),
    );
  });

  describe("address validation", () => {
    async function goToInPersonStep(
      user: UserEvent,
      format: "IN_PERSON" | "HYBRID" = "IN_PERSON",
    ) {
      await fillStep1(user);
      await user.selectOptions(
        screen.getByLabelText("Formato da ação"),
        format,
      );

      const numberInputs = screen.getAllByRole("spinbutton");
      await user.type(numberInputs[0], "4");
      await user.type(numberInputs[1], "30");
      fireEvent.change(screen.getByLabelText("Data de início"), {
        target: { value: futureDateDisplay() },
      });
      fireEvent.change(screen.getByLabelText("Data de encerramento"), {
        target: { value: futureDateDisplay() },
      });

      if (format === "HYBRID") {
        await user.type(
          screen.getByLabelText("Link para o evento"),
          "https://meet.google.com/hibrido",
        );
      }
    }

    async function submitWith(
      user: UserEvent,
      {
        addressLine = "Rua Dois, 100",
        district = "Centro",
        zipCode = "57300-000",
        state = "AL",
        city = "Arapiraca",
      }: Partial<Record<string, string>> = {},
    ) {
      await user.type(screen.getByLabelText("Logradouro"), addressLine);
      await user.type(screen.getByLabelText("Bairro"), district);
      await user.type(screen.getByLabelText("CEP"), zipCode);
      if (state) await chooseStateAndCity(user, state, city);

      await user.click(screen.getByRole("button", { name: /Criar ação/i }));
    }

    function renderForm() {
      return render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );
    }

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it.each(["IN_PERSON", "HYBRID"] as const)(
      "blocks a %s action without a state, without calling the API",
      async (format) => {
        const onCreate = spyOnCreate();
        const { user } = renderForm();

        await goToInPersonStep(user, format);
        await submitWith(user, { state: "" });

        expect(
          await screen.findByText("Informe uma UF válida (ex.: AL)."),
        ).toBeInTheDocument();
        expect(onCreate).not.toHaveBeenCalled();
      },
    );

    it.each([
      ["addressLine", "Informe o logradouro."],
      ["district", "Informe o bairro."],
      ["city", "Informe a cidade."],
    ] as const)("blocks a %s made only of spaces", async (field, message) => {
      const onCreate = spyOnCreate();
      const { user } = renderForm();

      await goToInPersonStep(user);
      await submitWith(user, { [field]: "   " });

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(onCreate).not.toHaveBeenCalled();
    });

    it("lists the 27 states and only the cities of the chosen one", async () => {
      const { user } = renderForm();

      await goToInPersonStep(user);

      // The first option is the "Selecione o estado" placeholder.
      expect(
        within(screen.getByLabelText("Estado")).getAllByRole("option"),
      ).toHaveLength(28);

      await user.selectOptions(screen.getByLabelText("Estado"), "AL");
      await waitForCities();

      expect(citySuggestions()).toContain("Arapiraca");
      expect(citySuggestions()).toContain("Maceió");
      expect(citySuggestions()).not.toContain("Recife");
    });

    it("keeps the city disabled until a state is chosen and clears it on a state change", async () => {
      const { user } = renderForm();

      await goToInPersonStep(user);
      expect(screen.getByLabelText("Cidade")).toBeDisabled();

      await chooseStateAndCity(user, "AL", "Arapiraca");
      expect(screen.getByLabelText("Cidade")).toHaveValue("Arapiraca");

      await user.selectOptions(screen.getByLabelText("Estado"), "PE");
      expect(screen.getByLabelText("Cidade")).toHaveValue("");
      await waitForCities();
      expect(citySuggestions()).toContain("Recife");
    });

    it("sends the IBGE spelling of a city typed without accents", async () => {
      const onCreate = spyOnCreate();
      const { user } = renderForm();

      await goToInPersonStep(user);
      await submitWith(user, { city: "maceio" });

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            address: expect.objectContaining({ city: "Maceió", state: "AL" }),
          }),
        ),
      );
    });

    it("accepts a city typed without accents when Enter submits the form", async () => {
      const onCreate = spyOnCreate();
      const { user } = renderForm();

      await goToInPersonStep(user);
      await user.type(screen.getByLabelText("Logradouro"), "Rua Dois, 100");
      await user.type(screen.getByLabelText("Bairro"), "Centro");
      await user.type(screen.getByLabelText("CEP"), "57300-000");
      await chooseStateAndCity(user, "AL", "maceio{Enter}");

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            address: expect.objectContaining({ city: "Maceió" }),
          }),
        ),
      );
    });

    it("drops the city error once a state change clears the city", async () => {
      const { user } = renderForm();

      await goToInPersonStep(user);
      await submitWith(user, { city: "Recife" });
      expect(
        await screen.findByText("Escolha uma cidade da lista."),
      ).toBeInTheDocument();

      await user.selectOptions(screen.getByLabelText("Estado"), "PE");

      expect(
        screen.queryByText("Escolha uma cidade da lista."),
      ).not.toBeInTheDocument();
    });

    it("blocks a city of another state without calling the API", async () => {
      const onCreate = spyOnCreate();
      const { user } = renderForm();

      await goToInPersonStep(user);
      await submitWith(user, { city: "Recife" });

      expect(
        await screen.findByText("Escolha uma cidade da lista."),
      ).toBeInTheDocument();
      expect(onCreate).not.toHaveBeenCalled();
    });

    it("does not create an in-person action while the cities fail to load, and loads them on retry", async () => {
      vi.spyOn(municipalities, "loadMunicipalities").mockRejectedValueOnce(
        new Error("chunk failed"),
      );
      const onCreate = spyOnCreate();
      const { user } = renderForm();

      await goToInPersonStep(user);
      await user.selectOptions(screen.getByLabelText("Estado"), "AL");

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(
        "Não foi possível carregar as cidades deste estado.",
      );
      expect(screen.getByLabelText("Cidade")).toBeDisabled();

      // The city cannot be typed while it is disabled, so the empty city is
      // what blocks the action here.
      await submitWith(user, { state: "" });
      expect(await screen.findByText("Informe a cidade.")).toBeInTheDocument();
      expect(onCreate).not.toHaveBeenCalled();

      await user.click(
        within(alert).getByRole("button", { name: "Tentar de novo" }),
      );
      await waitForCities();
      expect(citySuggestions()).toContain("Arapiraca");
    });

    it("creates an online action while the cities fail to load", async () => {
      vi.spyOn(municipalities, "loadMunicipalities").mockRejectedValue(
        new Error("chunk failed"),
      );
      const onCreate = spyOnCreate();
      const { user } = renderForm();

      await fillStep1(user);
      await fillStep2(user);
      await user.click(screen.getByRole("button", { name: /Criar ação/i }));

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({ format: "ONLINE" }),
        ),
      );
    });
  });

  describe("switching the format", () => {
    it.each(["IN_PERSON", "HYBRID"])(
      "creates an online action after %s was chosen, without the address",
      async (previousFormat) => {
        const onCreate = spyOnCreate();
        const { user } = render(
          <ActionRegister
            isOpen={true}
            onClose={vi.fn()}
            onSuccess={vi.fn()}
          />,
        );

        await fillStep1(user);
        await user.selectOptions(
          screen.getByLabelText("Formato da ação"),
          previousFormat,
        );
        expect(screen.getByLabelText("Logradouro")).toBeInTheDocument();

        await fillStep2(user);
        await user.click(screen.getByRole("button", { name: /Criar ação/i }));

        await waitFor(() =>
          expect(onCreate).toHaveBeenCalledWith(
            expect.objectContaining({ format: "ONLINE" }),
          ),
        );
        expect(onCreate.mock.calls[0][0]).not.toHaveProperty("address");
      },
    );

    it("keeps a partial address when going back to in-person and still requires the rest", async () => {
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await fillStep1(user);
      await fillStep2(user);
      await user.selectOptions(
        screen.getByLabelText("Formato da ação"),
        "IN_PERSON",
      );
      await user.type(screen.getByLabelText("Logradouro"), "Rua Dois, 100");
      await user.type(screen.getByLabelText("Bairro"), "Centro");

      await user.selectOptions(
        screen.getByLabelText("Formato da ação"),
        "ONLINE",
      );
      expect(screen.queryByLabelText("Logradouro")).not.toBeInTheDocument();
      await user.selectOptions(
        screen.getByLabelText("Formato da ação"),
        "IN_PERSON",
      );

      expect(screen.getByLabelText("Logradouro")).toHaveValue("Rua Dois, 100");
      expect(screen.getByLabelText("Bairro")).toHaveValue("Centro");

      await user.click(screen.getByRole("button", { name: /Criar ação/i }));

      expect(
        await screen.findByText("O CEP deve ter 8 dígitos."),
      ).toBeInTheDocument();
      expect(screen.getByText("Informe a cidade.")).toBeInTheDocument();
      expect(
        screen.getByText("Informe uma UF válida (ex.: AL)."),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Informe o logradouro."),
      ).not.toBeInTheDocument();
      expect(onCreate).not.toHaveBeenCalled();
    });
  });

  describe("workload duration validation", () => {
    it("blocks workload above the action duration and shows the hour limit", async () => {
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await fillStep1(user);
      await fillStep2(user);

      const endTime = screen.getByLabelText("Horário de encerramento");
      await user.clear(endTime);
      await user.type(endTime, "12:00");

      const workload = screen.getByLabelText("Carga horária total");
      await user.clear(workload);
      await user.type(workload, "5");

      await user.click(screen.getByRole("button", { name: /Criar ação/i }));

      expect(
        await screen.findByText(
          "A carga horária não pode passar da duração da ação (4 h).",
        ),
      ).toBeInTheDocument();
      expect(onCreate).not.toHaveBeenCalled();
    });

    it("accepts workload equal to the exact duration", async () => {
      const onCreate = spyOnCreate();
      const { user } = render(
        <ActionRegister isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />,
      );

      await fillStep1(user);
      await fillStep2(user);

      const endTime = screen.getByLabelText("Horário de encerramento");
      await user.clear(endTime);
      await user.type(endTime, "12:00");

      const workload = screen.getByLabelText("Carga horária total");
      await user.clear(workload);
      await user.type(workload, "4");

      await user.click(screen.getByRole("button", { name: /Criar ação/i }));

      await waitFor(() =>
        expect(onCreate).toHaveBeenCalledWith(
          expect.objectContaining({ workloadHours: 4 }),
        ),
      );
    });
  });
});
