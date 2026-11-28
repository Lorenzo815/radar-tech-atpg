"use client";

import Image from "next/image";
import { useState } from "react";

/** Remote event image that disappears (revealing the generated cover) if it fails to load. */
export function CoverImage({ src, alt, sizes, priority }: { src: string; alt: string; sizes: string; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className="event-visual__image"
      onError={() => setFailed(true)}
    />
  );
}
