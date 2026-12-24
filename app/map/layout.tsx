import { UpdatePrompt } from "@/components/layout/update-prompt";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { Toaster } from "@/components/ui/toaster";

/** Data fetching and messages belong to the app; the pages around it use neither. */
export default function MapLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <QueryProvider>
      {children}
      <Toaster />
      <UpdatePrompt />
    </QueryProvider>
  );
}
