import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Formularfeld: Beschriftung, Eingabe, Hinweis und Fehlermeldung gehören zusammen.
 * Die Eingabe ist eine leicht vertiefte Fläche (innerer Schatten) statt eines Rahmens.
 */

export interface FieldProps {
  label: string;
  htmlFor: string;
  hint?: React.ReactNode;
  error?: string | null;
  className?: string;
  children: React.ReactNode;
}

export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <label htmlFor={htmlFor} className="block text-[0.9375rem] font-semibold text-espresso">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-sm font-medium text-kirsche">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="text-sm leading-snug text-roest">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const inputClasses =
  "block w-full min-h-[52px] rounded-2xl bg-crema px-4 text-[1.0625rem] text-espresso " +
  "shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] " +
  "placeholder:text-[#8A7361] transition-shadow duration-150 " +
  "focus:outline-none focus:shadow-[inset_0_1px_2px_rgba(91,58,30,0.12),inset_0_0_0_2px_#8B5A2B] " +
  "aria-[invalid=true]:shadow-[inset_0_0_0_2px_#A8452F] disabled:opacity-60";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(inputClasses, className)}
      {...props}
    />
  ),
);
Input.displayName = "Input";
