import type { Role, Session } from "../../bindings";
import { useAccounts } from "./useAccounts";

interface AccountsTabProps {
  session: Session;
}

const fieldClass =
  "flex flex-col gap-1.5 text-[13px] font-semibold text-[#30425c]";
const inputClass =
  "w-full px-3 py-[9px] border border-[#c6d3e3] rounded-lg font-normal bg-white focus:outline-2 focus:outline-[#9ec5f0] focus:border-[#1055a1]";
const btnPrimaryClass =
  "appearance-none border-0 rounded-lg px-4 py-2.5 text-sm font-semibold text-white bg-[#1055a1] cursor-pointer hover:not-disabled:bg-[#0c4584] disabled:opacity-60 disabled:cursor-not-allowed";
const btnSecondaryClass =
  "appearance-none border-0 rounded-lg px-4 py-2.5 text-sm font-semibold bg-[#eef3f9] text-[#1c314f] cursor-pointer hover:not-disabled:bg-[#dde7f3] disabled:opacity-60 disabled:cursor-not-allowed";
const btnSecondarySmClass =
  "appearance-none border-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-[#eef3f9] text-[#1c314f] cursor-pointer hover:not-disabled:bg-[#dde7f3] disabled:opacity-60 disabled:cursor-not-allowed";
const thClass =
  "text-left px-2.5 py-3 border-b border-[#e6edf5] text-xs uppercase tracking-[0.03em] text-[#5f718a]";
const tdClass = "text-left px-2.5 py-3 border-b border-[#e6edf5]";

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
    <section className="bg-white border border-[#d9e2ef] rounded-[14px] p-6">
      <div className="flex items-center justify-between gap-4 mb-[18px]">
        <div>
          <h2>Accounts</h2>
          <p className="m-0 text-[#54657e] text-sm">
            Manage administrator and cashier access.
          </p>
        </div>
        <button type="button" className={btnPrimaryClass} onClick={openCreate}>
          + New Account
        </button>
      </div>

      {error && (
        <div
          className="px-3.5 py-3 rounded-[10px] text-sm mb-3.5 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]"
          role="alert"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="px-3.5 py-3 rounded-[10px] text-sm mb-3.5 bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46]">
          {notice}
        </div>
      )}

      {loading ? (
        <p className="px-3.5 py-3 rounded-[10px] text-sm mb-3.5 bg-[#f0f4f9] text-[#3d506b]">
          Loading accounts...
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={thClass}>Name</th>
                <th className={thClass}>Email</th>
                <th className={thClass}>Role</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td className={tdClass}>
                    {[user.first_name, user.last_name]
                      .filter(Boolean)
                      .join(" ") || "—"}
                    {user.id === session.user_id && (
                      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#eef2f6] text-[#475569] ml-1.5">
                        You
                      </span>
                    )}
                  </td>
                  <td className={tdClass}>{user.email}</td>
                  <td className={tdClass}>
                    <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#e3f1ff] text-[#1055a1]">
                      {user.role}
                    </span>
                  </td>
                  <td className={tdClass}>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        user.is_active
                          ? "bg-[#dcfce7] text-[#166534]"
                          : "bg-[#fee2e2] text-[#991b1b]"
                      }`}
                    >
                      {user.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className={`${tdClass} flex gap-1.5`}>
                    <button
                      type="button"
                      className={btnSecondarySmClass}
                      onClick={() => openEdit(user)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={btnSecondarySmClass}
                      onClick={() => openPassword(user)}
                    >
                      Password
                    </button>
                    <button
                      type="button"
                      className={btnSecondarySmClass}
                      disabled={user.id === session.user_id && user.is_active}
                      onClick={() => void handleToggleActive(user)}
                    >
                      {user.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal.kind !== "none" && (
        <div
          className="fixed inset-0 bg-slate-900/35 grid place-items-center p-5 z-50"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[460px] bg-white border border-[#d9e2ef] rounded-2xl p-7 shadow-[0_12px_32px_rgba(22,36,59,0.08)]">
            {modal.kind === "create" && (
              <form
                className="flex flex-col gap-3.5 mt-3.5"
                onSubmit={(e) => void handleCreate(e)}
              >
                <h3>Create Account</h3>
                <div className="grid grid-cols-2 gap-3">
                  <label className={fieldClass}>
                    <span>First Name</span>
                    <input
                      required
                      className={inputClass}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </label>
                  <label className={fieldClass}>
                    <span>Last Name</span>
                    <input
                      required
                      className={inputClass}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </label>
                </div>
                <label className={fieldClass}>
                  <span>Email</span>
                  <input
                    type="email"
                    required
                    className={inputClass}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label className={fieldClass}>
                  <span>Role</span>
                  <select
                    className={inputClass}
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                  >
                    <option value="CASHIER">CASHIER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </label>
                <label className={fieldClass}>
                  <span>Password (min. 8 characters)</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    className={inputClass}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <div className="flex justify-end gap-2.5 mt-2">
                  <button
                    type="button"
                    className={btnSecondaryClass}
                    onClick={closeModal}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={btnPrimaryClass}
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Create"}
                  </button>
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
                  <label className={fieldClass}>
                    <span>First Name</span>
                    <input
                      required
                      className={inputClass}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </label>
                  <label className={fieldClass}>
                    <span>Last Name</span>
                    <input
                      required
                      className={inputClass}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </label>
                </div>
                <label className={fieldClass}>
                  <span>Email</span>
                  <input
                    type="email"
                    required
                    className={inputClass}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label className={fieldClass}>
                  <span>Role</span>
                  <select
                    className={inputClass}
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                  >
                    <option value="CASHIER">CASHIER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </label>
                <div className="flex justify-end gap-2.5 mt-2">
                  <button
                    type="button"
                    className={btnSecondaryClass}
                    onClick={closeModal}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={btnPrimaryClass}
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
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
                  <label className={fieldClass}>
                    <span>Current Password</span>
                    <input
                      type="password"
                      required
                      className={inputClass}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  </label>
                )}
                <label className={fieldClass}>
                  <span>New Password (min. 8 characters)</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    className={inputClass}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <div className="flex justify-end gap-2.5 mt-2">
                  <button
                    type="button"
                    className={btnSecondaryClass}
                    onClick={closeModal}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={btnPrimaryClass}
                    disabled={saving}
                  >
                    {saving ? "Updating..." : "Update Password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
