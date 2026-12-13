import {
  createUserRequestSchema,
  publicUserSchema,
  updateUserRequestSchema,
  userListResponseSchema,
  userRoles,
  userStatuses,
  type PublicUser,
  type UserRole,
  type UserStatus,
} from "@arcadehub/shared";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { PasswordField } from "../components/PasswordField";
import { Button, LiveMessage, Panel, SelectField, TextField } from "../components/ui";

export function AdminUsersPage() {
  const { user, csrfToken, loading } = useAuth();
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | UserStatus>("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [newDisplayName, setNewDisplayName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("player");

  const [editDisplayName, setEditDisplayName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("player");
  const [editStatus, setEditStatus] = useState<UserStatus>("active");
  const [editPassword, setEditPassword] = useState("");

  const selected = users.find((entry) => entry.id === selectedId) ?? null;

  const loadUsers = useCallback(async () => {
    if (!csrfToken && !user) return;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (statusFilter) params.set("status", statusFilter);
    const raw = await api<unknown>(`/api/admin/users?${params.toString()}`);
    const parsed = userListResponseSchema.parse(raw);
    setUsers(parsed.users);
  }, [csrfToken, query, statusFilter, user]);

  useEffect(() => {
    if (user?.role === "admin") {
      void loadUsers().catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Could not load users.");
      });
    }
  }, [user, loadUsers]);

  useEffect(() => {
    if (!selected) return;
    setEditDisplayName(selected.displayName);
    setEditEmail(selected.email);
    setEditRole(selected.role);
    setEditStatus(selected.status);
    setEditPassword("");
  }, [selected]);

  if (!loading && (!user || user.role !== "admin")) {
    return <Navigate to="/" replace />;
  }
  if (!user || !csrfToken) {
    return <p className="muted">Loading…</p>;
  }

  async function createUser(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const parsed = createUserRequestSchema.safeParse({
      displayName: newDisplayName,
      email: newEmail,
      password: newPassword,
      role: newRole,
      status: "active",
    });
    if (!parsed.success) {
      setError("Check the new user form.");
      setBusy(false);
      return;
    }
    try {
      await api("/api/admin/users", {
        method: "POST",
        csrfToken,
        body: parsed.data,
      });
      setNewDisplayName("");
      setNewEmail("");
      setNewPassword("");
      setNewRole("player");
      setMessage("User created.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not create user.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSelected(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const parsed = updateUserRequestSchema.safeParse({
      displayName: editDisplayName,
      email: editEmail,
      role: editRole,
      status: editStatus,
      ...(editPassword ? { password: editPassword } : {}),
    });
    if (!parsed.success) {
      setError("Check the edit form.");
      setBusy(false);
      return;
    }
    try {
      const raw = await api<{ user: unknown }>(`/api/admin/users/${selected.id}`, {
        method: "PATCH",
        csrfToken,
        body: parsed.data,
      });
      publicUserSchema.parse(raw.user);
      setMessage("User updated.");
      setEditPassword("");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not update user.");
    } finally {
      setBusy(false);
    }
  }

  async function disableSelected() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/users/${selected.id}/disable`, {
        method: "POST",
        csrfToken,
      });
      setMessage("User disabled. Active sessions were ended.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not disable user.");
    } finally {
      setBusy(false);
    }
  }

  async function enableSelected() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/users/${selected.id}/enable`, {
        method: "POST",
        csrfToken,
      });
      setMessage("User enabled.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not enable user.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected() {
    if (!selected) return;
    const ok = window.confirm(`Delete ${selected.displayName}? This cannot be undone.`);
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/users/${selected.id}`, {
        method: "DELETE",
        csrfToken,
      });
      setSelectedId(null);
      setMessage("User deleted.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not delete user.");
    } finally {
      setBusy(false);
    }
  }

  async function approveSelected() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/users/${selected.id}/approve`, { method: "POST", csrfToken });
      setMessage("User approved.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not approve user.");
    } finally {
      setBusy(false);
    }
  }

  async function denySelected() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/users/${selected.id}/deny`, { method: "POST", csrfToken });
      setMessage("User denied.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not deny user.");
    } finally {
      setBusy(false);
    }
  }

  async function forceResetSelected() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/users/${selected.id}/force-password-reset`, {
        method: "POST",
        csrfToken,
      });
      setMessage("Password reset email sent. Active sessions were ended.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not send reset email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">Users</h1>
      {message ? <LiveMessage>{message}</LiveMessage> : null}
      {error ? <LiveMessage>{error}</LiveMessage> : null}

      <div className="stack-lg">
        <Panel title="Search">
          <div className="form-row">
            <TextField
              label="Search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              hint="Name or email"
            />
            <SelectField
              label="Status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as "" | UserStatus)}
            >
              <option value="">All</option>
              {userStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </SelectField>
            <Button type="button" onClick={() => void loadUsers()} disabled={busy}>
              Refresh
            </Button>
          </div>
          <ul className="user-list">
            {users.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className={entry.id === selectedId ? "user-row active" : "user-row"}
                  onClick={() => setSelectedId(entry.id)}
                >
                  <span className="user-row-name">{entry.displayName}</span>
                  <span className="user-row-meta">
                    {entry.email} · {entry.role} · {entry.status}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Create user">
          <form className="form-stack" onSubmit={(event) => void createUser(event)}>
            <TextField
              label="Display name"
              value={newDisplayName}
              onChange={(event) => setNewDisplayName(event.target.value)}
              required
            />
            <TextField
              label="Email"
              type="email"
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              required
            />
            <PasswordField
              label="Temporary password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              showStrength
              required
            />
            <SelectField
              label="Role"
              value={newRole}
              onChange={(event) => setNewRole(event.target.value as UserRole)}
            >
              {userRoles.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </SelectField>
            <Button type="submit" disabled={busy}>
              Create user
            </Button>
          </form>
        </Panel>

        {selected ? (
          <Panel title={`Edit ${selected.displayName}`}>
            <form className="form-stack" onSubmit={(event) => void saveSelected(event)}>
              <TextField
                label="Display name"
                value={editDisplayName}
                onChange={(event) => setEditDisplayName(event.target.value)}
                required
              />
              <TextField
                label="Email"
                type="email"
                value={editEmail}
                onChange={(event) => setEditEmail(event.target.value)}
                required
              />
              <SelectField
                label="Role"
                value={editRole}
                onChange={(event) => setEditRole(event.target.value as UserRole)}
              >
                {userRoles.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Status"
                value={editStatus}
                onChange={(event) => setEditStatus(event.target.value as UserStatus)}
              >
                {userStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </SelectField>
              <PasswordField
                label="Set new password (optional)"
                value={editPassword}
                onChange={(event) => setEditPassword(event.target.value)}
                showStrength={editPassword.length > 0}
              />
              <div className="button-row">
                <Button type="submit" disabled={busy}>
                  Save changes
                </Button>
                {selected.status === "pending_approval" ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void approveSelected()}
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void denySelected()}
                    >
                      Deny
                    </Button>
                  </>
                ) : null}
                {selected.status === "disabled" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void enableSelected()}
                  >
                    Enable
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void disableSelected()}
                  >
                    Disable
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void forceResetSelected()}
                >
                  Email password reset
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={busy}
                  onClick={() => void deleteSelected()}
                >
                  Delete
                </Button>
              </div>
            </form>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
