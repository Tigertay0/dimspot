"use client";

import { useEffect } from "react";
import { applyUpdate, useUpdateReady } from "@/components/providers/service-worker";
import { ToastAction } from "@/components/ui/toast";
import { useToast } from "@/components/ui/use-toast";

/**
 * Offers a new version instead of switching to it. Someone may be halfway
 * through a report, and closing the app installs it anyway.
 */
export function UpdatePrompt() {
  const ready = useUpdateReady();
  const { toast } = useToast();

  useEffect(() => {
    if (!ready) return;
    toast({
      title: "A new version is ready",
      description: "Reload to use it.",
      duration: Infinity,
      action: (
        <ToastAction altText="Reload to use the new version" onClick={applyUpdate}>
          Reload
        </ToastAction>
      ),
    });
    // Once per update; `toast` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return null;
}
