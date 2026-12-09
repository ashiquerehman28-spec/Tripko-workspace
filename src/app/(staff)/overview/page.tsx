import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function OverviewPage() {
  return (
    <Screen path="/overview">
      {() => (
        <>
          <PageHeader kicker={'Admin · all teams'} title={'Overview'} />
          <ComingSoon phase={7} what={"Booking journey, each team's work and progress of every batch."} />
        </>
      )}
    </Screen>
  );
}
