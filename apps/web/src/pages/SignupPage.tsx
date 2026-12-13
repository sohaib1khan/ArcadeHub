import {
  publicAuthOptionsSchema,
  signupRequestSchema,
  type PublicAuthOptions,
} from "@arcadehub/shared";
import { FormEvent, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { PasswordField } from "../components/PasswordField";
import { Button, LiveMessage, Panel, TextField } from "../components/ui";

export function SignupPage() {
  const { user, loading } = useAuth();
  const [options, setOptions] = useState<PublicAuthOptions | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api<unknown>("/api/auth/options")
      .then((raw) => setOptions(publicAuthOptionsSchema.parse(raw)))
      .catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Could not load sign-up options.");
      });
  }, []);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const parsed = signupRequestSchema.safeParse({
      displayName,
      email,
      password,
      inviteCode: inviteCode || undefined,
    });
    if (!parsed.success) {
      setError("Check the form and try again.");
      setBusy(false);
      return;
    }
    try {
      const result = await api<{ message?: string }>("/api/auth/signup", {
        method: "POST",
        body: parsed.data,
      });
      setMessage(result.message ?? "Check your email for a verification link.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Sign-up failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow">
      <p className="eyebrow">Join</p>
      <h1 className="page-title">Create an account</h1>
      {options && !options.signupOpen ? (
        <LiveMessage>
          {options.emailConfigured
            ? "Sign-up is closed right now."
            : "Sign-up is closed until the owner configures email."}
        </LiveMessage>
      ) : null}
      <Panel>
        <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
          <TextField
            label="Display name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            required
          />
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <PasswordField
            label="Password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            showStrength
            required
          />
          {options?.signupMode === "invite_only" ||
          inviteCode ||
          options?.signupMode === "open_with_approval" ? (
            <TextField
              label={
                options?.signupMode === "invite_only" ? "Invite code" : "Invite code (optional)"
              }
              value={inviteCode}
              onChange={(event) => setInviteCode(event.target.value)}
              required={options?.signupMode === "invite_only"}
            />
          ) : null}
          {message ? <LiveMessage>{message}</LiveMessage> : null}
          {error ? <LiveMessage>{error}</LiveMessage> : null}
          <Button type="submit" disabled={busy || !options?.signupOpen}>
            {busy ? "Creating…" : "Sign up"}
          </Button>
        </form>
      </Panel>
      <p className="muted">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}
