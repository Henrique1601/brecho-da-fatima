const GRAPH_API_BASE = "https://graph.facebook.com/v21.0";

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function isAuthorizedWhatsAppSender(fromPhone: string): boolean {
  const allowed = process.env.WHATSAPP_ADMIN_PHONE?.trim();
  if (!allowed) return true;

  const cleanFrom = normalizePhone(fromPhone);
  const allowedList = allowed.split(",").map((p) => normalizePhone(p)).filter(Boolean);
  if (allowedList.length === 0) return true;

  return allowedList.some((num) => cleanFrom.endsWith(num) || num.endsWith(cleanFrom));
}

export async function downloadWhatsAppMedia(
  mediaId: string,
  accessToken: string
): Promise<{ buffer: Uint8Array; mimeType: string } | null> {
  const metaRes = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(mediaId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!metaRes.ok) {
    console.error("WhatsApp media lookup failed:", metaRes.status);
    return null;
  }

  const metaJson = (await metaRes.json()) as { url?: string; mime_type?: string };
  if (!metaJson.url) return null;

  const fileRes = await fetch(metaJson.url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!fileRes.ok) {
    console.error("WhatsApp media binary download failed:", fileRes.status);
    return null;
  }

  const arrayBuffer = await fileRes.arrayBuffer();
  const mimeType =
    metaJson.mime_type || fileRes.headers.get("content-type") || "application/octet-stream";

  return {
    buffer: new Uint8Array(arrayBuffer),
    mimeType,
  };
}

export async function sendWhatsAppText(
  phoneNumberId: string,
  to: string,
  text: string,
  accessToken: string
): Promise<string | null> {
  const res = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text },
    }),
  });

  if (!res.ok) {
    console.error("sendWhatsAppText failed:", res.status, await res.text().catch(() => ""));
    return null;
  }

  const data = (await res.json()) as { messages?: Array<{ id?: string }> };
  return data.messages?.[0]?.id ?? null;
}

export async function sendWhatsAppImage(
  phoneNumberId: string,
  to: string,
  imageUrl: string,
  caption: string,
  accessToken: string
): Promise<string | null> {
  const res = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "image",
      image: {
        link: imageUrl,
        caption: caption.slice(0, 1024),
      },
    }),
  });

  if (!res.ok) {
    console.error("sendWhatsAppImage failed:", res.status, await res.text().catch(() => ""));
    return null;
  }

  const data = (await res.json()) as { messages?: Array<{ id?: string }> };
  return data.messages?.[0]?.id ?? null;
}
