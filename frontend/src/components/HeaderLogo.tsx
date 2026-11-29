import helpaBlueLogo from "@/assets/helpa-logo-blue-text.svg";

/** The logo every header shows, at one size across all screens. */
export function HeaderLogo() {
  return (
    <img
      src={helpaBlueLogo}
      alt="helpa"
      className="h-8 sm:h-9 md:h-10 w-auto"
    />
  );
}
