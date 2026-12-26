import { type FormEvent, useState } from "react";
import { commands, type Session } from "../../bindings";
import { Alert, Button, Field, Input } from "../../components/ui";
import { AuthLayout } from "./AuthLayout";
import { getDevPreviewSession, shouldValidateAuth } from "./authValidation";

interface LoginPageProps {
  onSuccess: (session: Session) => void;
}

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
        <Alert tone="error" variant="auth" className="mb-4">
          {error}
        </Alert>
      )}

      <form
        className="flex flex-col gap-4"
        noValidate={!enforceRules}
        onSubmit={(e) => void handleSubmit(e)}
      >
        <Field label="Email Address" variant="auth">
          <Input
            variant="auth"
            type={enforceRules ? "email" : "text"}
            required={enforceRules}
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </Field>

        <Field label="Password" variant="auth">
          <Input
            variant="auth"
            type="password"
            required={enforceRules}
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </Field>

        <Button
          type="submit"
          variant="auth"
          className="mx-auto mt-3"
          disabled={submitting}
        >
          {submitting ? "Signing in..." : "Login Now"}
        </Button>
      </form>
    </AuthLayout>
  );
}
