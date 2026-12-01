import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { ADMIN_GROUPS } from "./adminSections";

/** Tela inicial do Admin: todas as seções, agrupadas. É o "menu" do Admin no celular. */
export default function AdminHub({ newUsers = 0 }: { newUsers?: number }) {
  return (
    <div className="max-w-3xl">
      {ADMIN_GROUPS.map((group, index) => (
        <section key={group.title} aria-label={group.title} className={index === 0 ? "" : "mt-6"}>
          <h2 className="border-b border-border pb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {group.title}
          </h2>
          <ul>
            {group.sections.map(({ id, href, title, description, icon: Icon }) => (
              <li key={id} className="border-b border-border">
                <Link
                  href={href}
                  className="flex min-h-16 items-center gap-3 rounded-lg py-2 transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary/10 text-secondary" aria-hidden="true">
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{title}</span>
                    <span className="block text-sm text-muted-foreground">{description}</span>
                  </span>
                  {id === "users" && newUsers > 0 && (
                    <span className="shrink-0 rounded-full border border-warning-border bg-warning-subtle px-2 text-xs font-semibold leading-[18px] text-warning-text">
                      {newUsers} {newUsers === 1 ? "nova" : "novas"}
                    </span>
                  )}
                  <ChevronRight className="size-[18px] shrink-0 text-muted-foreground/60" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
