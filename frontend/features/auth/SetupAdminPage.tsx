import { type FormEvent, useState } from "react";
import { commands, type Session } from "../../bindings";

interface SetupAdminPageProps {
  onSuccess: (session: Session) => void;
}

export function SetupAdminPage({ onSuccess }: SetupAdminPageProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await commands.setupInitialAdmin({
        email,
        first_name: firstName,
        last_name: lastName,
        password,
      });
      if (result.status === "ok") {
        onSuccess(result.data);
      } else {
        setError(result.error.message);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create admin account.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen grid place-items-center p-6">
      <section className="w-full max-w-[440px] bg-white border border-[#d9e2ef] rounded-2xl p-7 shadow-[0_12px_32px_rgba(22,36,59,0.08)]">
        <header className="mb-5">
          <div className="inline-block px-2.5 py-1 rounded-full bg-[#e3f1ff] text-[#1055a1] text-xs font-semibold mb-2.5">
            First-Run Setup
          </div>
          <h1>Create Admin Account</h1>
          <p className="m-0 text-[#54657e] text-sm">
            Set up the initial administrator for Dainty Suds POS.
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
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-[#30425c]">
              <span>First Name</span>
              <input
                type="text"
                required
                className="w-full px-3 py-[9px] border border-[#c6d3e3] rounded-lg font-normal bg-white focus:outline-2 focus:outline-[#9ec5f0] focus:border-[#1055a1]"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                autoComplete="given-name"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-[#30425c]">
              <span>Last Name</span>
              <input
                type="text"
                required
                className="w-full px-3 py-[9px] border border-[#c6d3e3] rounded-lg font-normal bg-white focus:outline-2 focus:outline-[#9ec5f0] focus:border-[#1055a1]"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                autoComplete="family-name"
              />
            </label>
          </div>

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
            <span>Password (min. 8 characters)</span>
            <input
              type="password"
              required
              minLength={8}
              className="w-full px-3 py-[9px] border border-[#c6d3e3] rounded-lg font-normal bg-white focus:outline-2 focus:outline-[#9ec5f0] focus:border-[#1055a1]"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-[#30425c]">
            <span>Confirm Password</span>
            <input
              type="password"
              required
              minLength={8}
              className="w-full px-3 py-[9px] border border-[#c6d3e3] rounded-lg font-normal bg-white focus:outline-2 focus:outline-[#9ec5f0] focus:border-[#1055a1]"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>

          <button
            type="submit"
            className="w-full appearance-none border-0 rounded-lg px-4 py-2.5 text-sm font-semibold text-white bg-[#1055a1] cursor-pointer hover:not-disabled:bg-[#0c4584] disabled:opacity-60 disabled:cursor-not-allowed"
            disabled={submitting}
          >
            {submitting ? "Creating account..." : "Create Admin & Sign In"}
          </button>
        </form>
      </section>
    </main>
  );
}
