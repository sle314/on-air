import { Disc3, UserRound } from "lucide-react";
import { FallibleImage } from "@/artwork/fallible-image";
import { imageUrl } from "@/shared/urls";
import { cn } from "@/shared/utils";

/** Square artwork over a quiet placeholder, which shows when there is none or it fails to load. */
export function Artwork({
  src,
  alt,
  sizes,
  className,
  header = false,
  portrait = false,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  className?: string;
  /** At the top of its page, where it is the first thing seen, so it loads right away. */
  header?: boolean;
  /** A photo of a person or band: its placeholder is a person, not a record. */
  portrait?: boolean;
}) {
  const safe = imageUrl(src);
  const Placeholder = portrait ? UserRound : Disc3;
  return (
    <div className={cn("relative aspect-square overflow-hidden rounded-xl bg-muted", className)}>
      <Placeholder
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
          loading={header ? "eager" : "lazy"}
          fetchPriority={header ? "high" : "auto"}
          referrerPolicy="no-referrer"
          className="object-cover"
        />
      )}
    </div>
  );
}
