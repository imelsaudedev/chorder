"use client";

import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_GROUPS } from "./adminSections";

/**
 * Coluna de seções do Admin, ao lado da página (a partir de `lg`). Abaixo disso quem leva de uma
 * seção a outra é a tela inicial (`/admin`), pelo "‹ Admin".
 */
export default function AdminSubNav({ newUsers = 0 }: { newUsers?: number }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Seções do Admin"
      className="sticky top-0 hidden h-dvh w-58 shrink-0 self-start overflow-y-auto border-r border-border px-3 py-8 lg:block"
    >
      <h2 className="px-3 pb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Admin</h2>
      {ADMIN_GROUPS.map((group, index) => (
        <div key={group.title}>
          {index > 0 && (
            <h3 className="px-3 pb-1.5 pt-5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {group.title}
            </h3>
          )}
          <ul>
            {group.sections.map(({ id, href, title, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={id}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      active ? "bg-secondary/10 font-semibold text-secondary" : "text-foreground/80 hover:bg-muted/30"
                    )}
                  >
                    <Icon className={cn("size-[18px] shrink-0", active ? "text-secondary" : "text-muted-foreground")} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{title}</span>
                    {id === "users" && newUsers > 0 && (
                      <span className="shrink-0 rounded-full border border-warning-border bg-warning-subtle px-1.5 text-xs font-semibold leading-[18px] text-warning-text">
                        {newUsers}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
