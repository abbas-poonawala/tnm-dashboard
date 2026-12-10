
import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/button";
import ThemeToggle from "../components/ThemeToggle";

export default function Login() {
  const { status, login } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (status === "checking") {
    return <div className="login-loading">Checking access...</div>;
  }

  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <ThemeToggle className="login-theme-toggle" />

      <section className="login-panel">
        <div className="login-brand-mark">
          <span className="login-brand-logo" role="img" aria-label="TNM logo" />
        </div>

        <p className="login-eyebrow">THREADS & MORE</p>
        <h1 className="login-heading">Welcome back</h1>
        <p className="login-description">
          Sign in to access your management workspace.
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          <label className="login-label" htmlFor="username">
            Username
          </label>
          <input
            className="login-input"
            id="username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter your username"
            required
          />

          <label className="login-label" htmlFor="password">
            Password
          </label>
          <input
            className="login-input"
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
          />

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <Button
            className="login-submit"
            type="submit"
            size="sm"
            disabled={submitting || !username.trim() || !password}
          >
            {submitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <p className="login-footer">TNM Management Workspace</p>
      </section>
    </main>
  );
}
