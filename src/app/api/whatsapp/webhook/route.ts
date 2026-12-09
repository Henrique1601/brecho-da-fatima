import { after, NextRequest, NextResponse } from "next/server";
import { extractProductFromWhatsApp } from "@/lib/aiMultimodal";
import { routeProductImage } from "@/lib/imagePipeline";
import {
  markProductSoldFromWhatsApp,
  saveWhatsAppProductToSupabase,
  uploadBufferToSupabaseStorage,
} from "@/lib/supabaseAdmin";
import {
  downloadWhatsAppMedia,
  isAuthorizedWhatsAppSender,
  sendWhatsAppImage,
  sendWhatsAppText,
} from "@/lib/whatsappMedia";
import { formatBRL } from "@/lib/utils";
import type { Product } from "@/types";

interface WhatsAppIncomingMessage {
  id: string;
  from: string;
  type: string;
  context?: { id?: string };
  text?: { body?: string };
  image?: { id?: string; caption?: string; mime_type?: string };
  audio?: { id?: string; mime_type?: string };
}

interface PendingAudio {
  audioBase64: string;
  audioMimeType: string;
  expiresAt: number;
}

const pendingAudioBySender = new Map<string, PendingAudio>();
const PENDING_TTL_MS = 3 * 60 * 1000;

function getVerifyToken(): string {
  return process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "brecho_fatima_verify_token";
}

function buildForwardCaption(product: Product): string {
  const siteUrl = `https://brechodafatima.netlify.app/?peca=${encodeURIComponent(product.id)}`;
  return [
    `🛍️ *NOVIDADE NO BRECHÓ DA FÁTIMA!*`,
    ``,
    `✨ *${product.title}*`,
    `🏷️ Tamanho: ${product.size} | ${product.condition}`,
    `💰 Valor: *${formatBRL(product.price)}*`,
    ``,
    product.description,
    ``,
    `📲 Quer garantir? Veja mais detalhes ou chame no Zap:`,
    siteUrl,
    ``,
    `📍 Rua Antonio Bento, 76 (Fundos) - Vila Mathias, Santos/SP`,
  ].join("\n");
}

