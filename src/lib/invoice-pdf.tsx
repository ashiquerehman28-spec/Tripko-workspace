import "server-only";

import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { BookingDetail } from "@/lib/bookings";
import { company } from "@/lib/company";
import { PDF_FONT, registerPdfFonts } from "@/lib/pdf-fonts";

// A4 invoice for one booking.
const C = { brand: "#0E6B63", ink: "#14171F", ink2: "#3F4652", muted: "#5B6270", line: "#E3E6EB", ground: "#F6F7F9", warn: "#92400E" };
const s = StyleSheet.create({
  page: { fontFamily: PDF_FONT, fontSize: 10.5, color: C.ink, padding: 44 },
  top: { flexDirection: "row", justifyContent: "space-between" },
  brand: { fontFamily: PDF_FONT, fontWeight: 700, fontSize: 16, color: C.brand },
  small: { fontSize: 9, color: C.muted, marginTop: 3, lineHeight: 1.4 },
  title: { fontFamily: PDF_FONT, fontWeight: 700, fontSize: 22, letterSpacing: 1, textAlign: "right" },
  meta: { fontSize: 9.5, color: C.ink2, textAlign: "right", marginTop: 4, lineHeight: 1.5 },
  boxes: { flexDirection: "row", gap: 12, marginTop: 24, backgroundColor: C.ground, borderRadius: 6, padding: 14 },
  boxK: { fontSize: 8, letterSpacing: 0.6, color: C.muted, fontFamily: PDF_FONT, fontWeight: 700, marginBottom: 4 },
  bold: { fontFamily: PDF_FONT, fontWeight: 700 },
  table: { marginTop: 22 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 6, fontSize: 8.5, color: C.muted, fontFamily: PDF_FONT, fontWeight: 700 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#EEF1F4", paddingVertical: 9 },
  c1: { flex: 1 }, c2: { width: 50, textAlign: "right" }, c3: { width: 90, textAlign: "right" }, c4: { width: 100, textAlign: "right" },
  totals: { marginTop: 14, marginLeft: "auto", width: 250 },
  trow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  foot: { position: "absolute", bottom: 30, left: 44, right: 44, fontSize: 8.5, color: C.muted, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 },
});
const rs = (n: number) => "₹ " + n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const date = (iso: string) => new Date(iso.length === 10 ? iso + "T00:00:00+05:30" : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function InvoiceDoc({ b }: { b: BookingDetail }) {
  const co = company();
  const gstPart = co.gstRate ? b.total - b.total / (1 + co.gstRate / 100) : 0;
  return (
    <Document title={`Invoice ${b.invoice?.number ?? b.code}`} author={co.name}>
      <Page size="A4" style={s.page}>
        <View style={s.top}>
          <View>
            <Text style={s.brand}>{co.name}</Text>
            {co.address ? <Text style={s.small}>{co.address}</Text> : null}
            <Text style={s.small}>{[co.gstin && `GSTIN ${co.gstin}`, co.phone].filter(Boolean).join(" · ")}</Text>
          </View>
          <View>
            <Text style={s.title}>INVOICE</Text>
            <Text style={s.meta}>No. {b.invoice?.number ?? "—"}{"\n"}Date {date(b.invoice?.issuedAt ?? b.createdAt)}{"\n"}Booking {b.code}</Text>
          </View>
        </View>

        <View style={s.boxes}>
          <View style={{ flex: 1 }}>
            <Text style={s.boxK}>BILLED TO</Text>
            <Text style={s.bold}>{b.contactName}</Text>
            <Text style={{ marginTop: 2 }}>{b.contactPhone}</Text>
            <Text style={{ marginTop: 2 }}>Boarding: {b.boardingPoint ?? b.batch.departFrom}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.boxK}>TRIP</Text>
            <Text style={s.bold}>{b.batch.packageName} · Batch {b.batch.code}</Text>
            <Text style={{ marginTop: 2 }}>{date(b.batch.startDate)} – {date(b.batch.endDate)}</Text>
            <Text style={{ marginTop: 2 }}>Sales person: {b.salesPerson}</Text>
          </View>
        </View>

        <View style={s.table}>
          <View style={s.th}><Text style={s.c1}>DESCRIPTION</Text><Text style={s.c2}>QTY</Text><Text style={s.c3}>RATE</Text><Text style={s.c4}>AMOUNT</Text></View>
          <View style={s.tr}>
            <Text style={s.c1}>{b.batch.packageName} package · {b.coach === "ac" ? "AC" : "Non-AC"}</Text>
            <Text style={s.c2}>{b.pax}</Text><Text style={s.c3}>{rs(b.pricePerHead)}</Text><Text style={s.c4}>{rs(b.total)}</Text>
          </View>
        </View>

        <View style={s.totals}>
          {co.gstRate ? <View style={s.trow}><Text style={{ color: C.muted }}>Includes GST ({co.gstRate}%)</Text><Text style={{ color: C.muted }}>{rs(Math.round(gstPart * 100) / 100)}</Text></View> : null}
          <View style={s.trow}><Text style={s.bold}>Total</Text><Text style={s.bold}>{rs(b.total)}</Text></View>
          {b.payments.map((p, i) => (
            <View key={i} style={s.trow}><Text style={{ color: C.ink2 }}>Paid {date(p.receivedAt)} ({p.mode.replace("_", " ").toUpperCase()})</Text><Text>{rs(p.amount)}</Text></View>
          ))}
          <View style={[s.trow, { borderTopWidth: 1, borderTopColor: C.line, marginTop: 4, paddingTop: 7 }]}>
            <Text style={[s.bold, { color: b.balance > 0 ? C.warn : C.brand }]}>{b.balance > 0 ? `Balance due${b.balanceDueDate ? " by " + date(b.balanceDueDate) : ""}` : "Paid in full"}</Text>
            <Text style={[s.bold, { color: b.balance > 0 ? C.warn : C.brand }]}>{rs(Math.max(0, b.balance))}</Text>
          </View>
        </View>

        <Text style={s.foot}>Thank you for travelling with {co.name}. This invoice was generated by BatchDesk for booking {b.code}.</Text>
      </Page>
    </Document>
  );
}

export function renderInvoicePdf(b: BookingDetail) {
  registerPdfFonts();
  return renderToBuffer(<InvoiceDoc b={b} />);
}
