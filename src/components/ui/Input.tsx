import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

const fieldClass =
  "w-full rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors hover:border-zinc-700 focus:border-zinc-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Input({ className = "", ...props }: InputProps) {
  return <input className={`${fieldClass} ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: TextareaProps) {
  return <textarea className={`${fieldClass} min-h-24 resize-none ${className}`} {...props} />;
}