export async function processWhatsAppMessage(
  msg: WhatsAppIncomingMessage,
  phoneNumberId: string
): Promise<void> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!accessToken || !phoneNumberId) {
    console.warn("WhatsApp Cloud API credentials missing; skipping reply.");
    return;
  }

  const from = msg.from;
  if (!isAuthorizedWhatsAppSender(from)) {
    console.warn("Ignored WhatsApp message from unauthorized sender:", from);
    return;
  }

  // 1. Comando de baixa rápida: "vendido" (em resposta à peça ou com nome)
  if (msg.type === "text") {
    const body = msg.text?.body?.trim() || "";
    const soldMatch = body.match(/^vendid[oa]\b(.*)$/i);

    if (soldMatch) {
      const query = soldMatch[1]?.trim();
      const result = await markProductSoldFromWhatsApp({
        replyToMessageId: msg.context?.id,
        query,
      });

      if (result.updated) {
        await sendWhatsAppText(
          phoneNumberId,
          from,
          `✅ Baixa confirmada! A peça *${result.title}* foi marcada como *VENDIDA* no site.`,
          accessToken
        );
      } else {
        await sendWhatsAppText(
          phoneNumberId,
          from,
          `⚠️ Não encontrei essa peça para dar baixa (${result.reason || "tente responder diretamente à foto da peça ou escrever: vendido Nome da Peça"}).`,
          accessToken
        );
      }
      return;
    }

    await sendWhatsAppText(
      phoneNumberId,
      from,
      `👗 *Assistente Brechó da Fátima*\n\n• Para *cadastrar*: envie um áudio curto (opcional) + a *foto da peça* com preço/tamanho na legenda.\n• Para *dar baixa*: responda à mensagem da peça escrevendo *vendido* (ou envie *vendido Nome da Peça*).`,
      accessToken
    );
    return;
  }

  // 2. Áudio: armazena temporariamente para combinar com a próxima foto
  if (msg.type === "audio" && msg.audio?.id) {
    const media = await downloadWhatsAppMedia(msg.audio.id, accessToken);
    if (!media) {
      await sendWhatsAppText(
        phoneNumberId,
        from,
        "⚠️ Não consegui baixar o áudio. Tente enviar novamente.",
        accessToken
      );
      return;
    }

    pendingAudioBySender.set(from, {
      audioBase64: Buffer.from(media.buffer).toString("base64"),
      audioMimeType: media.mimeType,
      expiresAt: Date.now() + PENDING_TTL_MS,
    });

    await sendWhatsAppText(
      phoneNumberId,
      from,
      "🎙️ Áudio recebido! Agora envie a *foto da peça* para eu gerar o cadastro e a legenda.",
      accessToken
    );
    return;
  }

  // 3. Foto da peça: extrai dados (foto + áudio pendente/legenda), roteia imagem e salva
  if (msg.type === "image" && msg.image?.id) {
    await sendWhatsAppText(
      phoneNumberId,
      from,
      "⏳ Recebi a foto! Analisando a peça com IA e preparando a vitrine...",
      accessToken
    );

    const media = await downloadWhatsAppMedia(msg.image.id, accessToken);
    if (!media) {
      await sendWhatsAppText(
        phoneNumberId,
        from,
        "⚠️ Não consegui baixar a foto da peça. Pode enviar de novo?",
        accessToken
      );
      return;
    }

    const pending = pendingAudioBySender.get(from);
    const hasValidPendingAudio = Boolean(pending && pending.expiresAt > Date.now());
    if (pending) pendingAudioBySender.delete(from);

    const imageBase64 = Buffer.from(media.buffer).toString("base64");
    const extracted = await extractProductFromWhatsApp({
      imageBase64,
      imageMimeType: media.mimeType,
      audioBase64: hasValidPendingAudio ? pending?.audioBase64 : undefined,
      audioMimeType: hasValidPendingAudio ? pending?.audioMimeType : undefined,
      text: msg.image.caption,
    });

    const uploadedOriginalUrl = await uploadBufferToSupabaseStorage(
      media.buffer,
      media.mimeType,
      "whatsapp-raw"
    );

    const fallbackDataUrl = `data:${media.mimeType};base64,${imageBase64}`;
    const sourceUrl = uploadedOriginalUrl || fallbackDataUrl;

    const routed = uploadedOriginalUrl
      ? await routeProductImage({
          sourceImageUrl: uploadedOriginalUrl,
          category: extracted.category,
          isWearable: extracted.isWearable,
        })
      : { finalImageUrl: sourceUrl, pipeline: "original" as const };

    const newProduct: Product = {
      id: `wa-${Date.now()}`,
      title: extracted.title,
      price: extracted.price,
      category: extracted.category,
      size: extracted.size,
      condition: extracted.condition,
      description: extracted.description,
      brand: extracted.brand,
      color: extracted.color,
      status: "available",
      images: [routed.finalImageUrl],
      createdAt: new Date().toISOString(),
      tags: extracted.tags,
      highlight: true,
    };

    const forwardCaption = buildForwardCaption(newProduct);

    // Envia a imagem pronta + legenda formatada para Dona Fátima encaminhar nos grupos
    let sentMsgId: string | null = null;
    if (routed.finalImageUrl.startsWith("http")) {
      sentMsgId = await sendWhatsAppImage(
        phoneNumberId,
        from,
        routed.finalImageUrl,
        forwardCaption,
        accessToken
      );
    } else {
      sentMsgId = await sendWhatsAppText(phoneNumberId, from, forwardCaption, accessToken);
    }

    const saveResult = await saveWhatsAppProductToSupabase(
      newProduct,
      sentMsgId || msg.id
    );

    const statusLine = saveResult.saved
      ? `✅ Publicado no site! (Pipeline: ${routed.pipeline})`
      : `ℹ️ Legenda pronta! (${saveResult.error || "Configure o Supabase para publicar automaticamente no site."})`;

    await sendWhatsAppText(
      phoneNumberId,
      from,
      `${statusLine}\n💡 Dica: responda *vendido* na mensagem acima quando vender esta peça.`,
      accessToken
    );
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === getVerifyToken() && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const payload = (await req.json()) as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            metadata?: { phone_number_id?: string };
            messages?: WhatsAppIncomingMessage[];
          };
        }>;
      }>;
    };

    const tasks: Array<{ msg: WhatsAppIncomingMessage; phoneNumberId: string }> = [];

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        const phoneNumberId =
          value?.metadata?.phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || "";
        for (const msg of value?.messages ?? []) {
          tasks.push({ msg, phoneNumberId });
        }
      }
    }

    if (tasks.length > 0) {
      after(async () => {
        for (const task of tasks) {
          await processWhatsAppMessage(task.msg, task.phoneNumberId);
        }
      });
    }

    return NextResponse.json({ status: "received", count: tasks.length }, { status: 200 });
  } catch (err) {
    console.error("WhatsApp webhook parse error:", err);
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
