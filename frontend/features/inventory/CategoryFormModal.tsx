import { type FormEvent, useEffect, useState } from "react";
import type {
  CategoryRow,
  CreateCategoryRequest,
  UpdateCategoryRequest,
} from "@/bindings";
import { Button, Field, Input, Modal } from "@/components/ui";

interface CategoryFormModalProps {
  open: boolean;
  editing: CategoryRow | null;
  onClose: () => void;
  onCreate: (req: CreateCategoryRequest) => Promise<boolean>;
  onUpdate: (req: UpdateCategoryRequest) => Promise<boolean>;
}

export function CategoryFormModal({
  open,
  editing,
  onClose,
  onCreate,
  onUpdate,
}: CategoryFormModalProps) {
  const [displayName, setDisplayName] = useState("");
  const [code, setCode] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setDisplayName(editing.display_name);
      setCode(editing.code);
      setIsActive(editing.is_active);
    } else {
      setDisplayName("");
      setCode("");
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
            display_name: displayName,
            is_active: isActive,
          })
        : await onCreate({
            code: code || displayName,
            display_name: displayName,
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
        <h3>{editing ? "Edit Category" : "New Category"}</h3>
        <Field label="Category Name">
          <Input
            required
            placeholder="e.g. Scent Boosters"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </Field>
        {!editing && (
          <Field label="Code (auto-formatted)">
            <Input
              required
              placeholder="e.g. SCENT_BOOSTER"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
        )}
        {editing && (
          <label className="flex items-center gap-2 text-sm text-[#30425c] cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active category (shown in product dropdown)
          </label>
        )}
        <div className="flex justify-end gap-2.5 mt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Category"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
