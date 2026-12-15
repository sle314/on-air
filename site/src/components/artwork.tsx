import { Disc3 } from "lucide-react";
import { FallibleImage } from "@/components/fallible-image";
import { imageUrl } from "@/lib/urls";
import { cn } from "@/lib/utils";

/** Square artwork over a quiet placeholder, which shows when there is none or it fails to load. */
export function Artwork({
  src,
  alt,
  sizes,
  className,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  className?: string;
}) {
  const safe = imageUrl(src);
  return (
    <div className={cn("relative aspect-square overflow-hidden rounded-xl bg-muted", className)}>
      <Disc3
        aria-hidden="true"
        className="absolute inset-0 m-auto size-1/3 text-muted-foreground/50"
      />
      {safe && (
        // Image hosts needn't learn which page of the archive someone is reading.
        <FallibleImage
          src={safe}
          alt={alt}
          fill
          sizes={sizes}
          referrerPolicy="no-referrer"
          className="object-cover"
        />
      )}
    </div>
  );
}
