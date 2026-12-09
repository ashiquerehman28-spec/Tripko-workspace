import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function ClientRelationsPage() {
  return (
    <Screen path="/client-relations">
      {() => (
        <>
          <PageHeader kicker={'Client relations'} title={'Today'} />
          <ComingSoon phase={6} what={'Calls due today, tickets to send, open client issues and upcoming departures.'} />
        </>
      )}
    </Screen>
  );
}
