import { type FormEvent, useEffect, useState } from "react";
import type {
  CreateCustomerRequest_Deserialize,
  CustomerRow_Serialize,
  UpdateCustomerRequest_Deserialize,
} from "@/bindings";
import { Button, Field, Input, Modal } from "@/components/ui";

interface CustomerFormModalProps {
  open: boolean;
  editing: CustomerRow_Serialize | null;
  onClose: () => void;
  onCreate: (
    req: CreateCustomerRequest_Deserialize,
  ) => Promise<CustomerRow_Serialize | null>;
  onUpdate: (
    req: UpdateCustomerRequest_Deserialize,
  ) => Promise<CustomerRow_Serialize | null>;
}

export function CustomerFormModal({
  open,
  editing,
  onClose,
  onCreate,
  onUpdate,
}: CustomerFormModalProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setFirstName(editing.first_name);
      setLastName(editing.last_name);
      setMiddleName(editing.middle_name ?? "");
      setPhoneNumber(editing.phone_number);
      setEmail(editing.email ?? "");
      setAddress(editing.address ?? "");
    } else {
      setFirstName("");
      setLastName("");
      setMiddleName("");
      setPhoneNumber("");
      setEmail("");
      setAddress("");
    }
  }, [open, editing]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = editing
        ? await onUpdate({
            id: editing.id,
            first_name: firstName,
            last_name: lastName,
            middle_name: middleName || null,
            phone_number: phoneNumber,
            address: address || null,
            email: email || null,
          })
        : await onCreate({
            first_name: firstName,
            last_name: lastName,
            middle_name: middleName || null,
            phone_number: phoneNumber,
            address: address || null,
            email: email || null,
          });
      if (saved) onClose();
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
      className="max-w-[520px]"
    >
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <h3>{editing ? "Edit Customer" : "New Customer"}</h3>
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
        <div className="grid grid-cols-2 gap-3">
          <Field label="Middle Name (optional)">
            <Input
              value={middleName}
              onChange={(e) => setMiddleName(e.target.value)}
            />
          </Field>
          <Field label="Phone Number">
            <Input
              required
              placeholder="09171234567"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Email (optional)">
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Address (optional)">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2.5 mt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Customer"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
