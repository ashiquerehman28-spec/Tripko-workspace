import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function CalendarPage() {
  return (
    <Screen path="/calendar">
      {() => (
        <>
          <PageHeader kicker={'Planned by admin · visible to every team'} title={'Batch calendar 2027'} />
          <ComingSoon phase={2} what={"January to December, each month's batches with route, itinerary and itinerary PDF."} />
        </>
      )}
    </Screen>
  );
}
