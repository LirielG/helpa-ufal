const RADIUS = {
  none: "rounded-none",
  md: "rounded",
  lg: "rounded-lg",
  xl: "rounded-xl",
  "2xl": "rounded-2xl",
  full: "rounded-full",
} as const;

interface SkeletonProps {
  /** Size and placement; the block has no size of its own. */
  className?: string;
  radius?: keyof typeof RADIUS;
}

/**
 * A pulsing placeholder block that screens compose into the shape of the
 * content they are loading. Hidden from screen readers: the screen announces
 * the loading through a status message instead.
 */
export function Skeleton({ className = "", radius = "md" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="skeleton"
      className={`animate-pulse bg-gray-200 ${RADIUS[radius]} ${className}`}
    />
  );
}
