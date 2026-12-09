import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function TicketingBatchesPage() {
  return (
    <Screen path="/ticketing/batches">
      {() => (
        <>
          <PageHeader kicker={'Ticketing'} title={'Batch tickets'} />
          <ComingSoon phase={5} what={'Pick a batch: travellers without tickets on top, booked ones below; add a ticket for several bookings at once.'} />
        </>
      )}
    </Screen>
  );
}
