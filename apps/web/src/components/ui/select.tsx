
import { forwardRef } from "react";
import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

interface SelectOption {
  label: string;
  value: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options: SelectOption[];
  placeholder?: string;
}

const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      error,
      hint,
      options,
      placeholder = "Select an option",
      className = "",
      id,
      value,
      defaultValue,
      ...props
    },
    ref
  ) => {
    const selectId = id ?? props.name;

    const selectionProps =
      value !== undefined
        ? { value }
        : { defaultValue: defaultValue ?? "" };

    return (
      <div className="ui-input-group">
        {label && (
          <label className="ui-input-label" htmlFor={selectId}>
            {label}
          </label>
        )}

        <div className="ui-select-wrapper">
          <select
            ref={ref}
            id={selectId}
            className={`ui-select ${error ? "ui-input-error" : ""} ${className}`}
            aria-invalid={Boolean(error)}
            {...selectionProps}
            {...props}
          >
            <option value="" disabled>
              {placeholder}
            </option>

            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <ChevronDown
            className="ui-select-icon"
            size={16}
          />
        </div>

        {error ? (
          <p className="ui-input-error-message">{error}</p>
        ) : hint ? (
          <p className="ui-input-hint">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Select.displayName = "Select";

export default Select;
