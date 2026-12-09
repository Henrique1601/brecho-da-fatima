import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

import { GET } from "../src/app/api/whatsapp/webhook/route";
import { fallbackExtractFromText } from "../src/lib/aiMultimodal";
import { routeProductImage, shouldUseVirtualTryOn } from "../src/lib/imagePipeline";
import { isAuthorizedWhatsAppSender } from "../src/lib/whatsappMedia";

describe("GET /api/whatsapp/webhook", () => {
  it("returns hub.challenge with 200 when verify token matches", async () => {
    const prev = process.env.WHATSAPP_VERIFY_TOKEN;
    process.env.WHATSAPP_VERIFY_TOKEN = "meu_token_secreto";
    try {
      const req = new NextRequest(
        "https://brechodafatima.netlify.app/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=meu_token_secreto&hub.challenge=987654"
      );
      const res = await GET(req);
      assert.equal(res.status, 200);
      assert.equal(await res.text(), "987654");
    } finally {
      if (prev === undefined) delete process.env.WHATSAPP_VERIFY_TOKEN;
      else process.env.WHATSAPP_VERIFY_TOKEN = prev;
    }
  });

  it("returns 403 when verify token does not match", async () => {
    const prev = process.env.WHATSAPP_VERIFY_TOKEN;
    process.env.WHATSAPP_VERIFY_TOKEN = "meu_token_secreto";
    try {
      const req = new NextRequest(
        "https://brechodafatima.netlify.app/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=987654"
      );
      const res = await GET(req);
      assert.equal(res.status, 403);
    } finally {
      if (prev === undefined) delete process.env.WHATSAPP_VERIFY_TOKEN;
      else process.env.WHATSAPP_VERIFY_TOKEN = prev;
    }
  });
});

describe("aiMultimodal fallback extraction", () => {
  it("extracts wearable clothing details (title, size, price, category)", () => {
    const res = fallbackExtractFromText("Vestido Farm floral M 85 reais");
    assert.equal(res.price, 85);
    assert.equal(res.size, "M");
    assert.equal(res.category, "feminino");
    assert.equal(res.isWearable, true);
    assert.equal(res.lookSuggestions.length, 3);
  });

  it("identifies watches and shoes as non-wearable for VTON", () => {
    const watch = fallbackExtractFromText("Relógio Casio vintage dourado 150 reais");
    assert.equal(watch.category, "relogios");
    assert.equal(watch.isWearable, false);
    assert.equal(watch.price, 150);

    const shoe = fallbackExtractFromText("Tênis Nike branco 39 120 reais");
    assert.equal(shoe.category, "calcados");
    assert.equal(shoe.size, "39");
    assert.equal(shoe.isWearable, false);
  });
});

describe("imagePipeline routing", () => {
  it("selects Virtual Try-On only for wearable clothing categories", () => {
    assert.equal(shouldUseVirtualTryOn("feminino", true), true);
    assert.equal(shouldUseVirtualTryOn("masculino", true), true);
    assert.equal(shouldUseVirtualTryOn("relogios", true), false);
    assert.equal(shouldUseVirtualTryOn("calcados", false), false);
    assert.equal(shouldUseVirtualTryOn("acessorios", false), false);
  });

  it("falls back to original image when FAL_KEY is not set", async () => {
    const prev = process.env.FAL_KEY;
    delete process.env.FAL_KEY;
    try {
      const result = await routeProductImage({
        sourceImageUrl: "https://example.com/foto.jpg",
        category: "feminino",
        isWearable: true,
      });
      assert.equal(result.pipeline, "original");
      assert.equal(result.finalImageUrl, "https://example.com/foto.jpg");
    } finally {
      if (prev !== undefined) process.env.FAL_KEY = prev;
    }
  });
});

describe("whatsappMedia sender authorization", () => {
  it("allows any sender when WHATSAPP_ADMIN_PHONE is unset and filters when set", () => {
    const prev = process.env.WHATSAPP_ADMIN_PHONE;
    delete process.env.WHATSAPP_ADMIN_PHONE;
    try {
      assert.equal(isAuthorizedWhatsAppSender("5513999990000"), true);
      process.env.WHATSAPP_ADMIN_PHONE = "5513974047020";
      assert.equal(isAuthorizedWhatsAppSender("5513974047020"), true);
      assert.equal(isAuthorizedWhatsAppSender("5511988887777"), false);
    } finally {
      if (prev === undefined) delete process.env.WHATSAPP_ADMIN_PHONE;
      else process.env.WHATSAPP_ADMIN_PHONE = prev;
    }
  });
});
