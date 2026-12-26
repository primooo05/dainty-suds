import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, type AlertTone } from "./Alert";
import { Modal } from "./Modal";

const DEFAULT_DURATION_MS = 3500;

interface ToastEntry {
  id: number;
  tone: AlertTone;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  retryLabel?: string;
  cancelLabel?: string;
  onRetry?: () => void;
  onCancel?: () => void;
  sticky?: boolean;
}

interface ConfirmOptions {
  title: string;
  message: string;
  tone?: AlertTone;
  confirmLabel?: string;
  cancelLabel?: string;
}

interface ActionableOptions {
  title: string;
  message: string;
  tone?: AlertTone;
  actionLabel: string;
  onAction: () => void;
}

interface RetryOptions {
  title: string;
  message: string;
  onRetry: () => void;
  onCancel?: () => void;
}

export interface ToastApi {
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  question: (title: string, message?: string) => void;
  actionable: (options: ActionableOptions) => void;
  errorWithRetry: (options: RetryOptions) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

/**
 * Global notification & confirmation provider matching reference `NotificationMFX.java`:
 * - Top-right auto-dismissing toast stack (3.5s) for status notifications.
 * - Centered accessible confirmation dialog (Yes `#4CAF50` / No `#757575`).
 * - Actionable and Error-with-Retry notification cards.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null,
  );
  const nextId = useRef(1);
  const timers = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissAll = useCallback(() => {
    for (const timer of timers.current.values()) {
      window.clearTimeout(timer);
    }
    timers.current.clear();
    setToasts([]);
  }, []);

  useEffect(() => dismissAll, [dismissAll]);

  const push = useCallback(
    (entry: Omit<ToastEntry, "id">) => {
      const id = nextId.current++;
      setToasts((prev) => [...prev, { ...entry, id }]);
      if (!entry.sticky) {
        const timer = window.setTimeout(() => dismiss(id), DEFAULT_DURATION_MS);
        timers.current.set(id, timer);
      }
      return id;
    },
    [dismiss],
  );

  const resolveConfirm = useCallback((answer: boolean) => {
    setPendingConfirm((current) => {
      if (current) current.resolve(answer);
      return null;
    });
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (title, message) => push({ tone: "success", title, message }),
      error: (title, message) => push({ tone: "error", title, message }),
      warning: (title, message) => push({ tone: "warning", title, message }),
      info: (title, message) => push({ tone: "info", title, message }),
      question: (title, message) => push({ tone: "question", title, message }),
      actionable: ({ title, message, tone = "info", actionLabel, onAction }) =>
        push({
          tone,
          title,
          message,
          actionLabel,
          onAction,
          cancelLabel: "Dismiss",
          sticky: true,
        }),
      errorWithRetry: ({ title, message, onRetry, onCancel }) =>
        push({
          tone: "error",
          title,
          message,
          retryLabel: "Retry",
          cancelLabel: "Cancel",
          onRetry,
          onCancel,
          sticky: true,
        }),
      confirm: (options) =>
        new Promise<boolean>((resolve) => {
          setPendingConfirm({ ...options, resolve });
        }),
      dismissAll,
    }),
    [push, dismissAll],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      {/* Top-right toast stack (matches NotificationMFX default position) */}
      <div
        aria-live="polite"
        className="fixed top-5 right-5 z-[70] flex flex-col gap-3 w-[min(420px,calc(100vw-2.5rem))] pointer-events-none"
      >
        {toasts.map((t) => {
          const hasButtons = Boolean(t.actionLabel || t.retryLabel);
          return (
            <div key={t.id} className="pointer-events-auto">
              <Alert
                tone={t.tone}
                variant="toast"
                title={t.title}
                onDismiss={() => dismiss(t.id)}
                actions={
                  hasButtons ? (
                    <>
                      {t.cancelLabel && (
                        <button
                          type="button"
                          onClick={() => {
                            dismiss(t.id);
                            t.onCancel?.();
                          }}
                          className="appearance-none border-0 rounded px-4 py-2 text-[13px] font-semibold text-white bg-[#757575] hover:bg-[#616161] cursor-pointer min-w-[80px]"
                        >
                          {t.cancelLabel}
                        </button>
                      )}
                      {t.actionLabel && (
                        <button
                          type="button"
                          onClick={() => {
                            dismiss(t.id);
                            t.onAction?.();
                          }}
                          className="appearance-none border-0 rounded px-4 py-2 text-[13px] font-semibold text-white bg-[#2196F3] hover:bg-[#1976D2] cursor-pointer min-w-[80px]"
                        >
                          {t.actionLabel}
                        </button>
                      )}
                      {t.retryLabel && (
                        <button
                          type="button"
                          onClick={() => {
                            dismiss(t.id);
                            t.onRetry?.();
                          }}
                          className="appearance-none border-0 rounded px-4 py-2 text-[13px] font-semibold text-white bg-[#F44336] hover:bg-[#d32f2f] cursor-pointer min-w-[80px]"
                        >
                          {t.retryLabel}
                        </button>
                      )}
                    </>
                  ) : undefined
                }
              >
                {t.message ?? ""}
              </Alert>
            </div>
          );
        })}
      </div>

      {/* Centered confirmation dialog matching NotificationMFX.showConfirmationIn */}
      <Modal
        open={pendingConfirm !== null}
        onOpenChange={(open) => {
          if (!open) resolveConfirm(false);
        }}
        className="max-w-[420px] p-0 border-0 bg-transparent shadow-none"
      >
        {pendingConfirm && (
          <Alert
            tone={pendingConfirm.tone ?? "warning"}
            variant="toast"
            title={pendingConfirm.title}
            actions={
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => resolveConfirm(false)}
                  className="appearance-none border-0 rounded px-4 py-2 text-[13px] font-semibold text-white bg-[#757575] hover:bg-[#616161] cursor-pointer min-w-[80px]"
                >
                  {pendingConfirm.cancelLabel ?? "No"}
                </button>
                <button
                  type="button"
                  onClick={() => resolveConfirm(true)}
                  className="appearance-none border-0 rounded px-4 py-2 text-[13px] font-semibold text-white bg-[#4CAF50] hover:bg-[#388E3C] cursor-pointer min-w-[80px]"
                >
                  {pendingConfirm.confirmLabel ?? "Yes"}
                </button>
              </div>
            }
          >
            {pendingConfirm.message}
          </Alert>
        )}
      </Modal>
    </ToastContext.Provider>
  );
}

/** Hook for firing NotificationMFX-styled toasts, retry cards, and confirmation dialogs. */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a <ToastProvider>.");
  }
  return ctx;
}
