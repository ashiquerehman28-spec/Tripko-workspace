import { ComingSoon, PageHeader, Screen } from "@/components/screen";

export default function MyDayPage() {
  return (
    <Screen path="/my-day">
      {() => (
        <>
          <PageHeader kicker={'Sales'} title={'My day'} />
          <ComingSoon phase={4} what={'Balances to collect, seats to sell and updates on your bookings.'} />
        </>
      )}
    </Screen>
  );
}
