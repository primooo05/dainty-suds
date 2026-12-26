import { type FormEvent, useState } from "react";
import { commands, type Session } from "../../bindings";
import { AuthLayout } from "./AuthLayout";
import { getDevPreviewSession, shouldValidateAuth } from "./authValidation";

interface SetupAdminPageProps {
  onSuccess: (session: Session) => void;
}

const labelClass =
  "flex flex-col gap-1.5 text-[13px] font-bold text-black/[0.54]";
const fieldWrapperClass =
  "rounded-[28px] p-[2px] bg-[linear-gradient(to_left,#f3a0ad,#cca1c982)] transition-shadow duration-200 focus-within:bg-[#f19fac] focus-within:shadow-[0_0_25px_rgba(241,159,172,0.55)]";
const inputClass =
  "w-full rounded-[26px] bg-white px-4 py-2.5 text-[13px] font-normal text-[#333333] placeholder:text-black/35 border-0 outline-none";
const submitBtnClass =
  "mx-auto mt-2 w-full max-w-[266px] h-[52px] appearance-none border-0 rounded-[23px] px-6 text-[15px] font-bold text-white bg-[linear-gradient(to_right,#f3a0ad,#b890b8)] shadow-[0_0_25px_rgba(241,159,172,0.55)] cursor-pointer transition-all duration-200 hover:not-disabled:rounded-[35px] hover:not-disabled:bg-[linear-gradient(to_left,#f3a0ad,#cca1c982)] disabled:opacity-60 disabled:cursor-not-allowed";

export function SetupAdminPage({ onSuccess }: SetupAdminPageProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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

    if (enforceRules && password !== confirmPassword) {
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
    <AuthLayout>
      <header className="mb-5">
        <div className="inline-block px-2.5 py-1 rounded-full bg-[#fce7ec] text-[#a94d66] text-xs font-bold mb-2">
          First-Run Setup
        </div>
        <h1 className="m-0 text-[36px] font-black leading-none tracking-tight text-[#16243b]">
          CREATE ADMIN
        </h1>
        <p className="m-0 mt-2 text-[14px] text-[#333333]">
          Set up the initial administrator for Dainty Suds.
        </p>
      </header>

      {error && (
        <div
          className="px-4 py-3 rounded-2xl text-sm mb-3.5 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]"
          role="alert"
        >
          {error}
        </div>
      )}

      <form
        className="flex flex-col gap-3"
        noValidate={!enforceRules}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            <span>First Name</span>
            <div className={fieldWrapperClass}>
              <input
                type="text"
                required={enforceRules}
                placeholder="First name"
                className={inputClass}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                autoComplete="given-name"
              />
            </div>
          </label>
          <label className={labelClass}>
            <span>Last Name</span>
            <div className={fieldWrapperClass}>
              <input
                type="text"
                required={enforceRules}
                placeholder="Last name"
                className={inputClass}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                autoComplete="family-name"
              />
            </div>
          </label>
        </div>

        <label className={labelClass}>
          <span>Email Address</span>
          <div className={fieldWrapperClass}>
            <input
              type={enforceRules ? "email" : "text"}
              required={enforceRules}
              placeholder="Enter admin email"
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
        </label>

        <label className={labelClass}>
          <span>Password (min. 8 characters)</span>
          <div className={fieldWrapperClass}>
            <input
              type="password"
              required={enforceRules}
              minLength={enforceRules ? 8 : undefined}
              placeholder="Enter password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
        </label>

        <label className={labelClass}>
          <span>Confirm Password</span>
          <div className={fieldWrapperClass}>
            <input
              type="password"
              required={enforceRules}
              minLength={enforceRules ? 8 : undefined}
              placeholder="Confirm password"
              className={inputClass}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
        </label>

        <button type="submit" className={submitBtnClass} disabled={submitting}>
          {submitting ? "Creating account..." : "Create Admin"}
        </button>
      </form>
    </AuthLayout>
  );
}
