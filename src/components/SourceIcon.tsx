"use client";

import { useEffect, useRef, useState } from "react";
import type { JobSource } from "@/lib/job-source";

/** The job site's own icon - its browser-tab icon (LinkedIn, Naukri, Indeed...); a coloured letter if it can't load or for other sources. */
export function SourceIcon({ src, size = 24 }: { src: JobSource; size?: number }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // an image that failed before the page became interactive never fires onError
  useEffect(() => { const i = img.current; if (i && i.complete && i.naturalWidth === 0) setFailed(true); }, []);
  if (src.icon && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        ref={img}
        src={`https://www.google.com/s2/favicons?domain=${src.icon}&sz=64`}
        alt=""
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className="shrink-0 rounded-md object-contain"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span className="grid shrink-0 place-items-center rounded-md text-[0.7rem] font-bold" style={{ width: size, height: size, background: src.bg, color: src.fg }}>
      {src.letter}
    </span>
  );
}
