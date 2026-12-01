import BackLink from "@/components/common/BackLink";

/** "‹ Admin" no topo das páginas do Admin. No desktop a coluna de seções já leva de volta, então some. */
export default function AdminBackLink() {
  return (
    <span className="lg:hidden">
      <BackLink href="/admin" text="Admin" />
    </span>
  );
}
