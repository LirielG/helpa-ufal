import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { config } from "@/config";
import { useAuthStore } from "@/stores/authStore";
import {
  makeAction,
  makeActionDetail,
  makeCertificateValidation,
  makeEnrollment,
  makePage,
  makeModerationDecision,
  makeReportedActivity,
  makeSigaaActivity,
  makeUser,
  makeUserActivityItem,
} from "./factories";

/** Base URL every handler is built from. Exported so a test can override one. */
export const API = config.apiUrl;

/**
 * Happy-path handlers for every endpoint the app calls today, so a test that
 * merely renders a form needs no MSW knowledge at all.
 *
 * Override per test with `server.use(...)`; setup.ts restores these defaults
 * after each test via `server.resetHandlers()`.
 */
export const handlers = [
  http.post(`${API}/auth/login`, () => HttpResponse.json({ user: makeUser() })),

  http.post(`${API}/auth/register`, () =>
    HttpResponse.json(makeUser(), { status: 201 }),
  ),

  http.post(
    `${API}/auth/logout`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  http.post(
    `${API}/auth/forgot-password`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  http.post(
    `${API}/auth/forgot-password/verify`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  http.post(
    `${API}/auth/reset-password`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  http.post(
    `${API}/auth/verify-email`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  http.post(
    `${API}/auth/verify-email/resend`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  // `GET /users/me` answers for the session, so it echoes the user the test
  // signed in instead of minting a new one: the session check must not swap
  // the logged-in user mid-test.
  http.get(`${API}/users/me`, () => {
    const user = useAuthStore.getState().user ?? makeUser();

    return HttpResponse.json({
      ...user,
      registrationCode: "2026000001",
      course: "Ciência da Computação",
      cndb: null,
      totalWorkloadHours: 0,
    });
  }),

  http.get(`${API}/users/me/activities`, () =>
    HttpResponse.json({
      items: [makeUserActivityItem()],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    }),
  ),

  http.get(`${API}/activities`, () =>
    HttpResponse.json(makePage([makeAction()])),
  ),

  // Declared before /activities/:id so the literal path wins over the id.
  http.get(`${API}/activities/filters`, () =>
    HttpResponse.json({ areas: ["Educação", "Robótica", "Saúde"] }),
  ),

  http.get(`${API}/activities/:id`, ({ params }) =>
    HttpResponse.json(makeActionDetail({ id: String(params.id) })),
  ),

  // Declared before /sigaa-activities so the literal path wins over the list.
  http.get(`${API}/sigaa-activities/filters`, () =>
    HttpResponse.json({
      types: ["CURSO", "EVENTO"],
      departments: ["Instituto de Computação"],
    }),
  ),

  http.get(`${API}/sigaa-activities`, () =>
    HttpResponse.json(makePage([makeSigaaActivity()], { limit: 10 })),
  ),

  // Default happy-path handler for the enrollment list endpoint.
  // Tests that need error scenarios override this with server.use(...).
  http.get(`${API}/activities/:id/enrollments`, () =>
    HttpResponse.json({ ...makePage([makeEnrollment()]), totalPresent: 0 }),
  ),

  http.get(`${API}/certificate-validations/:validationCode`, () =>
    HttpResponse.json(makeCertificateValidation()),
  ),

  http.get(`${API}/reported-activities`, ({ request }) => {
    const decided =
      new URL(request.url).searchParams.get("status") === "decided";

    return HttpResponse.json(
      makePage([
        decided
          ? makeReportedActivity({
              openReports: [],
              decisions: [makeModerationDecision()],
            })
          : makeReportedActivity(),
      ]),
    );
  }),

  http.post(`${API}/activities/:activityId/moderation-decisions`, () =>
    HttpResponse.json(makeModerationDecision(), { status: 201 }),
  ),
];

export const server = setupServer(...handlers);

export { delay, http, HttpResponse };
