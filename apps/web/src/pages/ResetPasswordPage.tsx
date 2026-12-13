import { resetPasswordRequestSchema } from "@arcadehub/shared";
import { FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { PasswordField } from "../components/PasswordField";
import { Button, LiveMessage, Panel } from "../components/ui";

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const parsed = resetPasswordRequestSchema.safeParse({ token, newPassword });
    if (!parsed.success) {
      setError("Check the password and try again.");
      setBusy(false);
      return;
    }
    try {
      const result = await api<{ message?: string }>("/api/auth/reset-password", {
        method: "POST",
        body: parsed.data,
      });
      setMessage(result.message ?? "Password updated.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Reset failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow">
      <h1 className="page-title">Reset password</h1>
      <Panel>
        {!token ? (
          <LiveMessage>Missing reset token.</LiveMessage>
        ) : (
          <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
            <PasswordField
              label="New password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              showStrength
              required
            />
            {message ? <LiveMessage>{message}</LiveMessage> : null}
            {error ? <LiveMessage>{error}</LiveMessage> : null}
            <Button type="submit" disabled={busy}>
              Update password
            </Button>
          </form>
        )}
      </Panel>
      <p className="muted">
        <Link to="/login">Back to sign in</Link>
      </p>
    </div>
  );
}
