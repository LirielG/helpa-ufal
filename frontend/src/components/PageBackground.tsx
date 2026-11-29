import type { ReactNode } from "react";
import bgDashboard from "@/assets/bg.svg";

const BACKGROUND_STYLE = {
  backgroundImage: `url(${bgDashboard})`,
  backgroundPosition: "top center",
  backgroundRepeat: "no-repeat",
  backgroundSize: "cover",
};

interface PageBackgroundProps {
  className?: string;
  children: ReactNode;
}

/** The illustrated background shared by the signed-in content pages. */
export function PageBackground({ className, children }: PageBackgroundProps) {
  return (
    <div className={className} style={BACKGROUND_STYLE}>
      {children}
    </div>
  );
}
