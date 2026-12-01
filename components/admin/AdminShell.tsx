import AdminSubNav from "./AdminSubNav";

/** Página do Admin com a coluna de seções ao lado (a partir de `lg`). */
export default function AdminShell({ children, newUsers = 0 }: { children: React.ReactNode; newUsers?: number }) {
  return (
    <div className="lg:flex">
      <AdminSubNav newUsers={newUsers} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
