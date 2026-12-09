import type { Product } from "@/types";

const DEFAULT_MODEL_URLS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=900&q=80",
];

function getBaseModelUrl(): string {
  const configured = process.env.VTON_MODEL_IMAGE_URLS?.split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  if (configured && configured.length > 0) {
    return configured[Math.floor(Math.random() * configured.length)];
  }
  return DEFAULT_MODEL_URLS[0];
}

export function shouldUseVirtualTryOn(category: Product["category"], isWearable: boolean): boolean {
  if (!isWearable) return false;
  return category !== "relogios" && category !== "calcados" && category !== "acessorios";
}

export interface ImageRouteResult {
  finalImageUrl: string;
  pipeline: "virtual-try-on" | "studio-bg-removal" | "original";
}

/**
 * Roteia a imagem da peça:
 * - Roupas vestíveis -> Virtual Try-On (fal.ai FASHN) se FAL_KEY estiver configurada.
 * - Relógios, calçados e acessórios -> Remoção de fundo / estúdio (fal.ai BiRefNet) para preservar detalhes.
 * - Sem FAL_KEY ou em caso de falha -> mantém a imagem original enviada (fallback seguro).
 */
export async function routeProductImage(params: {
  sourceImageUrl: string;
  category: Product["category"];
  isWearable: boolean;
}): Promise<ImageRouteResult> {
  const falKey = process.env.FAL_KEY?.trim();
  if (!falKey || !params.sourceImageUrl) {
    return { finalImageUrl: params.sourceImageUrl, pipeline: "original" };
  }

  const useVton = shouldUseVirtualTryOn(params.category, params.isWearable);

  try {
    if (useVton) {
      const res = await fetch("https://fal.run/fal-ai/fashn/tryon/v1.5", {
        method: "POST",
        headers: {
          Authorization: `Key ${falKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model_image: getBaseModelUrl(),
          garment_image: params.sourceImageUrl,
          category: "auto",
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as { images?: Array<{ url?: string }> };
        const generatedUrl = data.images?.[0]?.url;
        if (generatedUrl) {
          return { finalImageUrl: generatedUrl, pipeline: "virtual-try-on" };
        }
      }
    } else {
      const res = await fetch("https://fal.run/fal-ai/birefnet", {
        method: "POST",
        headers: {
          Authorization: `Key ${falKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          image_url: params.sourceImageUrl,
          model: "General Use (Light)",
          operating_resolution: "1024x1024",
          output_format: "png",
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as { image?: { url?: string } };
        const studioUrl = data.image?.url;
        if (studioUrl) {
          return { finalImageUrl: studioUrl, pipeline: "studio-bg-removal" };
        }
      }
    }
  } catch (err) {
    console.warn("fal.ai image pipeline fallback to original:", err);
  }

  return { finalImageUrl: params.sourceImageUrl, pipeline: "original" };
}
