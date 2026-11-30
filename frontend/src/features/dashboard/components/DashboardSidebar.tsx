import { Link, useLocation, useNavigate } from "react-router";
import type { MouseEvent } from "react";
import {
  Clock,
  Home,
  HeartHandshake,
  ChevronDown,
  ChevronRight,
  IdCard,
  BadgeCheck,
  AlertTriangle,
  HelpCircle,
  LogOut,
  X,
} from "lucide-react";
import { useAuth } from "../../../hooks/useAuth";
import { usePersistedFlag } from "../../../hooks/usePersistedFlag";
import { getInitials } from "../../../utils/helpers";
import type { UserProfile } from "../../../types/profile";
import { DESKTOP_SIDEBAR_ID, SIDEBAR_LABELS } from "../constants";

export type ActionSubTab = "enrolled" | "completed" | "managed";

interface DashboardSidebarProps {
  isOpenMobile?: boolean;
  /** Hides the desktop sidebar entirely; the mobile drawer is unaffected. */
  collapsedDesktop?: boolean;
  onCloseMobile?: () => void;
  profile?: UserProfile | null;
  profileError?: boolean;
  onRetryProfile?: () => void;
}

// A click with a modifier key or a non-primary button opens the link in
// another tab; the current tab stays where it was, drawer included.
function isPlainLeftClick(event: MouseEvent) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

const ACTION_SUB_ITEMS: Array<{ id: ActionSubTab; label: string }> = [
  { id: "enrolled", label: SIDEBAR_LABELS.enrolledActivities },
  { id: "completed", label: SIDEBAR_LABELS.completedActivities },
  { id: "managed", label: SIDEBAR_LABELS.managedActivities },
];

