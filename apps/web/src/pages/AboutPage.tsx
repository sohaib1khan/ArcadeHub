import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { Panel } from "../components/ui";

export function AboutPage() {
  const { setup, user } = useAuth();
  const siteName = setup?.siteName ?? "ArcadeHub";

  return (
    <div className="page">
      <p className="eyebrow">About</p>
      <h1 className="display-title">{siteName}</h1>
      <Panel>
        <p className="lede">
          A members-only multiplayer web arcade. Visitors can browse games and demos. Playing,
          chatting, and leaderboards are for approved members.
        </p>
        <h2 className="section-title">How to join</h2>
        <ol className="steps">
          <li>Create an account with your email.</li>
          <li>Confirm the verification link we send you.</li>
          <li>Wait for an admin to approve your account.</li>
          <li>Sign in and play.</li>
        </ol>
        <h2 className="section-title">Project</h2>
        <p className="lede">
          Maintainer:{" "}
          <a href="https://github.com/sohaib1khan" target="_blank" rel="noreferrer">
            Sohaib Khan
          </a>
          . Source:{" "}
          <a href="https://github.com/sohaib1khan/ArcadeHub" target="_blank" rel="noreferrer">
            github.com/sohaib1khan/ArcadeHub
          </a>
          .
        </p>
        <div className="button-row">
          {user ? (
            <Link className="btn btn-primary" to="/">
              Back to arcade
            </Link>
          ) : (
            <>
              <Link className="btn btn-primary" to="/signup">
                Sign up
              </Link>
              <Link className="btn btn-secondary" to="/login">
                Sign in
              </Link>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
