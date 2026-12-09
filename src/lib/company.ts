import "server-only";

// Company details for invoices and PDFs, from environment variables.
export function company() {
  const gst = Number(process.env.GST_RATE ?? "");
  return {
    name: process.env.COMPANY_NAME || "BatchDesk",
    address: process.env.COMPANY_ADDRESS || "",
    phone: process.env.COMPANY_PHONE || "",
    gstin: process.env.COMPANY_GSTIN || "",
    // Prices are GST-inclusive; when set, the invoice shows the GST part of the total.
    gstRate: Number.isFinite(gst) && gst > 0 ? gst : 0,
  };
}

// Public address of the app, for links sent to customers.
export function siteUrl(host?: string | null) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  return host ? `${host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https"}://${host}` : "";
}
