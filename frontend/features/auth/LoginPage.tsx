import { type FormEvent, useState } from "react";
import { commands, type Session } from "../../bindings";

interface LoginPageProps {
  onSuccess: (session: Session) => void;
}

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await commands.login({ email, password });
      if (result.status === "ok") {
        onSuccess(result.data);
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen grid place-items-center p-6">
      <section className="w-full max-w-[440px] bg-white border border-[#d9e2ef] rounded-2xl p-7 shadow-[0_12px_32px_rgba(22,36,59,0.08)]">
        <header className="mb-5">
          <div className="inline-block px-2.5 py-1 rounded-full bg-[#e3f1ff] text-[#1055a1] text-xs font-semibold mb-2.5">
            Dainty Suds POS
          </div>
          <h1>Sign In</h1>
          <p className="m-0 text-[#54657e] text-sm">
            Enter your account credentials to continue.
          </p>
        </header>

        {error && (
          <div
            className="px-3.5 py-3 rounded-[10px] text-sm mb-3.5 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]"
            role="alert"
          >
            {error}
          </div>
        )}

        <form
          className="flex flex-col gap-3.5 mt-3.5"
          onSubmit={(e) => void handleSubmit(e)}
        >
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-[#30425c]">
            <span>Email Address</span>
            <input
              type="email"
              required
              className="w-full px-3 py-[9px] border border-[#c6d3e3] rounded-lg font-normal bg-white focus:outline-2 focus:outline-[#9ec5f0] focus:border-[#1055a1]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-[#30425c]">
            <span>Password</span>
            <input
              type="password"
              required
              className="w-full px-3 py-[9px] border border-[#c6d3e3] rounded-lg font-normal bg-white focus:outline-2 focus:outline-[#9ec5f0] focus:border-[#1055a1]"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>

          <button
            type="submit"
            className="w-full appearance-none border-0 rounded-lg px-4 py-2.5 text-sm font-semibold text-white bg-[#1055a1] cursor-pointer hover:not-disabled:bg-[#0c4584] disabled:opacity-60 disabled:cursor-not-allowed"
            disabled={submitting}
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </section>
    </main>
  );
}
