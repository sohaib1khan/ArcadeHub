import { forgotPasswordRequestSchema } from "@arcadehub/shared";
import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { Button, LiveMessage, Panel, TextField } from "../components/ui";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const parsed = forgotPasswordRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setError("Enter a valid email.");
      setBusy(false);
      return;
    }
    try {
      const result = await api<{ message?: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: parsed.data,
      });
      setMessage(result.message ?? "If that email is registered, a reset link is on the way.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow">
      <h1 className="page-title">Forgot password</h1>
      <Panel>
        <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          {message ? <LiveMessage>{message}</LiveMessage> : null}
          {error ? <LiveMessage>{error}</LiveMessage> : null}
          <Button type="submit" disabled={busy}>
            Send reset link
          </Button>
        </form>
      </Panel>
      <p className="muted">
        <Link to="/login">Back to sign in</Link>
      </p>
    </div>
  );
}
