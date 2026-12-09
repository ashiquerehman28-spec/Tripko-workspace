import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function BookingsPage() {
  return (
    <Screen path="/bookings">
      {() => (
        <>
          <PageHeader kicker={'Sales'} title={'My bookings'} />
          <ComingSoon phase={4} what={'Your admissions per batch: confirmed, fully paid, advance; tickets and invoices.'} />
        </>
      )}
    </Screen>
  );
}
