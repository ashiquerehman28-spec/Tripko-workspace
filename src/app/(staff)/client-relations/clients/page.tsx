import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function ClientRelationsClientsPage() {
  return (
    <Screen path="/client-relations/clients">
      {() => (
        <>
          <PageHeader kicker={'Client relations'} title={'Send tickets'} />
          <ComingSoon phase={6} what={'Send tickets and itinerary to each client, log calls and follow the checklist.'} />
        </>
      )}
    </Screen>
  );
}
