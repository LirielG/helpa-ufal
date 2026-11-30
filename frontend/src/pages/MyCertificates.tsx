import { ActionsList } from "../features/profile/components/ActionsList";
import { PageBackground } from "@/components/PageBackground";

export function MyCertificates() {
  return (
    <PageBackground className="w-full flex-1">
      <div className="page-container py-8">
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <ActionsList list="certified" />
        </div>
      </div>
    </PageBackground>
  );
}
