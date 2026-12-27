import {
  type FormEvent,
  useCallback,
  useEffect,
  useReducer,
  useState,
} from "react";
import { commands, type Role, type Session, type UserRow } from "@/bindings";
import { useToast } from "@/components/ui";
import { domainEvents } from "@/lib/domainEvents";

export type ModalState =
  | { kind: "none" }
  | { kind: "create" }
  | { kind: "edit"; user: UserRow }
  | { kind: "password"; user: UserRow };

interface AccountFormState {
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  password: string;
  currentPassword: string;
}

const INITIAL_FORM: AccountFormState = {
  firstName: "",
  lastName: "",
  email: "",
  role: "CASHIER",
  password: "",
  currentPassword: "",
};

type FormAction =
  | { type: "RESET"; patch?: Partial<AccountFormState> }
  | { type: "SET_FIELD"; patch: Partial<AccountFormState> };

function formReducer(
  state: AccountFormState,
  action: FormAction,
): AccountFormState {
  switch (action.type) {
    case "RESET":
      return { ...INITIAL_FORM, ...action.patch };
    case "SET_FIELD":
      return { ...state, ...action.patch };
  }
}

function upsertUser(list: UserRow[], row: UserRow): UserRow[] {
  const idx = list.findIndex((item) => item.id === row.id);
  if (idx === -1) return [...list, row];
  const next = list.slice();
  next[idx] = row;
  return next;
}

export function useAccounts(session: Session) {
  const toast = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const [saving, setSaving] = useState(false);
  const [form, dispatch] = useReducer(formReducer, INITIAL_FORM);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await commands.listUsers();
      if (res.status === "ok") {
        setUsers(res.data);
      } else {
        toast.error("Load Failed", res.error.message);
      }
    } catch (err) {
      toast.error(
        "Load Failed",
        err instanceof Error ? err.message : "Failed to load accounts.",
      );
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const setField = useCallback((patch: Partial<AccountFormState>) => {
    dispatch({ type: "SET_FIELD", patch });
  }, []);

  const openCreate = useCallback(() => {
    dispatch({ type: "RESET" });
    setModal({ kind: "create" });
  }, []);

  const openEdit = useCallback((user: UserRow) => {
    dispatch({
      type: "RESET",
      patch: {
        firstName: user.first_name ?? "",
        lastName: user.last_name ?? "",
        email: user.email,
        role: user.role,
      },
    });
    setModal({ kind: "edit", user });
  }, []);

  const openPassword = useCallback((user: UserRow) => {
    dispatch({ type: "RESET" });
    setModal({ kind: "password", user });
  }, []);

  const closeModal = useCallback(() => setModal({ kind: "none" }), []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await commands.createUser({
        email: form.email,
        first_name: form.firstName,
        last_name: form.lastName,
        role: form.role,
        password: form.password,
      });
      if (res.status === "ok") {
        setUsers((prev) => upsertUser(prev, res.data));
        domainEvents.emit("audit_logs");
        toast.success(
          "Account Created",
          `Account created for ${res.data.email}.`,
        );
        closeModal();
      } else {
        toast.error("Create Failed", res.error.message);
      }
    } catch (err) {
      toast.error(
        "Create Failed",
        err instanceof Error ? err.message : "Failed to create account.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (modal.kind !== "edit") return;
    setSaving(true);
    try {
      const res = await commands.updateUser({
        id: modal.user.id,
        email: form.email,
        first_name: form.firstName,
        last_name: form.lastName,
        role: form.role,
      });
      if (res.status === "ok") {
        setUsers((prev) => upsertUser(prev, res.data));
        domainEvents.emit("audit_logs");
        if (res.data.id === session.user_id) {
          domainEvents.emit("session");
        }
        toast.success(
          "Account Updated",
          `Updated account for ${res.data.email}.`,
        );
        closeModal();
      } else {
        toast.error("Update Failed", res.error.message);
      }
    } catch (err) {
      toast.error(
        "Update Failed",
        err instanceof Error ? err.message : "Failed to update account.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (modal.kind !== "password") return;
    setSaving(true);
    try {
      const isSelf = modal.user.id === session.user_id;
      const res = await commands.changePassword({
        user_id: modal.user.id,
        current_password: isSelf ? form.currentPassword : null,
        new_password: form.password,
      });
      if (res.status === "ok") {
        toast.success(
          "Password Updated",
          `Password updated for ${modal.user.email}.`,
        );
        closeModal();
      } else {
        toast.error("Update Failed", res.error.message);
      }
    } catch (err) {
      toast.error(
        "Update Failed",
        err instanceof Error ? err.message : "Failed to change password.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = useCallback(
    async (user: UserRow) => {
      if (user.is_active) {
        const confirmed = await toast.confirm({
          title: "Deactivate Account?",
          message: `${user.email} will no longer be able to sign in until reactivated.`,
          tone: "warning",
          confirmLabel: "Yes",
          cancelLabel: "No",
        });
        if (!confirmed) return;
      }
      try {
        const res = await commands.setUserActive(user.id, !user.is_active);
        if (res.status === "ok") {
          setUsers((prev) => upsertUser(prev, res.data));
          toast.success(
            "Status Updated",
            `${res.data.email} is now ${res.data.is_active ? "active" : "deactivated"}.`,
          );
        } else {
          toast.error("Update Failed", res.error.message);
        }
      } catch (err) {
        toast.error(
          "Update Failed",
          err instanceof Error ? err.message : "Failed to update status.",
        );
      }
    },
    [toast],
  );

  return {
    users,
    loading,
    modal,
    saving,
    form,
    setField,
    loadUsers,
    openCreate,
    openEdit,
    openPassword,
    closeModal,
    handleCreate,
    handleEdit,
    handleChangePassword,
    handleToggleActive,
  };
}
