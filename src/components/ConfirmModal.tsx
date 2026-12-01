import React, { useEffect } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="resq-confirm-title"
      className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md bg-[#F3EFE5] dark:bg-[#22251F] border border-[#171916]/25 dark:border-[#D4D0C5]/25 p-5 text-[#171916] dark:text-[#F3EFE5]">
        <h3 id="resq-confirm-title" className="font-display text-base font-bold">
          {title}
        </h3>
        <p className="mt-2 text-sm text-[#171916]/80 dark:text-[#D4D0C5]/80 leading-relaxed">
          {description}
        </p>
        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium border border-[#171916]/25 dark:border-[#D4D0C5]/25 hover:border-[#E9A923]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-semibold ${
              danger
                ? 'bg-[#D84B3E] text-[#F3EFE5] hover:bg-[#c33e32]'
                : 'bg-[#E9A923] text-[#171916] hover:bg-[#d89a1c]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
