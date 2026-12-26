import { type FormEvent, useState } from "react";
import { commands, type Session } from "../../bindings";
import { AuthLayout } from "./AuthLayout";
import { getDevPreviewSession, shouldValidateAuth } from "./authValidation";

interface LoginPageProps {
  onSuccess: (session: Session) => void;
}

const labelClass =
  "flex flex-col gap-1.5 text-[13px] font-bold text-black/[0.54]";
const fieldWrapperClass =
  "rounded-[28px] p-[2px] bg-[linear-gradient(to_left,#f3a0ad,#cca1c982)] transition-shadow duration-200 focus-within:bg-[#f19fac] focus-within:shadow-[0_0_25px_rgba(241,159,172,0.55)]";
const inputClass =
  "w-full rounded-[26px] bg-white px-4 py-3 text-[13px] font-normal text-[#333333] placeholder:text-black/35 border-0 outline-none";
const submitBtnClass =
  "mx-auto mt-3 w-full max-w-[266px] h-[52px] appearance-none border-0 rounded-[23px] px-6 text-[15px] font-bold text-white bg-[linear-gradient(to_right,#f3a0ad,#b890b8)] shadow-[0_0_25px_rgba(241,159,172,0.55)] cursor-pointer transition-all duration-200 hover:not-disabled:rounded-[35px] hover:not-disabled:bg-[linear-gradient(to_left,#f3a0ad,#cca1c982)] disabled:opacity-60 disabled:cursor-not-allowed";

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enforceRules = shouldValidateAuth();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const previewSession = getDevPreviewSession();
    if (previewSession) {
      onSuccess(previewSession);
      return;
    }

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
    <AuthLayout>
      <header className="mb-6">
        <h1 className="m-0 text-[46px] font-black leading-none tracking-tight text-[#16243b]">
          LOGIN
        </h1>
        <p className="m-0 mt-2 text-[15px] text-[#333333]">
          Welcome back! Please login to your account.
        </p>
      </header>

      {error && (
        <div
          className="px-4 py-3 rounded-2xl text-sm mb-4 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]"
          role="alert"
        >
          {error}
        </div>
      )}

      <form
        className="flex flex-col gap-4"
        noValidate={!enforceRules}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <label className={labelClass}>
          <span>Email Address</span>
          <div className={fieldWrapperClass}>
            <input
              type={enforceRules ? "email" : "text"}
              required={enforceRules}
              placeholder="Enter your email"
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
        </label>

        <label className={labelClass}>
          <span>Password</span>
          <div className={fieldWrapperClass}>
            <input
              type="password"
              required={enforceRules}
              placeholder="Enter your password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
        </label>

        <button type="submit" className={submitBtnClass} disabled={submitting}>
          {submitting ? "Signing in..." : "Login Now"}
        </button>
      </form>
    </AuthLayout>
  );
}
