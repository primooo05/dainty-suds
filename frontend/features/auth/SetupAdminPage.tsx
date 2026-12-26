import { type FormEvent, useState } from "react";
import { commands, type Session } from "../../bindings";
import { Alert, Badge, Button, Field, Input } from "../../components/ui";
import { AuthLayout } from "./AuthLayout";
import { getDevPreviewSession, shouldValidateAuth } from "./authValidation";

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
        <Badge tone="rose" className="px-2.5 py-1 text-xs mb-2">
          First-Run Setup
        </Badge>
        <h1 className="m-0 text-[36px] font-black leading-none tracking-tight text-[#16243b]">
          CREATE ADMIN
        </h1>
        <p className="m-0 mt-2 text-[14px] text-[#333333]">
          Set up the initial administrator for Dainty Suds.
        </p>
      </header>

      {error && (
        <Alert tone="error" variant="auth" className="mb-3.5">
          {error}
        </Alert>
      )}

      <form
        className="flex flex-col gap-3"
        noValidate={!enforceRules}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="First Name" variant="auth">
            <Input
              variant="auth"
              compact
              type="text"
              required={enforceRules}
              placeholder="First name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              autoComplete="given-name"
            />
          </Field>
          <Field label="Last Name" variant="auth">
            <Input
              variant="auth"
              compact
              type="text"
              required={enforceRules}
              placeholder="Last name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              autoComplete="family-name"
            />
          </Field>
        </div>

        <Field label="Email Address" variant="auth">
          <Input
            variant="auth"
            compact
            type={enforceRules ? "email" : "text"}
            required={enforceRules}
            placeholder="Enter admin email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </Field>

        <Field label="Password (min. 8 characters)" variant="auth">
          <Input
            variant="auth"
            compact
            type="password"
            required={enforceRules}
            minLength={enforceRules ? 8 : undefined}
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </Field>

        <Field label="Confirm Password" variant="auth">
          <Input
            variant="auth"
            compact
            type="password"
            required={enforceRules}
            minLength={enforceRules ? 8 : undefined}
            placeholder="Confirm password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
          />
        </Field>

        <Button
          type="submit"
          variant="auth"
          className="mx-auto mt-2"
          disabled={submitting}
        >
          {submitting ? "Creating account..." : "Create Admin"}
        </Button>
      </form>
    </AuthLayout>
  );
}
