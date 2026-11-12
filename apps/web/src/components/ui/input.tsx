
import { forwardRef } from "react";
import type { InputHTMLAttributes } from "react";
import { AlertCircle } from "lucide-react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className = "", id, ...props }, ref) => {
    const inputId = id ?? props.name;

    return (
      <div className="ui-input-group">
        {label && (
          <label className="ui-input-label" htmlFor={inputId}>
            {label}
          </label>
        )}

        <input
          ref={ref}
          id={inputId}
          className={`ui-input ${error ? "ui-input-error" : ""} ${className}`}
          aria-invalid={Boolean(error)}
          {...props}
        />

        {error ? (
          <p className="ui-input-error-message">
            <AlertCircle size={13} />
            {error}
          </p>
        ) : hint ? (
          <p className="ui-input-hint">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";

export default Input;
