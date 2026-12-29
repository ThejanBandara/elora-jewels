"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { EloraCrest } from "./EloraCrest";

export function AdminLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign-in failed.");
        setLoading(false);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
      setLoading(false);
    }
  };

  return (
    <main className="admin-login-shell">
      <div className="admin-login-card">
        <div style={{ textAlign: "center" }}>
          <EloraCrest size="lg" theme="dark" />
          <p
            style={{
              marginTop: "0.85rem",
              fontSize: "0.84rem",
              color: "var(--alabaster-400)",
            }}
          >
            Store Manager Portal • Inventory, Stock &amp; Orders
          </p>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: "hsla(4, 56%, 48%, 0.16)",
              border: "1px solid hsla(4, 56%, 58%, 0.35)",
              color: "hsl(4, 82%, 78%)",
              padding: "0.75rem 0.9rem",
              borderRadius: "var(--radius-xs)",
              fontSize: "0.83rem",
            }}
            id="admin-login-error"
          >
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "1.1rem" }}
        >
          <div className="form-group">
            <label
              htmlFor="admin-username-input"
              style={{
                fontSize: "0.73rem",
                fontWeight: 600,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "var(--alabaster-200)",
              }}
            >
              Email or Username
            </label>
            <input
              id="admin-username-input"
              type="text"
              required
              autoComplete="username"
              className="admin-dark-input"
              placeholder="admin@elorajewels.lk"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label
              htmlFor="admin-password-input"
              style={{
                fontSize: "0.73rem",
                fontWeight: 600,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "var(--alabaster-200)",
              }}
            >
              Password
            </label>
            <input
              id="admin-password-input"
              type="password"
              required
              autoComplete="current-password"
              className="admin-dark-input"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            type="submit"
            id="admin-login-submit-btn"
            className="btn-gold"
            disabled={loading}
            style={{ width: "100%", marginTop: "0.4rem" }}
          >
            <Lock size={15} />
            <span>{loading ? "Signing In..." : "Sign In to Admin Panel"}</span>
          </button>
        </form>

        <div
          style={{
            borderTop: "1px solid var(--obsidian-line)",
            paddingTop: "1.15rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: "0.8rem",
            color: "var(--alabaster-400)",
          }}
        >
          <Link
            href="/"
            id="back-to-storefront-link"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <ArrowLeft size={14} />
            <span>Return to Storefront</span>
          </Link>
          <span>Elora Jewels LK</span>
        </div>
      </div>
    </main>
  );
}
