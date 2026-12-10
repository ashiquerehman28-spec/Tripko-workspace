import "server-only";

import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Batch } from "@/lib/batches";
import { dateRange, daysBetween, time12 } from "@/lib/format";
import { PDF_FONT, registerPdfFonts } from "@/lib/pdf-fonts";

// A4 itinerary for one batch, built from its route and day plan.

const C = { brand: "#0E6B63", ink: "#14171F", ink2: "#3F4652", muted: "#5B6270", line: "#E3E6EB", soft: "#E6F2F1", light: "#CFE9E6" };

const s = StyleSheet.create({
  page: { fontFamily: PDF_FONT, fontSize: 10.5, color: C.ink, paddingBottom: 56 },
  header: { backgroundColor: C.brand, color: "#fff", paddingHorizontal: 40, paddingTop: 30, paddingBottom: 26 },
  brandRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { fontFamily: PDF_FONT, fontWeight: 700, fontSize: 13 },
  kicker: { fontSize: 8.5, letterSpacing: 1, color: C.light },
  title: { fontFamily: PDF_FONT, fontWeight: 700, fontSize: 34, marginTop: 22 },
  sub: { fontSize: 12, marginTop: 6, color: "#E3F3F1" },
  facts: { flexDirection: "row", gap: 10, marginTop: 18 },
  fact: { flex: 1, backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 6, padding: 9 },
  factK: { fontSize: 7.5, letterSpacing: 0.6, color: C.light, fontFamily: PDF_FONT, fontWeight: 700 },
  factV: { fontSize: 11, fontFamily: PDF_FONT, fontWeight: 700, marginTop: 3 },
  factS: { fontSize: 9, color: "#E3F3F1", marginTop: 1 },
  section: { paddingHorizontal: 40, marginTop: 20 },
  label: { fontSize: 8.5, letterSpacing: 0.6, color: C.muted, fontFamily: PDF_FONT, fontWeight: 700, marginBottom: 8 },
  route: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 },
  stop: { backgroundColor: C.soft, color: C.brand, fontFamily: PDF_FONT, fontWeight: 700, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4 },
  arrow: { color: "#8A919C" },
  day: { flexDirection: "row", gap: 14, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line },
  dayN: { width: 52 },
  dayNum: { fontSize: 8.5, fontFamily: PDF_FONT, fontWeight: 700, color: C.brand, letterSpacing: 0.6 },
  dayDate: { fontSize: 9, color: C.muted, marginTop: 2 },
  dayTitle: { fontSize: 12, fontFamily: PDF_FONT, fontWeight: 700 },
  dayText: { fontSize: 10, color: C.ink2, marginTop: 3, lineHeight: 1.45 },
  dayStay: { fontSize: 8.5, color: C.muted, marginTop: 4 },
  footer: { position: "absolute", bottom: 22, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", fontSize: 8.5, color: C.muted, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 },
});

function dayDate(start: string, offset: number) {
  const d = new Date(start + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

// Noto Sans has ₹ and dashes but no arrow glyph.
const plain = (t: string) => t.replace(/→/g, "–");

function ItineraryDoc({ b, company }: { b: Batch; company: string }) {
  const days = daysBetween(b.startDate, b.endDate);
  return (
    <Document title={`${b.packageName} ${b.code} itinerary`} author={company}>
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View style={s.brandRow}>
            <Text style={s.brand}>{company}</Text>
            <Text style={s.kicker}>TRIP ITINERARY</Text>
          </View>
          <Text style={s.title}>{b.packageName}</Text>
          <Text style={s.sub}>{plain(`${days} days · Batch ${b.code} · ${dateRange(b.startDate, b.endDate)} ${b.endDate.slice(0, 4)}`)}</Text>
          <View style={s.facts}>
            <View style={s.fact}><Text style={s.factK}>DEPARTS</Text><Text style={s.factV}>{plain(`${dayDate(b.startDate, 0)}${b.departureTime ? " · " + time12(b.departureTime) : ""}`)}</Text><Text style={s.factS}>{b.departFrom}</Text></View>
            <View style={s.fact}><Text style={s.factK}>RETURNS</Text><Text style={s.factV}>{dayDate(b.endDate, 0)}</Text><Text style={s.factS}>{b.departFrom}</Text></View>
            <View style={s.fact}><Text style={s.factK}>TRAVEL</Text><Text style={s.factV}>{b.transport || "As per itinerary"}</Text></View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.label}>ROUTE</Text>
          <View style={s.route}>
            {b.stops.map((stop, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Text style={s.stop}>{plain(stop)}</Text>
                {i < b.stops.length - 1 && <Text style={s.arrow}>›</Text>}
              </View>
            ))}
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.label}>DAY BY DAY</Text>
          {b.days.map((d) => (
            <View key={d.day} style={s.day} wrap={false}>
              <View style={s.dayN}>
                <Text style={s.dayNum}>DAY {d.day}</Text>
                <Text style={s.dayDate}>{dayDate(b.startDate, d.day - 1)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.dayTitle}>{plain(d.title)}</Text>
                {d.description && <Text style={s.dayText}>{plain(d.description)}</Text>}
                {d.stay && <Text style={s.dayStay}>Stay: {plain(d.stay)}</Text>}
              </View>
            </View>
          ))}
        </View>

        <View style={s.footer} fixed>
          <Text>{company} · {b.code}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function renderItineraryPdf(b: Batch) {
  const company = process.env.COMPANY_NAME || "BatchDesk";
  registerPdfFonts();
  return renderToBuffer(<ItineraryDoc b={b} company={company} />);
}
