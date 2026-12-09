import { PageHeader, Screen } from "@/components/screen";
import { openBatches } from "@/lib/bookings";
import { BookingForm } from "./booking-form";

export default function NewBookingPage() {
  return (
    <Screen path="/bookings/new">
      {async (staff) => (
        <>
          <PageHeader kicker="Only for confirmed admissions — leads stay in your calling list" title="Register a booking" />
          <BookingForm batches={await openBatches()} salesName={`${staff.fullName}${staff.role === "sales" ? " (you)" : ""}`} />
        </>
      )}
    </Screen>
  );
}
