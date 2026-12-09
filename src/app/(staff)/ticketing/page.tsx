import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function TicketingPage() {
  return (
    <Screen path="/ticketing">
      {() => (
        <>
          <PageHeader kicker={'Ticketing dashboard'} title={"Hi, here's today's work"} />
          <ComingSoon phase={5} what={"Today's work and tickets to book per batch, earliest departure first."} />
        </>
      )}
    </Screen>
  );
}
