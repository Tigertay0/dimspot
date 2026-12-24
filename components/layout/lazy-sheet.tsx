"use client";

import { useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";
import { type LazyPart, useLazyPart } from "@/lib/lazy-part";

/**
 * A sheet that is downloaded when it is first wanted, if the background
 * download has not brought it already.
 */
export function LazySheet<P extends object>({
  part,
  wanted,
  onFailed,
  props,
}: {
  part: LazyPart<P>;
  /** Something asked for it to be open. */
  wanted: boolean;
  /** It could not be downloaded: put away whatever asked for it. */
  onFailed: () => void;
  props: P;
}) {
  const { Part, failed } = useLazyPart(part);
  const { toast } = useToast();

  useEffect(() => {
    if (wanted) part.load();
  }, [wanted, part]);

  useEffect(() => {
    // Read now, not from the render: the effect above may just have started
    // another attempt, and that one has not failed.
    if (!wanted || !failed || !part.read().failed) return;
    onFailed();
    toast({
      variant: "destructive",
      title: "That did not open",
      description: "Check your connection, then reload the page.",
    });
    // Only a new failure is worth a message, not a new onFailed or toast.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, failed]);

  return Part ? <Part {...props} /> : null;
}
