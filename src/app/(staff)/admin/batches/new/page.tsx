import { PageHeader, Screen } from "@/components/screen";
import { packages } from "@/lib/batches";
import { BatchForm } from "../batch-form";

export default function NewBatchPage({ searchParams }: PageProps<"/admin/batches/new">) {
  return (
    <Screen path="/admin/batches/new">
      {async () => {
        const sp = await searchParams;
        const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : "";
        const start = month ? `${month}-01` : "";
        return (
          <>
            <PageHeader kicker="Batch calendar" title="New batch" />
            <BatchForm
              packages={await packages()}
              initial={{
                packageId: "", startDate: start, endDate: start, departureTime: "", departFrom: "", transport: "",
                acSeats: 0, nonAcSeats: 0, priceAc: "", priceNonAc: "", status: "draft",
                stops: ["", ""], days: [{ title: "", description: "", stay: "" }],
              }}
            />
          </>
        );
      }}
    </Screen>
  );
}
