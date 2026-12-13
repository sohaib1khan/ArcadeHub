import { passwordStrengthLabel, scorePassword } from "@arcadehub/shared";
import type { InputHTMLAttributes } from "react";
import { TextField } from "./ui";

export function PasswordField({
  label,
  value,
  showStrength = false,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  value: string;
  showStrength?: boolean;
  error?: string;
  hint?: string;
}) {
  const score = scorePassword(value);
  const labelText = passwordStrengthLabel(score);

  return (
    <div>
      <TextField
        label={label}
        type="password"
        autoComplete={props.autoComplete}
        value={value}
        {...props}
      />
      {showStrength ? (
        <div className="strength" aria-live="polite">
          <div className="strength-track" aria-hidden="true">
            <span className={`strength-bar score-${score}`} />
          </div>
          <p className="strength-label">Strength: {labelText}</p>
        </div>
      ) : null}
    </div>
  );
}
