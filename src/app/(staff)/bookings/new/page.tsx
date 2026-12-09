import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function BookingsNewPage() {
  return (
    <Screen path="/bookings/new">
      {() => (
        <>
          <PageHeader kicker={'Only for confirmed admissions'} title={'Register a booking'} />
          <ComingSoon phase={3} what={'Batch, contact person, travellers (form link for groups), payment, then the invoice.'} />
        </>
      )}
    </Screen>
  );
}
