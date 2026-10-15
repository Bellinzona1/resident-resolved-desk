import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ClaimSections({
  details,
  tracking,
  history,
}: {
  details: ReactNode;
  tracking: ReactNode;
  history: ReactNode;
}) {
  const [section, setSection] = useState("tracking");
  const options = [
    { id: "tracking", label: "Seguimiento" },
    { id: "details", label: "Detalle" },
    { id: "history", label: "Historial" },
  ];
  return (
    <>
      <div
        aria-label="Secciones del reclamo"
        className="flex rounded-2xl border border-border bg-card p-1 lg:hidden"
      >
        {options.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            aria-controls={`claim-${id}`}
            onClick={() => setSection(id)}
            className={cn(
              "min-h-11 min-w-0 flex-1 rounded-xl px-2 text-xs font-medium transition-colors",
              section === id ? "bg-bio/10 text-bio" : "text-muted-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-12">
        <div
          id="claim-details"
          className={cn(
            "space-y-5 lg:col-span-7 lg:row-span-2 lg:block",
            section !== "details" && "hidden",
          )}
        >
          {details}
        </div>
        <div
          id="claim-tracking"
          className={cn("lg:col-span-5 lg:block", section !== "tracking" && "hidden")}
        >
          {tracking}
        </div>
        <div
          id="claim-history"
          className={cn("lg:col-span-5 lg:block", section !== "history" && "hidden")}
        >
          {history}
        </div>
      </div>
    </>
  );
}
