import type { Product } from "@/types";
import { generateLookSuggestions } from "@/lib/lookSuggestions";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

const VALID_CATEGORIES: ReadonlySet<Product["category"]> = new Set([
  "feminino",
  "masculino",
  "calcados",
  "relogios",
  "acessorios",
  "vintage",
  "infantil",
]);

const VALID_CONDITIONS: ReadonlySet<Product["condition"]> = new Set([
  "Novo com Etiqueta",
  "Excelente estado (Como Novo)",
  "Ótimo estado",
  "Bom estado vintage",
]);

export interface MultimodalInput {
  imageBase64?: string;
  imageMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
  text?: string;
}

export interface ExtractedWhatsAppProduct {
  title: string;
  price: number;
  category: Product["category"];
  size: string;
  condition: Product["condition"];
  brand?: string;
  color?: string;
  description: string;
  isWearable: boolean;
  lookSuggestions: string[];
  tags: string[];
}

function inferCategoryFromText(text: string): Product["category"] {
  const t = text.toLowerCase();
  if (/rel[oó]gio|smartwatch|cron[oô]grafo/.test(t)) return "relogios";
  if (/t[eê]nis|sapato|sand[aá]lia|bota|rasteirinha|chinelo|salto|mocassim/.test(t)) return "calcados";
  if (/bolsa|cinto|chap[eé]u|bon[eé]|[oó]culos|colar|brinco|pulseira|mochila|carteira/.test(t)) {
    return "acessorios";
  }
  if (/infantil|crian[cç]a|beb[eê]|menino|menina/.test(t)) return "infantil";
  if (/masculin|homem|camisa social|gravata/.test(t)) return "masculino";
  if (/vintage|retr[oô]|anos 90|anos 80|tweed|garimpo raro/.test(t)) return "vintage";
  return "feminino";
}

function inferWearable(category: Product["category"]): boolean {
  return category !== "relogios" && category !== "calcados" && category !== "acessorios";
}

export function fallbackExtractFromText(rawText = ""): ExtractedWhatsAppProduct {
  const clean = rawText.trim();
  const priceMatch = clean.match(/(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|conto)?/i);
  const price = priceMatch ? Math.max(1, parseFloat(priceMatch[1].replace(",", "."))) : 49.9;

  const sizeMatch = clean.match(/\b(PP|P|M|G|GG|XG|Plus Size|Único|Unico|3[4-9]|4[0-6])\b/i);
  const size = sizeMatch ? sizeMatch[1].toUpperCase() : "M";

  const category = inferCategoryFromText(clean);
  const title = clean
    ? clean.replace(/(?:r\$\s*)?\d+(?:[.,]\d{1,2})?\s*(?:reais|real)?/gi, "").trim().slice(0, 70) ||
      "Peça Exclusiva Brechó da Fátima"
    : "Peça Exclusiva Brechó da Fátima";

  const condition: Product["condition"] = /etiqueta|novo/i.test(clean)
    ? "Novo com Etiqueta"
    : /vintage/i.test(clean)
      ? "Bom estado vintage"
      : "Excelente estado (Como Novo)";

  const description = `✨ Garimpo Exclusivo no Brechó da Fátima!\n\n${title}\n🏷️ Tamanho: ${size} | Condição: ${condition}\n📍 Rua Antonio Bento, 76 (Fundos) - Vila Mathias, Santos/SP\n📲 Reserve direto pelo WhatsApp antes que outra pessoa leve!`;

  return {
    title,
    price,
    category,
    size,
    condition,
    description,
    isWearable: inferWearable(category),
    lookSuggestions: generateLookSuggestions({ title, category }),
    tags: ["brechodafatima", "garimpo", category, "santos"],
  };
}

export async function extractProductFromWhatsApp(
  input: MultimodalInput
): Promise<ExtractedWhatsAppProduct> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return fallbackExtractFromText(input.text);
  }

  try {
    const parts: Array<Record<string, unknown>> = [];

    if (input.imageBase64 && input.imageMimeType) {
      parts.push({
        inlineData: {
          mimeType: input.imageMimeType,
          data: input.imageBase64,
        },
      });
    }

    if (input.audioBase64 && input.audioMimeType) {
      parts.push({
        inlineData: {
          mimeType: input.audioMimeType,
          data: input.audioBase64,
        },
      });
    }

    parts.push({
      text: [
        "Você é a especialista de curadoria do Brechó da Fátima (Santos/SP).",
        "Analise a imagem e/ou áudio e/ou texto da dona da loja e extraia os dados estruturados da peça em português do Brasil.",
        input.text ? `Texto/legenda enviada: "${input.text}"` : "",
        "",
        "Responda APENAS com JSON válido contendo:",
        '- "title": string (título comercial curto e atraente, sem preço)',
        '- "price": number (preço em reais; se não informado, estime 59.9)',
        '- "category": exatamente um de ["feminino","masculino","calcados","relogios","acessorios","vintage","infantil"]',
        '- "size": string (ex: "PP","P","M","G","GG","39","Único")',
        '- "condition": exatamente um de ["Novo com Etiqueta","Excelente estado (Como Novo)","Ótimo estado","Bom estado vintage"]',
        '- "brand": string opcional (ou "")',
        '- "color": string opcional (ou "")',
        '- "description": string (copy acolhedora de brechó, 2 a 4 frases, destacando peça única e sustentabilidade)',
        '- "isWearable": boolean (true para roupas vestíveis; false para relógios, calçados, bolsas e acessórios)',
        '- "lookSuggestions": array com exatamente 3 sugestões curtas de combinação',
        '- "tags": array com 4 hashtags sem #',
      ]
        .filter(Boolean)
        .join("\n"),
    });

    const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.35,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini status ${response.status}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawJson) throw new Error("Resposta vazia do Gemini");

    const parsed = JSON.parse(rawJson) as Partial<ExtractedWhatsAppProduct>;
    const fallback = fallbackExtractFromText(input.text);

    const category =
      parsed.category && VALID_CATEGORIES.has(parsed.category)
        ? parsed.category
        : fallback.category;

    const condition =
      parsed.condition && VALID_CONDITIONS.has(parsed.condition)
        ? parsed.condition
        : fallback.condition;

    const title =
      typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : fallback.title;

    return {
      title,
      price: typeof parsed.price === "number" && parsed.price > 0 ? parsed.price : fallback.price,
      category,
      size: typeof parsed.size === "string" && parsed.size.trim() ? parsed.size.trim() : fallback.size,
      condition,
      brand: typeof parsed.brand === "string" && parsed.brand.trim() ? parsed.brand.trim() : undefined,
      color: typeof parsed.color === "string" && parsed.color.trim() ? parsed.color.trim() : undefined,
      description:
        typeof parsed.description === "string" && parsed.description.trim()
          ? parsed.description.trim()
          : fallback.description,
      isWearable:
        typeof parsed.isWearable === "boolean" ? parsed.isWearable : inferWearable(category),
      lookSuggestions:
        Array.isArray(parsed.lookSuggestions) && parsed.lookSuggestions.length > 0
          ? parsed.lookSuggestions.slice(0, 3).map(String)
          : generateLookSuggestions({ title, category, color: parsed.color }),
      tags:
        Array.isArray(parsed.tags) && parsed.tags.length > 0
          ? parsed.tags.slice(0, 5).map((t) => String(t).replace(/^#/, ""))
          : fallback.tags,
    };
  } catch (err) {
    console.warn("aiMultimodal fallback triggered:", err);
    return fallbackExtractFromText(input.text);
  }
}
