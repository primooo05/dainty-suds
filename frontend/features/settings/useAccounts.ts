import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  commands,
  type Role,
  type Session,
  type UserRow,
} from "../../bindings";

export type ModalState =
  | { kind: "none" }
  | { kind: "create" }
  | { kind: "edit"; user: UserRow }
  | { kind: "password"; user: UserRow };

export function useAccounts(session: Session) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const [saving, setSaving] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("CASHIER");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await commands.listUsers();
      if (res.status === "ok") {
        setUsers(res.data);
      } else {
        setError(res.error.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openCreate = () => {
    setFirstName("");
    setLastName("");
    setEmail("");
    setRole("CASHIER");
    setPassword("");
    setError(null);
    setNotice(null);
    setModal({ kind: "create" });
  };

  const openEdit = (user: UserRow) => {
    setFirstName(user.first_name ?? "");
    setLastName(user.last_name ?? "");
    setEmail(user.email);
    setRole(user.role);
    setError(null);
    setNotice(null);
    setModal({ kind: "edit", user });
  };

  const openPassword = (user: UserRow) => {
    setCurrentPassword("");
    setPassword("");
    setError(null);
    setNotice(null);
    setModal({ kind: "password", user });
  };

  const closeModal = () => setModal({ kind: "none" });

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await commands.createUser({
        email,
        first_name: firstName,
        last_name: lastName,
        role,
        password,
      });
      if (res.status === "ok") {
        setNotice(`Account created for ${res.data.email}.`);
        closeModal();
        await loadUsers();
      } else {
        setError(res.error.message);
      }
    } catch (err) {
      setError(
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
    setError(null);
    try {
      const res = await commands.updateUser({
        id: modal.user.id,
        email,
        first_name: firstName,
        last_name: lastName,
        role,
      });
      if (res.status === "ok") {
        setNotice(`Updated account for ${res.data.email}.`);
        closeModal();
        await loadUsers();
      } else {
        setError(res.error.message);
      }
    } catch (err) {
      setError(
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
    setError(null);
    try {
      const isSelf = modal.user.id === session.user_id;
      const res = await commands.changePassword({
        user_id: modal.user.id,
        current_password: isSelf ? currentPassword : null,
        new_password: password,
      });
      if (res.status === "ok") {
        setNotice(`Password updated for ${modal.user.email}.`);
        closeModal();
      } else {
        setError(res.error.message);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to change password.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (user: UserRow) => {
    setError(null);
    setNotice(null);
    try {
      const res = await commands.setUserActive(user.id, !user.is_active);
      if (res.status === "ok") {
        setNotice(
          `${res.data.email} is now ${res.data.is_active ? "active" : "deactivated"}.`,
        );
        await loadUsers();
      } else {
        setError(res.error.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  return {
    users,
    loading,
    error,
    notice,
    modal,
    saving,
    firstName,
    setFirstName,
    lastName,
    setLastName,
    email,
    setEmail,
    role,
    setRole,
    password,
    setPassword,
    currentPassword,
    setCurrentPassword,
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
