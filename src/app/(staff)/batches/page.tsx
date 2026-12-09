import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function BatchesPage() {
  return (
    <Screen path="/batches">
      {() => (
        <>
          <PageHeader kicker={'Sales'} title={'Batches'} />
          <ComingSoon phase={4} what={'Every open batch with seats booked, AC / Non-AC split and your own count.'} />
        </>
      )}
    </Screen>
  );
}
