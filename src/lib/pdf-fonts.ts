import "server-only";

import path from "node:path";
import { Font } from "@react-pdf/renderer";

// Noto Sans (SIL Open Font License, see src/assets/fonts/OFL.txt) for PDFs:
// unlike the built-in Helvetica it has the rupee sign (₹) and en dash.
// next.config.ts ships these files with the server build (outputFileTracingIncludes).
const dir = path.join(process.cwd(), "src/assets/fonts");
let done = false;

export const PDF_FONT = "NotoSans";

export function registerPdfFonts() {
  if (done) return;
  Font.register({
    family: PDF_FONT,
    fonts: [
      { src: path.join(dir, "NotoSans-Regular.ttf"), fontWeight: 400 },
      { src: path.join(dir, "NotoSans-Bold.ttf"), fontWeight: 700 },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]); // don't split words across lines
  done = true;
}
