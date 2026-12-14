"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
export function Modal({
  title,
  open,
  close,
  children,
  drawer = false,
}: {
  title: string;
  open: boolean;
  close: () => void;
  children: React.ReactNode;
  drawer?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/30 z-40 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby={undefined}
          className={drawer ? "drawer" : "modal"}
        >
          <Dialog.Title
            className={drawer ? "sr-only" : "text-lg font-semibold mb-5"}
          >
            {title}
          </Dialog.Title>
          <Dialog.Close aria-label="Cerrar" className="absolute top-5 right-5">
            <X size={18} />
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
