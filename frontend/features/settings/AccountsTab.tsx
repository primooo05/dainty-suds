import type { Role, Session } from "../../bindings";
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  Table,
  Td,
  Th,
} from "../../components/ui";
import { useAccounts } from "./useAccounts";

interface AccountsTabProps {
  session: Session;
}

export function AccountsTab({ session }: AccountsTabProps) {
  const {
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
    openCreate,
    openEdit,
    openPassword,
    closeModal,
    handleCreate,
    handleEdit,
    handleChangePassword,
    handleToggleActive,
  } = useAccounts(session);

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

      {error && (
        <Alert tone="error" className="mb-3.5">
          {error}
        </Alert>
      )}
      {notice && (
        <Alert tone="success" className="mb-3.5">
          {notice}
        </Alert>
      )}

      {loading ? (
        <Alert tone="info" className="mb-3.5">
          Loading accounts...
        </Alert>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Email</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <Td>
                  {[user.first_name, user.last_name]
                    .filter(Boolean)
                    .join(" ") || "—"}
                  {user.id === session.user_id && (
                    <Badge tone="neutral" className="ml-1.5">
                      You
                    </Badge>
                  )}
                </Td>
                <Td>{user.email}</Td>
                <Td>
                  <Badge>{user.role}</Badge>
                </Td>
                <Td>
                  <Badge tone={user.is_active ? "success" : "danger"}>
                    {user.is_active ? "Active" : "Inactive"}
                  </Badge>
                </Td>
                <Td className="flex gap-1.5">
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
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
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
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </Field>
              <Field label="Last Name">
                <Input
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Email">
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Role">
              <Select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </Field>
              <Field label="Last Name">
                <Input
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Email">
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Role">
              <Select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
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
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </Field>
            )}
            <Field label="New Password (min. 8 characters)">
              <Input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
