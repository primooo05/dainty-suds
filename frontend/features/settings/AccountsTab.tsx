import { useMemo } from "react";
import type { Role, Session, UserRow } from "@/bindings";
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  type DataTableColumnDef,
  Field,
  Input,
  Modal,
  Select,
} from "@/components/ui";
import { useAccounts } from "./useAccounts";

interface AccountsTabProps {
  session: Session;
}

export function AccountsTab({ session }: AccountsTabProps) {
  const {
    users,
    loading,
    modal,
    saving,
    form,
    setField,
    openCreate,
    openEdit,
    openPassword,
    closeModal,
    handleCreate,
    handleEdit,
    handleChangePassword,
    handleToggleActive,
  } = useAccounts(session);

  const columns = useMemo<DataTableColumnDef<UserRow>[]>(
    () => [
      {
        id: "name",
        accessorFn: (user) =>
          [user.first_name, user.last_name].filter(Boolean).join(" ") || "—",
        header: "Name",
        cell: ({ row }) => {
          const user = row.original;
          return (
            <span>
              {[user.first_name, user.last_name].filter(Boolean).join(" ") ||
                "—"}
              {user.id === session.user_id && (
                <Badge tone="neutral" className="ml-1.5">
                  You
                </Badge>
              )}
            </span>
          );
        },
      },
      { accessorKey: "email", header: "Email" },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) => <Badge>{row.original.role}</Badge>,
      },
      {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => (
          <Badge tone={row.original.is_active ? "success" : "danger"}>
            {row.original.is_active ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const user = row.original;
          return (
            <div className="flex gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openEdit(user)}
              >
                Edit
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openPassword(user)}
              >
                Password
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={user.id === session.user_id && user.is_active}
                onClick={() => void handleToggleActive(user)}
              >
                {user.is_active ? "Deactivate" : "Activate"}
              </Button>
            </div>
          );
        },
      },
    ],
    [handleToggleActive, openEdit, openPassword, session.user_id],
  );

  return (
    <Card>
      <div className="flex items-center justify-between gap-4 mb-[18px]">
        <div>
          <h2>Accounts</h2>
          <p className="m-0 text-[#54657e] text-sm">
            Manage administrator and cashier access.
          </p>
        </div>
        <Button onClick={openCreate}>+ New Account</Button>
      </div>

      {loading ? (
        <Alert tone="info" className="mb-3.5">
          Loading accounts...
        </Alert>
      ) : (
        <DataTable
          data={users}
          columns={columns}
          emptyMessage="No accounts found."
        />
      )}

      <Modal
        open={modal.kind !== "none"}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        {modal.kind === "create" && (
          <form
            className="flex flex-col gap-3.5 mt-3.5"
            onSubmit={(e) => void handleCreate(e)}
          >
            <h3>Create Account</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="First Name">
                <Input
                  required
                  value={form.firstName}
                  onChange={(e) => setField({ firstName: e.target.value })}
                />
              </Field>
              <Field label="Last Name">
                <Input
                  required
                  value={form.lastName}
                  onChange={(e) => setField({ lastName: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Email">
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setField({ email: e.target.value })}
              />
            </Field>
            <Field label="Role">
              <Select
                value={form.role}
                onChange={(e) => setField({ role: e.target.value as Role })}
              >
                <option value="CASHIER">CASHIER</option>
                <option value="ADMIN">ADMIN</option>
              </Select>
            </Field>
            <Field label="Password (min. 8 characters)">
              <Input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setField({ password: e.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-2.5 mt-2">
              <Button variant="secondary" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Create"}
              </Button>
            </div>
          </form>
        )}

        {modal.kind === "edit" && (
          <form
            className="flex flex-col gap-3.5 mt-3.5"
            onSubmit={(e) => void handleEdit(e)}
          >
            <h3>Edit Account</h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="First Name">
                <Input
                  required
                  value={form.firstName}
                  onChange={(e) => setField({ firstName: e.target.value })}
                />
              </Field>
              <Field label="Last Name">
                <Input
                  required
                  value={form.lastName}
                  onChange={(e) => setField({ lastName: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Email">
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setField({ email: e.target.value })}
              />
            </Field>
            <Field label="Role">
              <Select
                value={form.role}
                onChange={(e) => setField({ role: e.target.value as Role })}
              >
                <option value="CASHIER">CASHIER</option>
                <option value="ADMIN">ADMIN</option>
              </Select>
            </Field>
            <div className="flex justify-end gap-2.5 mt-2">
              <Button variant="secondary" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        )}

        {modal.kind === "password" && (
          <form
            className="flex flex-col gap-3.5 mt-3.5"
            onSubmit={(e) => void handleChangePassword(e)}
          >
            <h3>Change Password — {modal.user.email}</h3>
            {modal.user.id === session.user_id && (
              <Field label="Current Password">
                <Input
                  type="password"
                  required
                  value={form.currentPassword}
                  onChange={(e) =>
                    setField({ currentPassword: e.target.value })
                  }
                />
              </Field>
            )}
            <Field label="New Password (min. 8 characters)">
              <Input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setField({ password: e.target.value })}
              />
            </Field>
            <div className="flex justify-end gap-2.5 mt-2">
              <Button variant="secondary" onClick={closeModal}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Updating..." : "Update Password"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}
