import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../auth";
import { Button, SkipLink } from "./ui";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, setup, logout } = useAuth();
  const siteName = setup?.siteName ?? "ArcadeHub";

  return (
    <>
      <SkipLink />
      <header className="site-header">
        <div className="site-header-inner">
          <Link to="/" className="brand-link">
            <span className="brand-eyebrow">Members arcade</span>
            <span className="brand-name">{siteName}</span>
          </Link>
          <nav className="site-nav" aria-label="Main">
            <NavLink to="/" className={navClass} end>
              Arcade
            </NavLink>
            <NavLink to="/about" className={navClass}>
              About
            </NavLink>
            {user ? (
              <>
                <NavLink to="/friends" className={navClass}>
                  Friends
                </NavLink>
                <NavLink to="/profile" className={navClass}>
                  Profile
                </NavLink>
                {user.role === "admin" ? (
                  <>
                    <NavLink to="/admin/games" className={navClass}>
                      Games
                    </NavLink>
                    <NavLink to="/admin/users" className={navClass}>
                      Users
                    </NavLink>
                    <NavLink to="/admin/settings" className={navClass}>
                      Settings
                    </NavLink>
                  </>
                ) : null}
                <Button variant="secondary" onClick={() => void logout()}>
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <NavLink to="/signup" className={navClass}>
                  Sign up
                </NavLink>
                <NavLink to="/login" className={navClass}>
                  Sign in
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="site-main">
        {children}
      </main>
      <footer className="site-footer">
        <p>
          Maintainer{" "}
          <a href="https://github.com/sohaib1khan" target="_blank" rel="noreferrer">
            Sohaib Khan
          </a>
          {" · "}
          <a href="https://github.com/sohaib1khan/ArcadeHub" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </p>
      </footer>
    </>
  );
}

function navClass({ isActive }: { isActive: boolean }): string {
  return isActive ? "nav-link active" : "nav-link";
}
