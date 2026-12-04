import { notFound } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { getCurrentProperty, requireAuth } from "@/lib/auth/dal";
import { visibleNav } from "@/config/nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const auth = await requireAuth();
  const property = await getCurrentProperty(auth.user.businessId);
  if (!property) notFound();
  const items = visibleNav(property.stage, auth.can);
  return (
    <div className="min-h-screen">
      <Sidebar
        items={items.map(({ href, label }) => ({ href, label }))}
        stage={property.stage}
        propertyName={property.name}
        user={{ name: auth.user.name, role: auth.user.role }}
      />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
