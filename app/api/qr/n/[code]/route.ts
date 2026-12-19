import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { parseTagCode, tagUrl } from "@/lib/tags";

/**
 * QR-Code für ein Schild (/n/<code>) als SVG, zum Ausdrucken neben einem
 * selbst beschriebenen Sticker. Verrät nichts über die Kasse: Der Code steht
 * ohnehin auf dem Schild.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = parseTagCode(raw);
  if (!code) return new NextResponse("Invalid code", { status: 400 });
  const svg = await QRCode.toString(tagUrl(code), {
    errorCorrectionLevel: "M",
    type: "svg",
    margin: 2,
    color: { dark: "#2E1D10", light: "#FAF6F1" },
  });
  return new NextResponse(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
