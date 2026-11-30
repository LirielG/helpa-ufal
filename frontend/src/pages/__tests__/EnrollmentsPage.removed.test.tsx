import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  API,
  http,
  HttpResponse,
  makeActionDetail,
  makeEnrollment,
  render,
  screen,
  server,
  waitFor,
  within,
} from "@/test";
import type { EnrollmentListItem } from "@/services/contracts/enrollment";

import { EnrollmentsPage } from "@/pages/EnrollmentsPage";

const REMOVED_MESSAGE = "Esta ação foi removida pela moderação.";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

// The modal only calls toast.error and toast.success, so the mock covers both.
vi.mock("react-toastify", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-toastify")>();
  return {
    ...actual,
    toast: { error: toastError, success: vi.fn() },
  };
});

/** The 410 the API answers for an activity moderation removed. */
function removedResponse() {
  return HttpResponse.json(
    { message: "Activity removed.", code: "ACTIVITY_REMOVED" },
    { status: 410 },
  );
}

function renderPage() {
  return render(<EnrollmentsPage />, {
    route: "/activity/act-1/enrollments",
    path: "/activity/:id/enrollments",
  });
}

function serveActivity() {
  const action = makeActionDetail({ id: "act-1", status: "COMPLETED" });
  server.use(
    http.get(`${API}/activities/:id`, () =>
      HttpResponse.json({
        ...action,
        details: { ...action.details!, workloadHours: 8 },
      }),
    ),
  );
}

function listResponse(items: EnrollmentListItem[]) {
  return HttpResponse.json({
    items,
    total: items.length,
    totalPages: 1,
    page: 1,
    limit: 20,
    totalPresent: 0,
  });
}

describe("EnrollmentsPage — removed activity", () => {
  beforeEach(() => {
    server.resetHandlers();
    toastError.mockClear();
  });

  it("explains the removal with a link back to the action and no retry", async () => {
    server.use(
      http.get(`${API}/activities/:id/enrollments`, () => removedResponse()),
    );

    renderPage();

    expect(await screen.findByText(REMOVED_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver ação" })).toHaveAttribute(
      "href",
      "/activity/act-1",
    );
    expect(
      screen.queryByRole("button", { name: "Tentar novamente" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Erro ao carregar os inscritos. Tente novamente."),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("closes the modal, toasts and drops into the removed state when homologation gets a 410", async () => {
    const enrollment = makeEnrollment({
      user: { fullName: "Maria Silva" },
      attendanceConfirmed: null,
    });
    let listCalls = 0;

    server.use(
      http.get(`${API}/activities/:id/enrollments`, () => {
        listCalls += 1;
        return listCalls === 1 ? listResponse([enrollment]) : removedResponse();
      }),
      http.put(`${API}/enrollments/:enrollmentId/attendance`, () =>
        removedResponse(),
      ),
    );
    serveActivity();

    const { user } = renderPage();

    await user.click(
      await screen.findByRole("button", {
        name: "Homologar presença de Maria Silva",
      }),
    );
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByLabelText("Falta"));
    await user.click(within(dialog).getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText(REMOVED_MESSAGE)).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith(REMOVED_MESSAGE);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver ação" })).toHaveAttribute(
      "href",
      "/activity/act-1",
    );
    expect(
      screen.queryByRole("button", { name: "Tentar novamente" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the retry for other load failures", async () => {
    server.use(
      http.get(`${API}/activities/:id/enrollments`, () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );

    renderPage();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Tentar novamente" }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(REMOVED_MESSAGE)).not.toBeInTheDocument();
  });
});
