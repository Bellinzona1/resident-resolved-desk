import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export function PhotoGrid({ paths }: { paths: string[] }) {
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    if (paths.length === 0) {
      setUrls([]);
      return;
    }
    void (async () => {
      const { data } = await supabase.storage.from("reclamos").createSignedUrls(paths, 3600);
      if (!active) return;
      setUrls((data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[]);
    })();
    return () => {
      active = false;
    };
  }, [paths.join("|")]);

  if (paths.length === 0) return null;

  return (
    <div className="grid grid-cols-3 gap-2">
      {urls.map((url) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          className="aspect-square overflow-hidden rounded-lg bg-background outline-1 -outline-offset-1 outline-border"
        >
          <img src={url} alt="Foto del reclamo" className="size-full object-cover" loading="lazy" />
        </a>
      ))}
    </div>
  );
}
