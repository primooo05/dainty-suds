import { useCallback, useEffect, useState } from "react";
import { commands, type Session } from "./bindings";
import { AppShell } from "./components/layout/AppShell";
import { LoginPage } from "./features/auth/LoginPage";
import { SetupAdminPage } from "./features/auth/SetupAdminPage";

type AppGate =
  | { kind: "loading" }
  | { kind: "setup" }
  | { kind: "login" }
  | { kind: "authenticated"; session: Session }
  | { kind: "error"; message: string };

/**
 * Phase 1 View root.
 * Pure display layer: gates startup via typed IPC (`frontend/bindings.ts`).
 */
export default function App() {
  const [gate, setGate] = useState<AppGate>({ kind: "loading" });
  const [dbStatus, setDbStatus] = useState("DB: checking...");

  const bootstrap = useCallback(async () => {
    setGate({ kind: "loading" });
    try {
      const [healthRes, sessionRes] = await Promise.all([
        commands.pingDb(),
        commands.getCurrentSession(),
      ]);

      if (healthRes.status === "ok") {
        setDbStatus(`DB: ${healthRes.data.status}`);
      } else {
        setDbStatus("DB: unavailable");
      }

      if (sessionRes.status === "ok" && sessionRes.data) {
        setGate({ kind: "authenticated", session: sessionRes.data });
        return;
      }

      const setupRes = await commands.needsInitialSetup();
      if (setupRes.status !== "ok") {
        setGate({ kind: "error", message: setupRes.error.message });
        return;
      }

      setGate(setupRes.data ? { kind: "setup" } : { kind: "login" });
    } catch (err) {
      setGate({
        kind: "error",
        message: err instanceof Error ? err.message : "IPC request failed.",
      });
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const handleLogout = useCallback(async () => {
    await commands.logout();
    setGate({ kind: "login" });
  }, []);

  if (gate.kind === "loading") {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <p className="px-3.5 py-3 rounded-[10px] text-sm mb-3.5 bg-[#f0f4f9] text-[#3d506b]">
          Starting Dainty Suds...
        </p>
      </main>
    );
  }

  if (gate.kind === "error") {
    return (
      <main className="min-h-screen grid place-items-center p-6">
        <section className="w-full max-w-[440px] bg-white border border-[#d9e2ef] rounded-2xl p-7 shadow-[0_12px_32px_rgba(22,36,59,0.08)]">
          <div
            className="px-3.5 py-3 rounded-[10px] text-sm mb-3.5 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]"
            role="alert"
          >
            <strong>Startup failed</strong>
            <p className="mt-1.5 mb-0">{gate.message}</p>
          </div>
          <button
            type="button"
            className="w-full appearance-none border-0 rounded-lg px-4 py-2.5 text-sm font-semibold text-white bg-[#1055a1] cursor-pointer hover:not-disabled:bg-[#0c4584] disabled:opacity-60 disabled:cursor-not-allowed"
            onClick={() => void bootstrap()}
          >
            Retry
          </button>
        </section>
      </main>
    );
  }

  if (gate.kind === "setup") {
    return (
      <SetupAdminPage
        onSuccess={(session) => setGate({ kind: "authenticated", session })}
      />
    );
  }

  if (gate.kind === "login") {
    return (
      <LoginPage
        onSuccess={(session) => setGate({ kind: "authenticated", session })}
      />
    );
  }

  return (
    <AppShell
      session={gate.session}
      dbStatus={dbStatus}
      onLogout={() => void handleLogout()}
    />
  );
}
