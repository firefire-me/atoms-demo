import type { ButtonHTMLAttributes, ReactNode } from "react";

type TabButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active: boolean;
  children: ReactNode;
};

export function TabButton({
  active,
  children,
  className = "",
  type = "button",
  ...props
}: TabButtonProps) {
  return (
    <button
      type={type}
      className={`rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "bg-zinc-100 text-zinc-950"
          : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
