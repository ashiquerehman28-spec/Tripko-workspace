import { redirect } from "next/navigation";
import { Screen } from "@/components/screen";
import { ticketBatches } from "@/lib/ticketing";

// "Batch tickets" in the menu opens the batch that leaves first with tickets
// still to book (or the dashboard when everything is booked).
export default function BatchTicketsIndex() {
  return (
    <Screen path="/ticketing">
      {async () => {
        const batches = await ticketBatches();
        const next = batches.find((b) => b.onwardLeft + b.returnLeft > 0) ?? batches[0];
        redirect(next ? `/ticketing/batches/${next.code}` : "/ticketing");
        return null;
      }}
    </Screen>
  );
}
