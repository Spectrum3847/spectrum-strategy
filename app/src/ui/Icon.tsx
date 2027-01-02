import type { ReactNode } from "react";

export function Icon({
  className,
  size = 24,
  children,
}: {
  className?: string;
  size?: number;
  children: ReactNode;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const Chevron = () => (
  <Icon size={20}>
    <path d="M9 6l6 6-6 6" />
  </Icon>
);
