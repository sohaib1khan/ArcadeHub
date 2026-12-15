import {
  FAKE_RESEND_API_KEY,
  adminSettingsSchema,
  colorblindModes,
  inviteListResponseSchema,
  signupModes,
  textScales,
  updateAdminSettingsSchema,
  type AdminSettings,
  type ColorblindMode,
  type InviteCodeView,
  type SignupMode,
  type TextScale,
} from "@arcadehub/shared";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import {
  Button,
  CheckboxField,
  LiveMessage,
  Panel,
  SelectField,
  TextField,
} from "../components/ui";

export function AdminSettingsPage() {
  const { user, csrfToken, loading } = useAuth();
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [resendApiKey, setResendApiKey] = useState("");
  const [replacingKey, setReplacingKey] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [invites, setInvites] = useState<InviteCodeView[]>([]);
  const [inviteMaxUses, setInviteMaxUses] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadInvites = useCallback(async () => {
    const raw = await api<unknown>("/api/admin/invites");
    setInvites(inviteListResponseSchema.parse(raw).invites);
  }, []);

  useEffect(() => {
    if (user?.role !== "admin") return;
    void api<unknown>("/api/admin/settings")
      .then((raw) => {
        const parsed = adminSettingsSchema.parse(raw);
        setSettings(parsed);
        setTestTo(user.email);
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Could not load settings.");
      });
    void loadInvites().catch(() => undefined);
  }, [user, loadInvites]);

  if (!loading && (!user || user.role !== "admin")) {
    return <Navigate to="/" replace />;
  }
  if (!user || !csrfToken || !settings) {
    return <p className="muted">Loading settings…</p>;
  }

  const currentSettings = settings;
  const currentCsrf = csrfToken;

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const body = updateAdminSettingsSchema.parse({
      siteName: currentSettings.siteName,
      publicUrl: currentSettings.publicUrl,
      gameFilesOrigin: currentSettings.gameFilesOrigin,
      gameServerUrl: currentSettings.gameServerUrl,
      signupMode: currentSettings.signupMode,
      resendFromEmail: currentSettings.resendFromEmail || undefined,
      resendFromName: currentSettings.resendFromName,
      uploadGameMaxMb: currentSettings.uploadGameMaxMb,
      uploadVideoMaxMb: currentSettings.uploadVideoMaxMb,
      featureChat: currentSettings.featureChat,
      featureFriends: currentSettings.featureFriends,
      featureLeaderboards: currentSettings.featureLeaderboards,
      featurePublicDemo: currentSettings.featurePublicDemo,
      defaultTextScale: currentSettings.defaultTextScale,
      defaultHighContrast: currentSettings.defaultHighContrast,
      defaultReducedMotion: currentSettings.defaultReducedMotion,
      defaultColorblindMode: currentSettings.defaultColorblindMode,
      ...(replacingKey && resendApiKey ? { resendApiKey } : {}),
    });
    try {
      const raw = await api<unknown>("/api/admin/settings", {
        method: "PATCH",
        csrfToken: currentCsrf,
        body,
      });
      setSettings(adminSettingsSchema.parse(raw));
      setResendApiKey("");
      setReplacingKey(false);
      setMessage("Settings saved.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not save settings.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api("/api/admin/settings/test-email", {
        method: "POST",
        csrfToken: currentCsrf,
        body: { to: testTo },
      });
      setMessage("Test email sent.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Test email failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">Settings</h1>
      {!settings.emailConfigured ? (
        <LiveMessage>
          Email is off. Sign-ups stay closed until you add a Resend API key and from-address. For
          local testing you can use {FAKE_RESEND_API_KEY}.
        </LiveMessage>
      ) : null}
      {message ? <LiveMessage>{message}</LiveMessage> : null}
      {error ? <LiveMessage>{error}</LiveMessage> : null}

      <form className="stack-lg" onSubmit={(event) => void save(event)}>
        <Panel title="Site">
          <div className="form-stack">
            <TextField
              label="Site name"
              value={settings.siteName}
              onChange={(event) => setSettings({ ...settings, siteName: event.target.value })}
              required
            />
            <TextField
              label="Public URL"
              value={settings.publicUrl}
              onChange={(event) => setSettings({ ...settings, publicUrl: event.target.value })}
              required
            />
            <TextField
              label="Game-files origin"
              value={settings.gameFilesOrigin}
              onChange={(event) =>
                setSettings({ ...settings, gameFilesOrigin: event.target.value })
              }
              required
            />
            <TextField
              label="Game server URL"
              value={settings.gameServerUrl}
              onChange={(event) =>
                setSettings({ ...settings, gameServerUrl: event.target.value })
              }
              hint="Browser-reachable Colyseus URL. LAN: leave http://127.0.0.1:2567 (auto-rewrites to your LAN IP). Behind nginx: use the public WS URL (e.g. https://gs.example.com)."
              required
            />
            <SelectField
              label="Sign-up mode"
              value={settings.signupMode}
              onChange={(event) =>
                setSettings({ ...settings, signupMode: event.target.value as SignupMode })
              }
            >
              {signupModes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </SelectField>
          </div>
        </Panel>

        <Panel title="Email (Resend)">
          <div className="form-stack">
            <p className="muted">
              Stored API key:{" "}
              {settings.resendApiKey.configured ? settings.resendApiKey.masked : "not set"}
            </p>
            {replacingKey || !settings.resendApiKey.configured ? (
              <TextField
                label="Resend API key"
                type="password"
                autoComplete="off"
                value={resendApiKey}
                onChange={(event) => setResendApiKey(event.target.value)}
                hint={`Use a real Resend key in production. Local fake: ${FAKE_RESEND_API_KEY}`}
              />
            ) : (
              <Button type="button" variant="secondary" onClick={() => setReplacingKey(true)}>
                Replace API key
              </Button>
            )}
            <TextField
              label="From email"
              type="email"
              value={settings.resendFromEmail}
              onChange={(event) =>
                setSettings({ ...settings, resendFromEmail: event.target.value })
              }
            />
            <TextField
              label="From name"
              value={settings.resendFromName}
              onChange={(event) => setSettings({ ...settings, resendFromName: event.target.value })}
            />
          </div>
        </Panel>

        <Panel title="Uploads and features">
          <div className="form-stack">
            <TextField
              label="Max game zip size (MB)"
              type="number"
              value={String(settings.uploadGameMaxMb)}
              onChange={(event) =>
                setSettings({ ...settings, uploadGameMaxMb: Number(event.target.value) })
              }
            />
            <TextField
              label="Max video size (MB)"
              type="number"
              value={String(settings.uploadVideoMaxMb)}
              onChange={(event) =>
                setSettings({ ...settings, uploadVideoMaxMb: Number(event.target.value) })
              }
            />
            <CheckboxField
              label="Chat"
              checked={settings.featureChat}
              onChange={(event) => setSettings({ ...settings, featureChat: event.target.checked })}
            />
            <CheckboxField
              label="Friends"
              checked={settings.featureFriends}
              onChange={(event) =>
                setSettings({ ...settings, featureFriends: event.target.checked })
              }
            />
            <CheckboxField
              label="Leaderboards"
              checked={settings.featureLeaderboards}
              onChange={(event) =>
                setSettings({ ...settings, featureLeaderboards: event.target.checked })
              }
            />
            <CheckboxField
              label="Public demo page"
              checked={settings.featurePublicDemo}
              onChange={(event) =>
                setSettings({ ...settings, featurePublicDemo: event.target.checked })
              }
            />
          </div>
        </Panel>

        <Panel title="Defaults for new users">
          <div className="form-stack">
            <SelectField
              label="Default text size"
              value={String(settings.defaultTextScale)}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  defaultTextScale: Number(event.target.value) as TextScale,
                })
              }
            >
              {textScales.map((scale) => (
                <option key={scale} value={scale}>
                  {scale}%
                </option>
              ))}
            </SelectField>
            <CheckboxField
              label="Default high contrast"
              checked={settings.defaultHighContrast}
              onChange={(event) =>
                setSettings({ ...settings, defaultHighContrast: event.target.checked })
              }
            />
            <CheckboxField
              label="Default reduced motion"
              checked={settings.defaultReducedMotion}
              onChange={(event) =>
                setSettings({ ...settings, defaultReducedMotion: event.target.checked })
              }
            />
            <SelectField
              label="Default colorblind palette"
              value={settings.defaultColorblindMode}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  defaultColorblindMode: event.target.value as ColorblindMode,
                })
              }
            >
              {colorblindModes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </SelectField>
          </div>
        </Panel>

        <Button type="submit" disabled={busy}>
          Save settings
        </Button>
      </form>

      <Panel title="Send test email">
        <form className="form-stack" onSubmit={(event) => void sendTest(event)}>
          <TextField
            label="Send to"
            type="email"
            value={testTo}
            onChange={(event) => setTestTo(event.target.value)}
            required
          />
          <Button type="submit" disabled={busy || !settings.emailConfigured}>
            Send test email
          </Button>
        </form>
      </Panel>

      <Panel title="Invite codes">
        <form
          className="form-row"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            setError(null);
            void api<{ invite: InviteCodeView }>("/api/admin/invites", {
              method: "POST",
              csrfToken,
              body: { maxUses: inviteMaxUses },
            })
              .then(async () => {
                setMessage("Invite code created.");
                await loadInvites();
              })
              .catch((err: unknown) => {
                setError(err instanceof ApiRequestError ? err.message : "Could not create invite.");
              })
              .finally(() => setBusy(false));
          }}
        >
          <TextField
            label="Max uses"
            type="number"
            value={String(inviteMaxUses)}
            onChange={(event) => setInviteMaxUses(Number(event.target.value) || 1)}
          />
          <Button type="submit" disabled={busy}>
            Create invite
          </Button>
        </form>
        <ul className="user-list">
          {invites.map((invite) => (
            <li key={invite.id}>
              <div className="user-row">
                <span className="user-row-name">{invite.code}</span>
                <span className="user-row-meta">
                  {invite.uses}/{invite.maxUses} uses
                  {invite.expiresAt ? ` · expires ${invite.expiresAt}` : ""}
                </span>
                <Button
                  type="button"
                  variant="danger"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    void api(`/api/admin/invites/${invite.id}`, {
                      method: "DELETE",
                      csrfToken,
                    })
                      .then(async () => {
                        setMessage("Invite deleted.");
                        await loadInvites();
                      })
                      .catch((err: unknown) => {
                        setError(
                          err instanceof ApiRequestError ? err.message : "Could not delete invite.",
                        );
                      })
                      .finally(() => setBusy(false));
                  }}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
