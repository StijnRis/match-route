import { AppHeader } from "@/components/layout/app-header";
import { TripForm } from "@/components/trip/trip-form";

export default function NewTripPage() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <AppHeader />
      <main className="p-6">
        <TripForm mode="create" />
      </main>
    </div>
  );
}
