import {
  builtinAvatarIds,
  builtinAvatarPath,
  changePasswordRequestSchema,
  colorblindModes,
  sessionResponseSchema,
  textScales,
  updatePrefsRequestSchema,
  type ColorblindMode,
  type TextScale,
} from "@arcadehub/shared";
import { FormEvent, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { PasswordField } from "../components/PasswordField";
import {
  Button,
  CheckboxField,
  LiveMessage,
  Panel,
  SelectField,
  TextField,
} from "../components/ui";
import { applyPrefsToDocument } from "../theme";

export function ProfilePage() {
  const { user, csrfToken, loading, setSession } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [selectedAvatar, setSelectedAvatar] = useState(
    builtinAvatarIds.find((id) => user?.avatarUrl?.includes(id)) ?? builtinAvatarIds[0],
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [textScale, setTextScale] = useState<TextScale>(user?.prefs.textScale ?? 100);
  const [highContrast, setHighContrast] = useState(user?.prefs.highContrast ?? false);
  const [reducedMotion, setReducedMotion] = useState(user?.prefs.reducedMotion ?? false);
  const [colorblindMode, setColorblindMode] = useState<ColorblindMode>(
    user?.prefs.colorblindMode ?? "off",
  );
  const [sfxVolume, setSfxVolume] = useState(user?.prefs.sfxVolume ?? 80);
  const [musicVolume, setMusicVolume] = useState(user?.prefs.musicVolume ?? 70);
  const [readChatAloud, setReadChatAloud] = useState(user?.prefs.readChatAloud ?? false);
  const [largeTouchControls, setLargeTouchControls] = useState(
    user?.prefs.largeTouchControls ?? false,
  );

  // Keep the form in sync when /api/auth/me finishes after a refresh.
  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setSelectedAvatar(
      builtinAvatarIds.find((id) => user.avatarUrl?.includes(id)) ?? builtinAvatarIds[0],
    );
    setTextScale(user.prefs.textScale);
    setHighContrast(user.prefs.highContrast);
    setReducedMotion(user.prefs.reducedMotion);
    setColorblindMode(user.prefs.colorblindMode);
    setSfxVolume(user.prefs.sfxVolume);
    setMusicVolume(user.prefs.musicVolume ?? 70);
    setReadChatAloud(user.prefs.readChatAloud);
    setLargeTouchControls(user.prefs.largeTouchControls);
  }, [user]);

  if (!loading && !user) {
    return <Navigate to="/login" replace />;
  }
  if (!user || !csrfToken) {
    return <p className="muted">Loading profile…</p>;
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const raw = await api<unknown>("/api/me", {
        method: "PATCH",
        csrfToken,
        body: {
          displayName,
          avatarBuiltin: selectedAvatar,
        },
      });
      setSession(sessionResponseSchema.parse(raw));
      setMessage("Profile saved.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const parsed = changePasswordRequestSchema.safeParse({
      currentPassword,
      newPassword,
    });
    if (!parsed.success) {
      setError("Check the password fields.");
      setBusy(false);
      return;
    }
    try {
      const raw = await api<unknown>("/api/me/password", {
        method: "POST",
        csrfToken,
        body: parsed.data,
      });
      setSession(sessionResponseSchema.parse(raw));
      setCurrentPassword("");
      setNewPassword("");
      setMessage("Password changed. Other sessions were signed out.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not change password.");
    } finally {
      setBusy(false);
    }
  }

  async function savePrefs(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const body = updatePrefsRequestSchema.parse({
      textScale,
      highContrast,
      reducedMotion,
      colorblindMode,
      sfxVolume,
      musicVolume,
      readChatAloud,
      largeTouchControls,
    });
    try {
      const raw = await api<{ user: unknown; csrfToken: string }>("/api/me/prefs", {
        method: "PATCH",
        csrfToken,
        body,
      });
      const session = sessionResponseSchema.parse(raw);
      setSession(session);
      applyPrefsToDocument(session.user.prefs);
      setMessage("Accessibility settings saved.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not save settings.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadAvatar(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const raw = await api<unknown>("/api/me/avatar", {
        method: "POST",
        csrfToken,
        formData: form,
      });
      setSession(sessionResponseSchema.parse(raw));
      setMessage("Avatar uploaded.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">Your profile</h1>
      {message ? <LiveMessage>{message}</LiveMessage> : null}
      {error ? <LiveMessage>{error}</LiveMessage> : null}

      <div className="stack-lg">
        <Panel title="Display">
          <form className="form-stack" onSubmit={(event) => void saveProfile(event)}>
            <TextField
              label="Display name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
            />
            <fieldset className="avatar-picker">
              <legend className="field-label">Built-in avatar</legend>
              <div className="avatar-grid">
                {builtinAvatarIds.map((id) => (
                  <label key={id} className="avatar-option">
                    <input
                      type="radio"
                      name="avatar"
                      value={id}
                      checked={selectedAvatar === id}
                      onChange={() => setSelectedAvatar(id)}
                    />
                    <img
                      src={builtinAvatarPath(id)}
                      alt={id.replace("-", " ")}
                      width={64}
                      height={64}
                    />
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="field">
              <label className="field-label" htmlFor="avatar-upload">
                Or upload an image
              </label>
              <input
                id="avatar-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(event) => void uploadAvatar(event.target.files?.[0] ?? null)}
              />
            </div>
            {user.avatarUrl ? (
              <p className="muted">
                Current:{" "}
                <img className="avatar-inline" src={user.avatarUrl} alt="" width={48} height={48} />
              </p>
            ) : null}
            <Button type="submit" disabled={busy}>
              Save profile
            </Button>
          </form>
        </Panel>

        <Panel title="Password">
          <form className="form-stack" onSubmit={(event) => void savePassword(event)}>
            <PasswordField
              label="Current password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
            <PasswordField
              label="New password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              showStrength
              required
            />
            <Button type="submit" disabled={busy}>
              Change password
            </Button>
          </form>
        </Panel>

        <Panel title="Accessibility">
          <form className="form-stack" onSubmit={(event) => void savePrefs(event)}>
            <SelectField
              label="Text size"
              value={String(textScale)}
              onChange={(event) => setTextScale(Number(event.target.value) as TextScale)}
            >
              {textScales.map((scale) => (
                <option key={scale} value={scale}>
                  {scale}%
                </option>
              ))}
            </SelectField>
            <CheckboxField
              label="High contrast"
              checked={highContrast}
              onChange={(event) => setHighContrast(event.target.checked)}
            />
            <CheckboxField
              label="Reduce motion"
              checked={reducedMotion}
              onChange={(event) => setReducedMotion(event.target.checked)}
            />
            <SelectField
              label="Colorblind-safe palette"
              value={colorblindMode}
              onChange={(event) => setColorblindMode(event.target.value as ColorblindMode)}
            >
              {colorblindModes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </SelectField>
            <div className="field">
              <label className="field-label" htmlFor="music">
                Music volume: {musicVolume}
              </label>
              <input
                id="music"
                type="range"
                min={0}
                max={100}
                value={musicVolume}
                onChange={(event) => setMusicVolume(Number(event.target.value))}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="sfx">
                Sound effects volume: {sfxVolume}
              </label>
              <input
                id="sfx"
                type="range"
                min={0}
                max={100}
                value={sfxVolume}
                onChange={(event) => setSfxVolume(Number(event.target.value))}
              />
            </div>
            <CheckboxField
              label="Read new chat messages aloud"
              checked={readChatAloud}
              onChange={(event) => setReadChatAloud(event.target.checked)}
            />
            <CheckboxField
              label="Larger on-screen touch controls"
              checked={largeTouchControls}
              onChange={(event) => setLargeTouchControls(event.target.checked)}
            />
            <Button type="submit" disabled={busy}>
              Save accessibility settings
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
