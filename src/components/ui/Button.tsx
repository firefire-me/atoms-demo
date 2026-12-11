import type { ButtonHTMLAttributes, ReactNode } from "react";

const variantClass = {
  primary:
    "border border-zinc-100 bg-zinc-100 text-zinc-950 hover:bg-white disabled:border-zinc-700 disabled:bg-zinc-800 disabled:text-zinc-500",
  secondary:
    "border border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-zinc-500 hover:bg-zinc-800 disabled:border-zinc-800 disabled:text-zinc-600",
  ghost:
    "border border-transparent bg-transparent text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50 disabled:text-zinc-600",
  danger:
    "border border-red-500/35 bg-red-500/10 text-red-200 hover:bg-red-500/20 disabled:border-zinc-800 disabled:bg-zinc-900 disabled:text-zinc-600",
};

const sizeClass = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: keyof typeof variantClass;
  size?: keyof typeof sizeClass;
};

export function Button({
  children,
  className = "",
  variant = "secondary",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:opacity-80 ${variantClass[variant]} ${sizeClass[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
