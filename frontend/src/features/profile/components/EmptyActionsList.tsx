import { EMPTY_STATE_CONFIGS } from "../constants";
import { Button } from "@/components/Button";
import type { UserActivityList } from "../types";

interface EmptyActionsListProps {
  subTab: UserActivityList;
  onNavigate: (route: string) => void;
  onOpenRegisterModal: () => void;
}

export function EmptyActionsList({
  subTab,
  onNavigate,
  onOpenRegisterModal,
}: EmptyActionsListProps) {
  const config = EMPTY_STATE_CONFIGS[subTab];

  const handleClick = () => {
    if (config.actionType === "navigate" && config.targetRoute) {
      onNavigate(config.targetRoute);
    } else if (config.actionType === "register_modal") {
      onOpenRegisterModal();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4 rounded-lg bg-gray-50 border border-dashed border-gray-200 space-y-4">
      <p className="text-gray-600 text-sm md:text-base max-w-md">
        {config.text}
      </p>
      <Button type="button" variant="primary" size="sm" onClick={handleClick}>
        {config.buttonLabel}
      </Button>
    </div>
  );
}
