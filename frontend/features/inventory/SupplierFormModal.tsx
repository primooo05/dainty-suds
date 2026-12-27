import { type FormEvent, useEffect, useState } from "react";
import type {
  CreateSupplierRequest_Deserialize,
  SupplierRow_Serialize,
  UpdateSupplierRequest_Deserialize,
} from "@/bindings";
import { Button, Field, Input, Modal } from "@/components/ui";

interface SupplierFormModalProps {
  open: boolean;
  editing: SupplierRow_Serialize | null;
  onClose: () => void;
  onCreate: (req: CreateSupplierRequest_Deserialize) => Promise<boolean>;
  onUpdate: (req: UpdateSupplierRequest_Deserialize) => Promise<boolean>;
}

export function SupplierFormModal({
  open,
  editing,
  onClose,
  onCreate,
  onUpdate,
}: SupplierFormModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setPhone(editing.phone_number ?? "");
      setEmail(editing.email ?? "");
      setAddress(editing.address ?? "");
      setIsActive(editing.is_active);
    } else {
      setName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setIsActive(true);
    }
  }, [open, editing]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const ok = editing
        ? await onUpdate({
            id: editing.id,
            name,
            phone_number: phone || null,
            email: email || null,
            address: address || null,
            is_active: isActive,
          })
        : await onCreate({
            name,
            phone_number: phone || null,
            email: email || null,
            address: address || null,
          });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <h3>{editing ? "Edit Supplier" : "Add Supplier"}</h3>
        <Field label="Supplier Name">
          <Input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Phone Number">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Email">
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Address">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        {editing && (
          <label className="flex items-center gap-2 text-sm text-[#30425c] cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active supplier
          </label>
        )}
        <div className="flex justify-end gap-2.5 mt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Supplier"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
