import Footer from "@/components/Footer";
import Navbar from "@/components/navbar/Navbar";
import CompareDrawer from "@/components/CompareDrawer";
import { CompareProvider } from "@/context/CompareContext";
import { getSettings } from "@/actions/settings";
import { redirect } from "next/navigation";

export default async function MainLayout({ children }) {
  const settings = await getSettings();

  if (settings.maintenance?.maintenanceMode) {
    redirect('/maintenance');
  }

  return (
    <CompareProvider>
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1">
          {children}
        </main>
        <Footer />
        <CompareDrawer />
      </div>
    </CompareProvider>
  );
}
