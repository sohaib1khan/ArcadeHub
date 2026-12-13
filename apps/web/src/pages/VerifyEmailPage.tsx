import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { LiveMessage, Panel } from "../components/ui";

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [message, setMessage] = useState("Verifying your email…");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Missing verification token.");
      setMessage("");
      return;
    }
    void api<{ status?: string }>("/api/auth/verify-email", {
      method: "POST",
      body: { token },
    })
      .then((result) => {
        setMessage(
          result.status === "pending_approval"
            ? "Email verified. An admin still needs to approve your account."
            : "Email verified.",
        );
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Verification failed.");
        setMessage("");
      });
  }, [token]);

  return (
    <div className="page-narrow">
      <h1 className="page-title">Verify email</h1>
      <Panel>
        {message ? <LiveMessage>{message}</LiveMessage> : null}
        {error ? <LiveMessage>{error}</LiveMessage> : null}
        <p className="muted">
          <Link to="/login">Back to sign in</Link>
        </p>
      </Panel>
    </div>
  );
}
