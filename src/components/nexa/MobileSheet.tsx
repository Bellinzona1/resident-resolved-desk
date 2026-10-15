import type { ReactNode } from "react";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function MobileSheet({
  trigger,
  title,
  description,
  children,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent
        side="bottom"
        className="max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-7 sm:mx-auto sm:max-w-lg"
      >
        <SheetTitle className="pr-10 text-xl">{title}</SheetTitle>
        <SheetDescription className="mt-2 pr-6 leading-relaxed">{description}</SheetDescription>
        <div className="mt-6 space-y-4">{children}</div>
        <SheetClose asChild>
          <button className="mt-6 min-h-12 w-full rounded-xl bg-bio px-4 font-semibold text-deep">
            Terminé
          </button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
