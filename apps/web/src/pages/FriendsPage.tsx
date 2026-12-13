import { Client, type Room } from "@colyseus/sdk";
import type { ChatMessageView, FriendshipView, NotificationView } from "@arcadehub/shared";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { Button, LiveMessage, Panel, TextField } from "../components/ui";

type LobbySession = {
  serverUrl: string;
  gameToken: string;
};

type PresencePlayer = {
  userId: string;
  displayName: string;
  status: string;
};

export function FriendsPage() {
  const { user, csrfToken } = useAuth();
  const [friends, setFriends] = useState<FriendshipView[]>([]);
  const [notifications, setNotifications] = useState<NotificationView[]>([]);
  const [unread, setUnread] = useState(0);
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [presence, setPresence] = useState<PresencePlayer[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [chatBody, setChatBody] = useState("");
  const [inviteSlug, setInviteSlug] = useState("connect-four");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const roomRef = useRef<Room | null>(null);

  const refresh = useCallback(async () => {
    const [friendRes, notifRes, chatRes] = await Promise.all([
      api<{ friends: FriendshipView[] }>("/api/friends"),
      api<{ notifications: NotificationView[]; unread: number }>("/api/notifications"),
      api<{ messages: ChatMessageView[] }>("/api/chat/lobby"),
    ]);
    setFriends(friendRes.friends);
    setNotifications(notifRes.notifications);
    setUnread(notifRes.unread);
    setMessages(chatRes.messages);
  }, []);

  useEffect(() => {
    if (!user) return;
    void refresh().catch((err: unknown) => {
      setError(err instanceof ApiRequestError ? err.message : "Could not load friends.");
    });
  }, [user, refresh]);

  useEffect(() => {
    if (!user || !csrfToken) return;
    let cancelled = false;
    void (async () => {
      try {
        const session = await api<LobbySession>("/api/lobby/session");
        if (cancelled) return;
        const client = new Client(session.serverUrl);
        const room = await client.joinOrCreate("arcade_lobby", { token: session.gameToken });
        roomRef.current = room;
        room.onMessage("presence", (payload: { players?: PresencePlayer[] }) => {
          setPresence(payload.players ?? []);
        });
        room.onMessage("chat", (payload: {
          userId: string;
          displayName: string;
          body: string;
          createdAt: string;
        }) => {
          setMessages((prev) => [
            ...prev,
            {
              id: `${payload.createdAt}-${payload.userId}`,
              channel: "lobby",
              userId: payload.userId,
              displayName: payload.displayName,
              body: payload.body,
              createdAt: payload.createdAt,
            },
          ]);
        });
        room.send("status", { status: "In lobby" });
      } catch {
        // Lobby presence is optional — REST chat still works.
      }
    })();
    return () => {
      cancelled = true;
      void roomRef.current?.leave();
      roomRef.current = null;
    };
  }, [user, csrfToken]);

  if (!user) {
    return <Navigate to="/login?next=/friends" replace />;
  }
  if (!csrfToken) {
    return <p role="status">Loading…</p>;
  }

  async function sendRequest(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await api("/api/friends/request", {
        method: "POST",
        csrfToken,
        body: { displayName },
      });
      setDisplayName("");
      setMessage("Friend request sent.");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Request failed.");
    }
  }

  async function accept(id: string) {
    await api(`/api/friends/${id}/accept`, { method: "POST", csrfToken });
    await refresh();
  }

  async function decline(id: string) {
    await api(`/api/friends/${id}/decline`, { method: "POST", csrfToken });
    await refresh();
  }

  async function markAllRead() {
    await api("/api/notifications/read-all", { method: "POST", csrfToken });
    await refresh();
  }

  async function postChat(event: FormEvent) {
    event.preventDefault();
    const body = chatBody.trim();
    if (!body) return;
    try {
      const result = await api<{ message: ChatMessageView }>("/api/chat/lobby", {
        method: "POST",
        csrfToken,
        body: { body },
      });
      setChatBody("");
      setMessages((prev) => [...prev, result.message]);
      roomRef.current?.send("chat", { body });
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Chat failed.");
    }
  }

  function inviteFriend(friendId: string) {
    // Open a private room; the play page notifies the friend once the room exists.
    window.location.href = `/play/${inviteSlug}?mode=private&invite=${encodeURIComponent(friendId)}`;
  }

  const accepted = friends.filter((f) => f.status === "accepted");
  const pending = friends.filter((f) => f.status === "pending");
  const presenceMap = new Map(presence.map((p) => [p.userId, p]));

  return (
    <div className="page">
      <h1 className="display-title">Friends</h1>
      <p className="lede">Add friends, chat in the lobby, and invite people into a match.</p>
      {message ? <LiveMessage>{message}</LiveMessage> : null}
      {error ? (
        <p role="alert" className="field-hint">
          {error}
        </p>
      ) : null}

      <div className="friends-grid">
        <Panel title="Your friends">
          <form className="form-stack" onSubmit={(event) => void sendRequest(event)}>
            <TextField
              label="Add by display name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
            />
            <Button type="submit">Send request</Button>
          </form>
          {pending.length > 0 ? (
            <>
              <h3 className="section-title">Pending</h3>
              <ul className="friends-list">
                {pending.map((row) => (
                  <li key={row.id}>
                    <span>
                      {row.other.displayName}{" "}
                      <span className="field-hint">{row.incoming ? "(incoming)" : "(sent)"}</span>
                    </span>
                    {row.incoming ? (
                      <span className="button-row">
                        <Button type="button" onClick={() => void accept(row.id)}>
                          Accept
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => void decline(row.id)}>
                          Decline
                        </Button>
                      </span>
                    ) : (
                      <Button type="button" variant="secondary" onClick={() => void decline(row.id)}>
                        Cancel
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <h3 className="section-title">Accepted</h3>
          {accepted.length === 0 ? <p className="field-hint">No friends yet.</p> : null}
          <label className="field">
            <span className="field-label">Invite game</span>
            <select
              className="field-input"
              value={inviteSlug}
              onChange={(event) => setInviteSlug(event.target.value)}
            >
              <option value="connect-four">Connect Four</option>
              <option value="checkers">Checkers</option>
              <option value="chess">Chess</option>
              <option value="neon-brawl">Neon Brawl</option>
            </select>
          </label>
          <ul className="friends-list">
            {accepted.map((row) => {
              const online = presenceMap.get(row.other.id);
              return (
                <li key={row.id}>
                  <span>
                    {row.other.displayName}
                    <span className="field-hint">
                      {" "}
                      · {online ? online.status : "Offline"}
                    </span>
                  </span>
                  <Button type="button" onClick={() => inviteFriend(row.other.id)}>
                    Invite
                  </Button>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title={`Notifications${unread ? ` (${unread})` : ""}`}>
          <div className="button-row">
            <Button type="button" variant="secondary" onClick={() => void markAllRead()}>
              Mark all read
            </Button>
          </div>
          <ul className="friends-list">
            {notifications.map((n) => {
              const payload = n.payload;
              const invite =
                n.type === "game_invite" &&
                typeof payload.gameSlug === "string" &&
                typeof payload.roomId === "string";
              const joinCode =
                typeof payload.roomCode === "string" && payload.roomCode
                  ? payload.roomCode
                  : String(payload.roomId ?? "");
              return (
                <li key={n.id} className={n.readAt ? undefined : "unread"}>
                  <span>
                    {n.type === "friend_request"
                      ? `Friend request from ${String(payload.fromDisplayName ?? "someone")}`
                      : n.type === "friend_accepted"
                        ? `${String(payload.byDisplayName ?? "Someone")} accepted your request`
                        : n.type === "game_invite"
                          ? `${String(payload.fromDisplayName ?? "Someone")} invited you to ${String(payload.gameSlug)}`
                          : n.type}
                    <span className="field-hint"> · {new Date(n.createdAt).toLocaleString()}</span>
                  </span>
                  {invite ? (
                    <Link
                      className="btn btn-primary"
                      to={`/play/${String(payload.gameSlug)}?mode=join&code=${encodeURIComponent(joinCode)}`}
                    >
                      Join
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title="Lobby chat">
          <p className="field-hint">
            Online now:{" "}
            {presence.length === 0
              ? "just you (or lobby offline)"
              : presence.map((p) => `${p.displayName} (${p.status})`).join(", ")}
          </p>
          <ul className="chat-log" aria-live="polite">
            {messages.map((m) => (
              <li key={m.id}>
                <strong>{m.displayName}</strong>: {m.body}
              </li>
            ))}
          </ul>
          <form className="form-stack" onSubmit={(event) => void postChat(event)}>
            <TextField
              label="Message"
              value={chatBody}
              onChange={(event) => setChatBody(event.target.value)}
              maxLength={500}
              required
            />
            <Button type="submit">Send</Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
