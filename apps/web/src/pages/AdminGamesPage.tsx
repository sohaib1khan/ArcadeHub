import { useEffect, useState } from "react";
import type { AdminGame, GameUploadReport, MissionsFile } from "@arcadehub/shared";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { Button, Panel } from "../components/ui";

export function AdminGamesPage() {
  const { user, csrfToken } = useAuth();
  const [games, setGames] = useState<AdminGame[]>([]);
  const [report, setReport] = useState<GameUploadReport | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [missionsJson, setMissionsJson] = useState("");
  const hasQuestTown = games.some((g) => g.slug === "quest-town" && !g.archived);

  async function reload() {
    const data = await api<{ games: AdminGame[] }>("/api/admin/games");
    setGames(data.games);
  }

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    void reload().catch((err: unknown) => {
      setError(err instanceof ApiRequestError ? err.message : "Could not load games.");
    });
  }, [user]);

  useEffect(() => {
    if (!user || user.role !== "admin" || !hasQuestTown) return;
    void api<{ missions: MissionsFile }>("/api/admin/quest-town/missions")
      .then((data) => setMissionsJson(JSON.stringify(data.missions, null, 2)))
      .catch(() => undefined);
  }, [user, hasQuestTown]);

  if (!user || user.role !== "admin") {
    return (
      <div className="page">
        <h1 className="display-title">Games</h1>
        <Panel>
          <p>Admin access is required.</p>
        </Panel>
      </div>
    );
  }

  async function onUpload(file: File | null) {
    if (!file || !csrfToken) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setReport(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const result = await api<{ report: GameUploadReport; game: AdminGame | null }>(
        "/api/admin/games/upload",
        { method: "POST", formData: form, csrfToken },
      );
      setReport(result.report);
      if (result.report.ok && result.game) {
        setMessage(`Uploaded ${result.game.name} v${result.game.activeVersion}.`);
        await reload();
      } else {
        setError("Upload failed validation. See the report below.");
      }
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function patchGame(id: string, body: Record<string, unknown>) {
    if (!csrfToken) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/games/${id}`, { method: "PATCH", body, csrfToken });
      await reload();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveCustomServer(id: string, value: string) {
    const trimmed = value.trim();
    await patchGame(id, { customServerUrl: trimmed.length ? trimmed : null });
  }

  async function saveMissions() {
    if (!csrfToken) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const parsed = JSON.parse(missionsJson) as unknown;
      await api("/api/admin/quest-town/missions", {
        method: "PUT",
        csrfToken,
        body: parsed,
      });
      setMessage("Quest Town missions saved.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Invalid missions JSON.");
    } finally {
      setBusy(false);
    }
  }

  async function removeGame(id: string, name: string) {
    if (!csrfToken) return;
    if (!window.confirm(`Delete "${name}"? Files are removed; the slug stays archived.`)) return;
    setBusy(true);
    try {
      await api(`/api/admin/games/${id}`, { method: "DELETE", csrfToken });
      setMessage(`Deleted ${name}.`);
      await reload();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <p className="eyebrow">Admin</p>
      <h1 className="display-title">Games</h1>

      <Panel>
        <h2 className="section-title">Upload package</h2>
        <p className="lede">
          Zip must include <code>manifest.json</code>, <code>index.html</code>, and{" "}
          <code>thumbnail.png</code> (16:9, at least 640×360).
        </p>
        <input
          type="file"
          accept=".zip,application/zip"
          disabled={busy}
          onChange={(event) => void onUpload(event.target.files?.[0] ?? null)}
        />
        {message ? (
          <p role="status" className="field-hint">
            {message}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="field-error">
            {error}
          </p>
        ) : null}
        {report ? (
          <div className="validation-report" aria-live="polite">
            <p>
              Validation: {report.ok ? "passed" : "failed"} ({report.filesChecked} files checked)
            </p>
            {report.errors.length > 0 ? (
              <ul>
                {report.errors.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
            {report.warnings.length > 0 ? (
              <ul>
                {report.warnings.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </Panel>

      {hasQuestTown ? (
        <Panel>
          <h2 className="section-title">Quest Town missions</h2>
          <p className="lede">
            Edit the validated mission JSON (talk / collect / fetch). Players load this on enter.
          </p>
          <textarea
            className="field-input"
            style={{ width: "100%", minHeight: "16rem", fontFamily: "monospace" }}
            value={missionsJson}
            onChange={(event) => setMissionsJson(event.target.value)}
            spellCheck={false}
          />
          <div className="button-row">
            <Button disabled={busy || !missionsJson} onClick={() => void saveMissions()}>
              Save missions
            </Button>
          </div>
        </Panel>
      ) : null}

      <Panel>
        <h2 className="section-title">Installed games</h2>
        {games.length === 0 ? <p>No games yet.</p> : null}
        <ul className="game-admin-list">
          {games.map((game) => (
            <li key={game.id} className="game-admin-row">
              <img src={game.thumbnailUrl} alt="" width={160} height={90} />
              <div>
                <strong>{game.name}</strong>
                <p>
                  {game.slug} · v{game.activeVersion} · {game.category}
                </p>
                <p>{game.description}</p>
                <div className="button-row">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void patchGame(game.id, { enabled: !game.enabled })}
                  >
                    {game.enabled ? "Disable" : "Enable"}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void patchGame(game.id, { featured: !game.featured })}
                  >
                    {game.featured ? "Unfeature" : "Feature"}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() => void removeGame(game.id, game.name)}
                  >
                    Delete
                  </Button>
                </div>
                <label className="field" style={{ display: "grid", gap: "0.35rem", marginTop: "0.75rem" }}>
                  <span className="field-label">Custom game-server URL (optional)</span>
                  <span className="field-hint">
                    For manifest multiplayer <code>custom-server</code>. Players get this as{" "}
                    <code>arcade.serverUrl</code>; your server verifies tokens at{" "}
                    <code>POST /api/game-tokens/verify</code>.
                  </span>
                  <input
                    className="field-input"
                    defaultValue={game.customServerUrl ?? ""}
                    placeholder="wss://fighter.example.com"
                    disabled={busy}
                    onBlur={(event) => {
                      const next = event.target.value.trim();
                      const prev = game.customServerUrl ?? "";
                      if (next !== prev) void saveCustomServer(game.id, next);
                    }}
                  />
                </label>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
