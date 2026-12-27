import { Loader2, Mail, MessageSquare, Printer } from "lucide-react";
import { useState } from "react";
import { commands } from "@/bindings";
import { Button, Modal, useToast } from "@/components/ui";

interface OrderReceiptActionsProps {
  orderId: number;
  customerPhone?: string;
  customerName?: string;
  canSendSms?: boolean;
}

export function OrderReceiptActions({
  orderId,
  customerPhone,
  customerName,
  canSendSms = false,
}: OrderReceiptActionsProps) {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const [sendingSms, setSendingSms] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [savedPath, setSavedPath] = useState<string | null>(null);

  const handleExportReceipt = async () => {
    setExporting(true);
    try {
      const res = await commands.exportOrderReceipt(orderId);
      if (res.status === "ok") {
        setPreviewHtml(res.data.html);
        setSavedPath(res.data.saved_path);
        toast.success("Receipt generated", `Saved receipt-${orderId}.html`);
      } else {
        toast.error("Could not export receipt", res.error.message);
      }
    } finally {
      setExporting(false);
    }
  };

  const handleEmailReceipt = async () => {
    setEmailing(true);
    try {
      const res = await commands.emailOrderReceipt(orderId, null);
      if (res.status === "ok") {
        toast.success("Receipt emailed", `Sent receipt for order #${orderId}.`);
      } else {
        toast.error("Could not email receipt", res.error.message);
      }
    } finally {
      setEmailing(false);
    }
  };

  const handleResendSms = async () => {
    if (!customerPhone) return;
    setSendingSms(true);
    try {
      const firstName = customerName?.trim().split(/\s+/)[0] || "";
      const greeting = firstName ? `Hello ${firstName}` : "Hello";
      const res = await commands.sendSms({
        order_id: orderId,
        phone_number: customerPhone,
        message: `${greeting}, update on your laundry order #${orderId}.`,
        sms_type: "CUSTOM_NOTIFICATION",
      });
      if (res.status === "ok" && res.data.sent) {
        toast.success("SMS sent", res.data.reference_id ?? `Order #${orderId}`);
      } else {
        toast.error(
          "SMS failed",
          res.status === "ok"
            ? (res.data.error_message ?? "Gateway rejected SMS.")
            : res.error.message,
        );
      }
    } finally {
      setSendingSms(false);
    }
  };

  const handlePrintPreview = () => {
    const iframe = document.getElementById(
      "receipt-preview-frame",
    ) as HTMLIFrameElement | null;
    iframe?.contentWindow?.focus();
    iframe?.contentWindow?.print();
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          disabled={exporting}
          onClick={() => void handleExportReceipt()}
        >
          {exporting ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Printer className="w-4 h-4" aria-hidden="true" />
          )}
          Receipt
        </Button>

        <Button
          variant="secondary"
          disabled={emailing}
          onClick={() => void handleEmailReceipt()}
        >
          {emailing ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Mail className="w-4 h-4" aria-hidden="true" />
          )}
          Email
        </Button>

        {canSendSms && customerPhone && (
          <Button
            variant="secondary"
            disabled={sendingSms}
            onClick={() => void handleResendSms()}
          >
            {sendingSms ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
            )}
            Send SMS
          </Button>
        )}
      </div>

      <Modal
        open={previewHtml !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewHtml(null);
        }}
        className="max-w-[700px]"
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="m-0">Receipt #{orderId}</h3>
              {savedPath && (
                <p className="m-0 text-xs text-[#6B7280] break-all">
                  Saved: {savedPath}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button onClick={handlePrintPreview}>
                <Printer className="w-4 h-4" aria-hidden="true" />
                Print
              </Button>
              <Button variant="secondary" onClick={() => setPreviewHtml(null)}>
                Close
              </Button>
            </div>
          </div>

          {previewHtml && (
            <iframe
              id="receipt-preview-frame"
              title={`Receipt ${orderId}`}
              sandbox="allow-same-origin allow-modals"
              srcDoc={previewHtml}
              className="w-full h-[480px] border border-[#e6edf5] rounded-lg bg-white"
            />
          )}
        </div>
      </Modal>
    </>
  );
}
