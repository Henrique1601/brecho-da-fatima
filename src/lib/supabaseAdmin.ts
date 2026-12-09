import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Product } from "@/types";

let adminClient: SupabaseClient | null | undefined;

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  } catch {
    return null;
  }

  if (!adminClient) {
    adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminClient;
}

export async function uploadBufferToSupabaseStorage(
  buffer: Uint8Array,
  mimeType: string,
  prefix = "whatsapp"
): Promise<string | null> {
  const client = getSupabaseAdminClient();
  if (!client) return null;

  const ext = mimeType.split("/")[1]?.split(";")[0]?.replace(/[^a-z0-9]/gi, "") || "jpg";
  const fileName = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await client.storage.from("product-images").upload(fileName, buffer, {
    contentType: mimeType,
    upsert: false,
  });

  if (error) {
    console.error("Supabase Storage upload error:", error.message);
    return null;
  }

  const { data } = client.storage.from("product-images").getPublicUrl(fileName);
  return data?.publicUrl ?? null;
}

export async function saveWhatsAppProductToSupabase(
  product: Product,
  whatsappMessageId?: string
): Promise<{ saved: boolean; error?: string }> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return { saved: false, error: "Supabase admin não configurado." };
  }

  const row = {
    id: product.id,
    title: product.title,
    price: product.price,
    original_price: product.originalPrice ?? null,
    category: product.category,
    size: product.size,
    condition: product.condition,
    description: product.description,
    brand: product.brand ?? null,
    color: product.color ?? null,
    status: product.status,
    images: product.images,
    created_at: product.createdAt,
    tags: product.tags ?? [],
    highlight: Boolean(product.highlight),
    whatsapp_message_id: whatsappMessageId ?? null,
    source: "whatsapp",
  };

  const { error } = await client.from("products").upsert(row, { onConflict: "id" });
  if (error) {
    console.error("Supabase saveWhatsAppProduct error:", error.message);
    return { saved: false, error: error.message };
  }
  return { saved: true };
}

export async function markProductSoldFromWhatsApp(params: {
  replyToMessageId?: string;
  query?: string;
}): Promise<{ updated: boolean; title?: string; id?: string; reason?: string }> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return { updated: false, reason: "Supabase admin não configurado." };
  }

  // 1. Tentar localizar pela mensagem original respondida (reply)
  if (params.replyToMessageId) {
    const { data: foundByMsg } = await client
      .from("products")
      .select("id, title")
      .eq("whatsapp_message_id", params.replyToMessageId)
      .maybeSingle();

    if (foundByMsg?.id) {
      const { error } = await client
        .from("products")
        .update({ status: "sold" })
        .eq("id", foundByMsg.id);
      if (!error) {
        return { updated: true, id: foundByMsg.id, title: foundByMsg.title };
      }
    }
  }

  // 2. Fallback: localizar pelo nome ou ID informado após "vendido ..."
  const cleanQuery = params.query?.trim();
  if (cleanQuery) {
    const { data: foundByQuery } = await client
      .from("products")
      .select("id, title")
      .eq("status", "available")
      .or(`id.eq.${cleanQuery},title.ilike.%${cleanQuery}%`)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (foundByQuery?.id) {
      const { error } = await client
        .from("products")
        .update({ status: "sold" })
        .eq("id", foundByQuery.id);
      if (!error) {
        return { updated: true, id: foundByQuery.id, title: foundByQuery.title };
      }
    }
  }

  return { updated: false, reason: "Peça não encontrada no catálogo." };
}
