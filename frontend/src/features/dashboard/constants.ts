import type {
  CampusLocation,
  ActivityFormat,
  ActivityType,
  ActivityStatus,
} from "@/services/contracts/activity";
import type { StatusFilterValue } from "./types";

/*** `area` is free text in the API and is rendered as-is on the action detail,
 * so the stored value is the label itself.
 */
export const ACTION_TYPE_LABELS: Record<ActivityType, string> = {
  EXTENSION: "Ação de extensão",
  COURSE: "Curso ou minicurso",
  EVENT: "Evento",
  LECTURE: "Palestra",
  OTHER: "Outro",
};

export const ACTION_FORMAT_LABELS: Record<ActivityFormat, string> = {
  IN_PERSON: "Presencial",
  ONLINE: "On-line",
  HYBRID: "Híbrido",
};

export const ACTION_CAMPUS_LABELS: Record<CampusLocation, string> = {
  MACEIO: "UFAL - Campus Maceió",
  ARAPIRACA: "UFAL - Campus Arapiraca",
  PALMEIRA: "UFAL - Campus Palmeira dos Índios",
  PENEDO: "UFAL - Campus Penedo",
  RIO_LARGO: "UFAL - Campus Rio Largo",
  DELMIRO_GOUVEIA: "UFAL - Campus Delmiro Gouveia",
  SANTANA_IPANEMA: "UFAL - Campus Santana do Ipanema",
};

export const ACTION_STATUS_LABELS: Record<ActivityStatus, string> = {
  OPEN: "Inscrições Abertas",
  IN_PROGRESS: "Em Andamento",
  COMPLETED: "Finalizada",
  CANCELLED: "Cancelada",
};

export const DEFAULT_STATUS_FILTER: StatusFilterValue = "OPEN";

export const ACTION_STATUS_OPTIONS: Array<{
  value: StatusFilterValue;
  label: string;
}> = [
  { value: "OPEN", label: "Inscrições abertas" },
  { value: "IN_PROGRESS", label: "Em andamento" },
  { value: "COMPLETED", label: "Concluídas" },
  { value: "CANCELLED", label: "Canceladas" },
  { value: "ALL", label: "Todas" },
];

const VALID_STATUS_FILTERS = new Set<string>(
  ACTION_STATUS_OPTIONS.map((option) => option.value),
);

export function isStatusFilterValue(
  value: string | null,
): value is StatusFilterValue {
  return value !== null && VALID_STATUS_FILTERS.has(value);
}

export const ACTION_TYPE_OPTIONS = (
  Object.keys(ACTION_TYPE_LABELS) as ActivityType[]
).map((value) => ({ value, label: ACTION_TYPE_LABELS[value] }));

export const ACTION_FORMAT_OPTIONS = (
  Object.keys(ACTION_FORMAT_LABELS) as ActivityFormat[]
).map((value) => ({ value, label: ACTION_FORMAT_LABELS[value] }));

export const ACTION_CAMPUS_OPTIONS = (
  Object.keys(ACTION_CAMPUS_LABELS) as CampusLocation[]
).map((value) => ({ value, label: ACTION_CAMPUS_LABELS[value] }));

export const FILTER_OPTIONS = {
  actionTypes: [
    { value: "all", label: "Todos os tipos" },
    ...ACTION_TYPE_OPTIONS,
  ],
  status: ACTION_STATUS_OPTIONS,
};

export const HEADER_NAV_ITEMS = [
  { id: "sobre", label: "Sobre o Projeto", path: "/" },
  { id: "como-funciona", label: "Como Funciona", path: "/how-it-works" },
  { id: "validar", label: "Validar certificado", path: "/validate" },
  { id: "acoes", label: "Ações", path: "/dashboard" },
] as const;

/** Lets the header toggle name, with aria-controls, the region it collapses. */
export const DESKTOP_SIDEBAR_ID = "dashboard-sidebar";

export const HEADER_LABELS = {
  homeAriaLabel: "Ir para a página inicial do Helpa",
  openProfileAriaLabel: "Abrir perfil",
  openSidebarAriaLabel: "Abrir menu lateral",
  collapseSidebarAriaLabel: "Recolher menu lateral",
  login: "Entrar",
  register: "Cadastrar-se",
} as const;

export const SIDEBAR_LABELS = {
  totalContributed: "Total contribuído",
  mainNav: "NAVEGAÇÃO PRINCIPAL",
  home: "Home",
  actions: "Ações",
  enrolledActivities: "Atividades Inscritas",
  completedActivities: "Atividades Concluídas",
  managedActivities: "Atividades Gerenciadas",
  personalData: "Dados Pessoais",
  certificates: "Meus certificados",
  reports: "Denúncias",
  help: "Ajuda",
  logout: "Sair da conta",
  retry: "Tentar novamente",
  profileError: "Não foi possível carregar os dados do perfil.",
} as const;
