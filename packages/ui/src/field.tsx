import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from "react";
import { cx } from "./cx.js";

interface FieldChrome {
  label: ReactNode;
  error?: string | null;
  hint?: ReactNode;
}

function useFieldIds(id: string | undefined, error: unknown, hint: unknown) {
  const generated = useId();
  const fieldId = id ?? generated;
  const errorId = error ? `${fieldId}-error` : undefined;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  return {
    fieldId,
    errorId,
    hintId,
    describedBy: [hintId, errorId].filter(Boolean).join(" ") || undefined,
  };
}

function Chrome({
  fieldId,
  label,
  hint,
  hintId,
  error,
  errorId,
  children,
}: FieldChrome & { fieldId: string; hintId?: string; errorId?: string; children: ReactNode }) {
  return (
    <div className={cx("ts-field", error && "ts-field--invalid")}>
      <label className="ts-field__label" htmlFor={fieldId}>
        {label}
      </label>
      {children}
      {hint ? (
        <p className="ts-field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="ts-field__error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export type TextFieldProps = FieldChrome & InputHTMLAttributes<HTMLInputElement>;

export function TextField({ label, error, hint, id, className, ...rest }: TextFieldProps) {
  const ids = useFieldIds(id, error, hint);
  return (
    <Chrome {...ids} label={label} error={error} hint={hint}>
      <input
        id={ids.fieldId}
        className={cx("ts-input", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        {...rest}
      />
    </Chrome>
  );
}

export type TextAreaFieldProps = FieldChrome & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextAreaField({ label, error, hint, id, className, ...rest }: TextAreaFieldProps) {
  const ids = useFieldIds(id, error, hint);
  return (
    <Chrome {...ids} label={label} error={error} hint={hint}>
      <textarea
        id={ids.fieldId}
        className={cx("ts-input", "ts-textarea", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        {...rest}
      />
    </Chrome>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export type SelectFieldProps = FieldChrome &
  SelectHTMLAttributes<HTMLSelectElement> & {
    options: readonly SelectOption[];
    placeholder?: string;
  };

export function SelectField({
  label,
  error,
  hint,
  id,
  options,
  placeholder,
  className,
  ...rest
}: SelectFieldProps) {
  const ids = useFieldIds(id, error, hint);
  return (
    <Chrome {...ids} label={label} error={error} hint={hint}>
      <select
        id={ids.fieldId}
        className={cx("ts-input", "ts-select", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        {...rest}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Chrome>
  );
}

export type CheckboxFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
};

export function CheckboxField({ label, id, className, ...rest }: CheckboxFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className={cx("ts-checkbox", className)}>
      <input id={fieldId} type="checkbox" {...rest} />
      <label htmlFor={fieldId}>{label}</label>
    </div>
  );
}