export function DashboardSidebar({
  isOpenMobile = false,
  collapsedDesktop = false,
  onCloseMobile,
  profile = null,
  profileError = false,
  onRetryProfile,
}: DashboardSidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  // Shared by the desktop sidebar and the mobile drawer: same submenu.
  const [actionsCollapsed, setActionsCollapsed] = usePersistedFlag(
    "helpa.sidebarActionsCollapsed",
    false,
  );
  const actionsExpanded = !actionsCollapsed;

  const fullName = user?.fullName || profile?.fullName || "Usuário";
  const email = user?.email || profile?.email || "";
  const initials = getInitials(fullName) || "U";
  const course = profile?.course?.trim() || null;
  const totalWorkloadHours = profile?.totalWorkloadHours;

  const searchParams = new URLSearchParams(location.search);
  const filterParam = searchParams.get("filter");

  const isMyActivities = location.pathname === "/my-activities";

  const activeSubTab: ActionSubTab | null = isMyActivities
    ? filterParam === "completed" || filterParam === "managed"
      ? filterParam
      : "enrolled"
    : null;

  const isHomeActive = location.pathname === "/dashboard";

  const isPersonalDataActive = location.pathname === "/profile";

  const isCertificatesActive = location.pathname === "/my-certificates";

  const isModerationActive = location.pathname === "/moderation";

  const isHelpActive = location.pathname === "/how-it-works";

  const closeDrawerOnPlainClick = (event: MouseEvent) => {
    if (isPlainLeftClick(event)) onCloseMobile?.();
  };

  const handleLogout = async () => {
    onCloseMobile?.();
    await logout();
    navigate("/login");
  };

  const activeMainItemClass = "bg-primary text-white font-medium shadow-xs";
  const inactiveMainItemClass = "text-[#44474E] hover:bg-gray-100 font-medium";

  const hoursLabel =
    totalWorkloadHours === 1 ? "1 hora" : `${totalWorkloadHours} horas`;

  const renderSidebarBody = (isMobileDrawer: boolean) => (
    <div
      className={`w-[260px] sm:w-[280px] lg:w-[300px] xl:w-[340px] max-w-[82vw] shrink-0 bg-white shadow-[0px_25px_50px_-12px_rgba(0,0,0,0.25)] flex flex-col justify-between select-none z-20 ${
        isMobileDrawer
          ? "h-dvh max-h-dvh overflow-y-auto overscroll-contain"
          : ""
      }`}
    >
      {/* On desktop only the upper block scrolls, so Ajuda and Sair stay on
          screen even when the expanded Ações submenu doesn't fit. */}
      <div
        className={`flex flex-col ${
          isMobileDrawer
            ? ""
            : "flex-1 min-h-0 overflow-y-auto overscroll-contain"
        }`}
      >
        <div className="bg-[#F2F4F6] p-4 sm:p-5 lg:p-6 flex flex-col gap-3 lg:gap-4">
          <div className="flex items-center justify-between gap-2.5 pt-0.5 lg:pt-1">
            <Link
              to="/profile"
              aria-label="Abrir meu perfil"
              onClick={closeDrawerOnPlainClick}
              className="group flex items-center gap-3 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A]"
            >
              <div className="size-11 sm:size-12 lg:size-[57px] rounded-full bg-[#002147] text-white border border-[#1D4ED8]/20 flex items-center justify-center text-sm sm:text-base lg:text-lg font-bold shrink-0 overflow-hidden">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm sm:text-[15px] lg:text-base leading-5 font-bold text-[#000A1E] truncate group-hover:underline">
                  {fullName}
                </h3>
                <p className="text-[11px] sm:text-xs leading-[17px] text-[#44474E] truncate">
                  {email}
                </p>
              </div>
            </Link>

            {isMobileDrawer && onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="lg:hidden p-1.5 text-[#44474E] hover:bg-gray-200/70 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A]"
                aria-label="Fechar menu lateral"
              >
                <X className="size-5" />
              </button>
            )}
          </div>

          {course && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 lg:py-1.5 rounded-[8px] text-[11px] lg:text-xs leading-[15px] font-semibold bg-[#61B1EF]/30 text-[#000C16]">
                {course}
              </span>
            </div>
          )}

          {totalWorkloadHours !== undefined && totalWorkloadHours !== null && (
            <div className="bg-[#AEC7F6]/20 rounded-xl p-2.5 sm:p-3 lg:p-3.5 flex items-center gap-2.5 lg:gap-3">
              <div className="size-8 lg:size-9 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
                <Clock className="size-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] lg:text-xs leading-[16px] font-medium text-[#44474E]">
                  {SIDEBAR_LABELS.totalContributed}
                </span>
                <span className="text-lg sm:text-xl lg:text-2xl leading-6 lg:leading-[34px] font-bold tracking-[-0.6px] text-[#000A1E]">
                  {hoursLabel}
                </span>
              </div>
            </div>
          )}

          {profileError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 p-3 flex flex-col gap-2"
            >
              <span className="text-xs text-[#BA1A1A] font-medium">
                {SIDEBAR_LABELS.profileError}
              </span>
              {onRetryProfile && (
                <button
                  type="button"
                  onClick={onRetryProfile}
                  className="self-start text-xs font-semibold text-[#00579A] hover:underline cursor-pointer"
                >
                  {SIDEBAR_LABELS.retry}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="p-3 sm:p-3.5 lg:p-4 flex flex-col gap-1">
          <div className="px-3 pt-1 lg:pt-2 pb-1">
            <span className="text-[11px] lg:text-xs leading-[17px] font-bold tracking-[0.6px] uppercase text-[#44474E]">
              {SIDEBAR_LABELS.mainNav}
            </span>
          </div>

          <nav aria-label="Navegação principal" className="flex flex-col gap-1">
            <Link
              to="/dashboard"
              onClick={closeDrawerOnPlainClick}
              aria-current={isHomeActive ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-lg text-[13px] lg:text-sm leading-[17px] tracking-[0.5px] lg:tracking-[0.7px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] ${
                isHomeActive ? activeMainItemClass : inactiveMainItemClass
              }`}
            >
              <Home className="size-4 lg:size-[19px] shrink-0" />
              <span>{SIDEBAR_LABELS.home}</span>
            </Link>

            <div className="flex flex-col">
              <button
                type="button"
                onClick={() => setActionsCollapsed((collapsed) => !collapsed)}
                aria-expanded={actionsExpanded}
                className={`w-full flex items-center justify-between px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-lg text-[13px] lg:text-sm leading-[17px] tracking-[0.5px] lg:tracking-[0.7px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] ${
                  isMyActivities ? activeMainItemClass : inactiveMainItemClass
                }`}
              >
                <span className="flex items-center gap-3">
                  <HeartHandshake className="size-4 lg:size-[19px] shrink-0" />
                  <span>{SIDEBAR_LABELS.actions}</span>
                </span>
                {actionsExpanded ? (
                  <ChevronDown className="size-4 shrink-0" />
                ) : (
                  <ChevronRight className="size-4 shrink-0" />
                )}
              </button>

              {actionsExpanded && (
                <div className="py-1">
                  <div className="relative bg-[#F2F4F6]/40 rounded-lg py-1.5 lg:py-2 pl-3.5 lg:pl-4 pr-1 flex flex-col gap-0.5 lg:gap-1">
                    <div
                      aria-hidden="true"
                      className="absolute left-2.5 lg:left-3 top-2 bottom-2 w-0.5 bg-[#00579A]/80 rounded-full"
                    />

                    {ACTION_SUB_ITEMS.map((subItem) => {
                      const isSubActive = activeSubTab === subItem.id;

                      return (
                        // Switching lists inside /my-activities replaces the
                        // entry, so Back leaves the page instead of walking
                        // through every filter clicked.
                        <Link
                          key={subItem.id}
                          to={`/my-activities?filter=${subItem.id}`}
                          replace={isMyActivities}
                          onClick={closeDrawerOnPlainClick}
                          aria-current={isSubActive ? "page" : undefined}
                          className={`block w-full text-left px-2.5 lg:px-3 py-1.5 lg:py-2 rounded-md text-xs lg:text-sm leading-[17px] tracking-[0.5px] lg:tracking-[0.7px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] ${
                            isSubActive
                              ? "bg-[#00579A]/35 text-white font-semibold"
                              : "text-[#44474E] font-medium hover:bg-gray-200/50"
                          }`}
                        >
                          {subItem.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/profile"
              onClick={closeDrawerOnPlainClick}
              aria-current={isPersonalDataActive ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-lg text-[13px] lg:text-sm leading-[17px] tracking-[0.5px] lg:tracking-[0.7px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] ${
                isPersonalDataActive
                  ? activeMainItemClass
                  : inactiveMainItemClass
              }`}
            >
              <IdCard className="size-4 lg:size-[18px] shrink-0" />
              <span>{SIDEBAR_LABELS.personalData}</span>
            </Link>

            <Link
              to="/my-certificates"
              onClick={closeDrawerOnPlainClick}
              aria-current={isCertificatesActive ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-lg text-[13px] lg:text-sm leading-[17px] tracking-[0.5px] lg:tracking-[0.7px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] ${
                isCertificatesActive
                  ? activeMainItemClass
                  : inactiveMainItemClass
              }`}
            >
              <BadgeCheck className="size-4 lg:size-5 shrink-0" />
              <span>{SIDEBAR_LABELS.certificates}</span>
            </Link>

            {user?.isManager && (
              <Link
                to="/moderation"
                onClick={closeDrawerOnPlainClick}
                aria-current={isModerationActive ? "page" : undefined}
                className={`w-full flex items-center gap-3 px-3.5 lg:px-4 py-2.5 lg:py-3 rounded-lg text-[13px] lg:text-sm leading-[17px] tracking-[0.5px] lg:tracking-[0.7px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] ${
                  isModerationActive
                    ? activeMainItemClass
                    : inactiveMainItemClass
                }`}
              >
                <AlertTriangle className="size-4 lg:size-5 text-[#C00F0C] shrink-0" />
                <span>{SIDEBAR_LABELS.reports}</span>
              </Link>
            )}
          </nav>
        </div>
      </div>

      <div className="p-3 sm:p-3.5 lg:p-4 bg-white border-t border-gray-100 flex flex-col gap-1 shrink-0">
        <Link
          to="/how-it-works"
          onClick={closeDrawerOnPlainClick}
          aria-current={isHelpActive ? "page" : undefined}
          className={`w-full flex items-center gap-3 px-3.5 lg:px-4 py-2 lg:py-2.5 rounded-lg text-[13px] lg:text-sm leading-[17px] tracking-[0.5px] lg:tracking-[0.7px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00579A] ${
            isHelpActive ? activeMainItemClass : inactiveMainItemClass
          }`}
        >
          <HelpCircle className="size-4 lg:size-[17px] shrink-0" />
          <span>{SIDEBAR_LABELS.help}</span>
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          aria-label="Sair"
          className="w-full flex items-center gap-3 px-3.5 lg:px-4 py-2 lg:py-2.5 rounded-lg text-[13px] lg:text-sm leading-[17px] tracking-[0.5px] lg:tracking-[0.7px] font-semibold text-[#BA1A1A] hover:bg-red-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BA1A1A]"
        >
          <LogOut className="size-3.5 lg:size-[15px] text-[#BA1A1A] shrink-0" />
          <span>{SIDEBAR_LABELS.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        id={DESKTOP_SIDEBAR_ID}
        aria-label="Menu lateral do usuário"
        // Kept mounted, so the header toggle's aria-controls always points
        // somewhere and the scroll survives collapsing. `hidden` wins over
        // lg:flex: Tailwind's preflight makes it display: none !important.
        hidden={collapsedDesktop}
        // Pinned below the header, which is h-20 from md up. A cap rather
        // than a fixed height, so a short page still fits with its footer.
        className="hidden lg:flex shrink-0 sticky top-20 max-h-[calc(100dvh-5rem)]"
      >
        {renderSidebarBody(false)}
      </aside>
      {isOpenMobile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu lateral do usuário"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-dvh max-h-dvh">
            {renderSidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
}
