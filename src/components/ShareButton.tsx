"use client";

import { useState } from "react";

/** Native share sheet on phones; falls back to copying the link. */
export function ShareButton({ title, text, url, className }: { title: string; text: string; url: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const shareUrl = url.startsWith("http") ? url : `${window.location.origin}${url}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: shareUrl });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copie o link do evento:", shareUrl);
    }
  }

  return (
    <button type="button" className={className} onClick={share} aria-live="polite">
      {copied ? "Link copiado!" : "Compartilhar"}
    </button>
  );
}
