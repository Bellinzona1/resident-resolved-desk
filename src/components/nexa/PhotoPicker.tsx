import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";

export function PhotoPicker({
  files,
  onChange,
}: {
  files: File[];
  onChange: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-3">
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        aria-label="Seleccionar fotos del reclamo"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const selected = Array.from(e.target.files ?? []);
          if (selected.some((f) => !f.type.startsWith("image/")))
            toast.error("Elegí archivos de imagen para adjuntar al reclamo.");
          const next = [...files];
          selected
            .filter((f) => f.type.startsWith("image/"))
            .forEach((file) => {
              if (
                !next.some(
                  (f) =>
                    f.name === file.name &&
                    f.size === file.size &&
                    f.lastModified === file.lastModified,
                )
              )
                next.push(file);
            });
          onChange(next);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-bio/35 bg-bio/5 p-5 text-bio"
      >
        <Camera className="size-6" aria-hidden="true" />
        <span className="text-sm font-semibold">
          {files.length ? "Agregar más fotos" : "Agregar fotos"}
        </span>
        <span className="text-xs text-muted-foreground">Sacá una foto o elegí de tu galería</span>
      </button>
      {files.length > 0 && (
        <>
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {files.length} {files.length === 1 ? "foto adjunta" : "fotos adjuntas"}
          </p>
          <ul className="grid grid-cols-3 gap-2">
            {files.map((file, index) => (
              <li
                key={`${file.name}-${file.lastModified}-${file.size}`}
                className="relative min-w-0"
              >
                <Preview file={file} />
                <button
                  type="button"
                  aria-label={`Quitar foto ${index + 1}`}
                  onClick={() => onChange(files.filter((_, i) => i !== index))}
                  className="absolute right-0 top-0 grid size-11 place-items-center rounded-xl bg-background/90 text-foreground"
                >
                  <X className="size-4" />
                </button>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">{file.name}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url ? (
    <img
      src={url}
      alt={`Foto seleccionada: ${file.name}`}
      className="aspect-square w-full rounded-xl bg-secondary object-cover"
    />
  ) : (
    <div className="aspect-square rounded-xl bg-secondary" />
  );
}
