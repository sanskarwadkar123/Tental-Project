"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import styles from "./listings.module.css";

export default function Photo({ id, photo, alt, small = false }: {
  id: string; photo: string; alt: string; small?: boolean;
}) {
  const [src,setSrc] = useState("");
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url = "";
    setFailed(false);
    setSrc("");
    apiFetch(process.env.NEXT_PUBLIC_API_URL + "/listings/"+id+"/photos/"+photo+(small ? "?size=small" : ""),
      { signal: controller.signal, cache:"no-store" })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.blob();
      }).then(blob => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(blob);
          setSrc(url);
        }
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [id,photo,small]);
  return src ? <img className={small ? styles.cover : styles.hero} src={src} alt={alt}/>
    : <span>{failed ? "Photo unavailable" : "Loading photo…"}</span>;
}
