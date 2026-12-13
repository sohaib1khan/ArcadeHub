import { loginRequestSchema, sessionResponseSchema } from "@arcadehub/shared";
import { FormEvent, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { PasswordField } from "../components/PasswordField";
import { Button, LiveMessage, Panel, TextField } from "../components/ui";

export function LoginPage() {
  const { user, setup, loading, setSession } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && setup && !setup.setupComplete) {
    return <Navigate to="/setup" replace />;
  }
  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = loginRequestSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError("Enter your email and password.");
      return;
    }

    setBusy(true);
    try {
      const raw = await api<unknown>("/api/auth/login", {
        method: "POST",
        body: parsed.data,
      });
      setSession(sessionResponseSchema.parse(raw));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow">
      <p className="eyebrow">Welcome back</p>
      <h1 className="page-title">Sign in</h1>
      <Panel>
        <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <PasswordField
            label="Password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {error ? <LiveMessage>{error}</LiveMessage> : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </Panel>
      <p className="muted">
        <Link to="/forgot-password">Forgot password?</Link>
      </p>
      <p className="muted">
        Need an account? <Link to="/signup">Sign up</Link> · <Link to="/">Back home</Link>
      </p>
    </div>
  );
}
