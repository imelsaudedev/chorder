"use client";

import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** No desktop a coluna de seções já faz o papel da tela inicial: abre direto a primeira seção. */
export default function AdminDesktopRedirect({ to }: { to: string }) {
  const router = useRouter();
  const wide = useMediaQuery("(min-width: 1024px)");
  useEffect(() => {
    if (wide) router.replace(to);
  }, [wide, router, to]);
  return null;
}
