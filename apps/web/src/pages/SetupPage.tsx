import { sessionResponseSchema, setupRequestSchema } from "@arcadehub/shared";
import { FormEvent, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { PasswordField } from "../components/PasswordField";
import { Button, LiveMessage, Panel, TextField } from "../components/ui";

type Step = 1 | 2;

export function SetupPage() {
  const { setup, loading, setSession, refresh } = useAuth();
  const [step, setStep] = useState<Step>(1);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [siteName, setSiteName] = useState("ArcadeHub");
  const [publicUrl, setPublicUrl] = useState(() => window.location.origin);
  const [gameFilesOrigin, setGameFilesOrigin] = useState(() => window.location.origin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const step1Ready = useMemo(() => {
    const parsed = setupRequestSchema.safeParse({
      displayName,
      email,
      password,
      siteName: "ArcadeHub",
      publicUrl: "http://example.com",
      gameFilesOrigin: "http://example.com",
    });
    return parsed.success;
  }, [displayName, email, password]);

  if (!loading && setup?.setupComplete) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (step === 1) {
      if (!step1Ready) {
        setError("Check the admin account fields.");
        return;
      }
      setStep(2);
      return;
    }

    const parsed = setupRequestSchema.safeParse({
      displayName,
      email,
      password,
      siteName,
      publicUrl,
      gameFilesOrigin,
    });
    if (!parsed.success) {
      setError("Check the site settings and try again.");
      return;
    }

    setBusy(true);
    try {
      const raw = await api<unknown>("/api/setup", {
        method: "POST",
        body: parsed.data,
      });
      const session = sessionResponseSchema.parse(raw);
      setSession(session);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Setup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow">
      <p className="eyebrow">First-run setup</p>
      <h1 className="display-title">ArcadeHub</h1>
      <p className="lede">
        Create the owner account and the basic site settings. Email setup comes in a later step and
        can wait.
      </p>

      <Panel title={step === 1 ? "Step 1 · Owner account" : "Step 2 · Site basics"}>
        <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
          {step === 1 ? (
            <>
              <TextField
                label="Display name"
                name="displayName"
                autoComplete="nickname"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                required
              />
              <TextField
                label="Email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <PasswordField
                label="Password"
                name="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                showStrength
                required
              />
            </>
          ) : (
            <>
              <TextField
                label="Site name"
                name="siteName"
                value={siteName}
                onChange={(event) => setSiteName(event.target.value)}
                required
              />
              <TextField
                label="Public URL"
                name="publicUrl"
                hint="The address people type in the browser."
                value={publicUrl}
                onChange={(event) => setPublicUrl(event.target.value)}
                required
              />
              <TextField
                label="Game-files origin"
                name="gameFilesOrigin"
                hint="Can match the public URL for now. A separate games subdomain is better later."
                value={gameFilesOrigin}
                onChange={(event) => setGameFilesOrigin(event.target.value)}
                required
              />
            </>
          )}

          {error ? <LiveMessage>{error}</LiveMessage> : null}

          <div className="button-row">
            {step === 2 ? (
              <Button type="button" variant="secondary" onClick={() => setStep(1)} disabled={busy}>
                Back
              </Button>
            ) : null}
            <Button type="submit" disabled={busy || (step === 1 && !step1Ready)}>
              {step === 1 ? "Continue" : busy ? "Saving…" : "Finish setup"}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
