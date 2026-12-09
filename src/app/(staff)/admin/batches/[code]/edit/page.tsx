import { notFound } from "next/navigation";
import { PageHeader, Screen } from "@/components/screen";
import { batchByCode, packages } from "@/lib/batches";
import { BatchForm } from "../../batch-form";

export default function EditBatchPage({ params }: PageProps<"/admin/batches/[code]/edit">) {
  return (
    <Screen path="/admin/batches">
      {async () => {
        const { code } = await params;
        const b = await batchByCode(code);
        if (!b) notFound();
        return (
          <>
            <PageHeader kicker={`Batch calendar · ${b.code}`} title={`Edit ${b.packageName}`} />
            <BatchForm
              code={b.code}
              packages={await packages()}
              initial={{
                id: b.id, packageId: b.packageId, startDate: b.startDate, endDate: b.endDate,
                departureTime: b.departureTime?.slice(0, 5) ?? "", departFrom: b.departFrom, transport: b.transport ?? "",
                acSeats: b.acSeats, nonAcSeats: b.nonAcSeats,
                priceAc: b.priceAc?.toString() ?? "", priceNonAc: b.priceNonAc?.toString() ?? "", status: b.status,
                stops: b.stops, days: b.days.map((d) => ({ title: d.title, description: d.description ?? "", stay: d.stay ?? "" })),
              }}
            />
          </>
        );
      }}
    </Screen>
  );
}
