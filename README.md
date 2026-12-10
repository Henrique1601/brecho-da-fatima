<p align="center">
  <img src="https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=1200" width="100%" alt="Brechó da Fátima Banner" style="border-radius: 20px; max-height: 380px; object-fit: cover;" />
</p>

<h1 align="center">👗 Brechó da Fátima — Marketplace & Curadoria Vintage</h1>

<p align="center">
  <strong>Plataforma moderna de marketplace e curadoria de moda circular e sustentável em Santos/SP.</strong><br>
  Sem atrito de carrinhos burocráticos • Conexão direta com WhatsApp & Buffer Instagram • Inteligência Artificial para catalogação.
</p>

<p align="center">
  <a href="https://brechodafatima.netlify.app">
    <img src="https://img.shields.io/badge/Status-Online%20em%20Produção-success?style=for-the-badge&logo=netlify" alt="Netlify Status">
  </a>
  <a href="https://brechodafatima.netlify.app">
    <img src="https://img.shields.io/badge/Demo-Acessar%20Loja-rose?style=for-the-badge&logo=google-chrome" alt="Demo">
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License MIT">
  </a>
  <img src="https://img.shields.io/badge/Next.js-16%20Turbopack-black?style=for-the-badge&logo=next.js" alt="Next.js">
  <img src="https://img.shields.io/badge/Tailwind-CSS%20v4-38bdf8?style=for-the-badge&logo=tailwindcss" alt="Tailwind CSS">
</p>

---

## 🌟 Visão Geral

O **Brechó da Fátima** é um marketplace desenvolvido com estética e experiência inspiradas em grandes marcas de moda e esporte (estilo Nike, Adidas e Zara), adaptado à realidade ágil e acolhedora do comércio local e brechós vintage:

* 🛍️ **Venda Direta sem Burocracia:** Elimina carrinhos complicados. Cada peça possui botão direto com link personalizado para negociação no WhatsApp com **Dona Fátima**.
* ❤️ **Sacola de Favoritos com Envio Agrupado:** A cliente marca os corações das peças desejadas e envia uma lista completa e somada direto no WhatsApp com um único toque.
* 🏷️ **Controle de Peça Vendida (`Vendido ✓` / `Disponível`):** Permite alternar o status instantaneamente. Peças vendidas exibem selo exclusivo e desabilitam botões de compra.
* 🤖 **Drag & Drop com IA de Catalogação:** Arraste de fotos com geração automática de títulos persuasivos, descrição, estado de conservação e hashtags para redes sociais.
* 📲 **Conexão com Buffer para Instagram:** Agendamento rápido de postagens e stories para o [@brechodafatimaa](https://www.instagram.com/brechodafatimaa?obrf=aHg0d2J1NHlucHhv).
* 🎙️ **Automação via WhatsApp Cloud API (`/api/whatsapp/webhook`):** Recebe foto + áudio da loja, extrai dados via **Gemini 2.5 Flash**, roteia roupas para *Virtual Try-On* (`fal.ai`) e relógios/calçados/acessórios para estúdio/fundo limpo, salva no Supabase e devolve legenda pronta para encaminhar. Responder *"vendido"* dá baixa automática no site.
* 🖨️ **Etiqueta QR Code & PWA:** Geração de etiquetas imprimíveis com QR Code apontando para `/?peca=<id>`, Dark/Light Mode e suporte instalável (PWA).
* 📍 **Localização Física & Rotas:** Mapa interativo em Santos/SP com atalhos de 1 toque para **Google Maps**, **Waze** e solicitação de viagem no **Uber**.
* 🔐 **Segurança com PIN:** Proteção por senha (`1313`) para operações administrativas (cadastro, edição, exclusão e marcação de vendido).

---

## 🏗️ Stack Tecnológica

| Camada | Tecnologia |
| :--- | :--- |
| **Framework Full-Stack** | Next.js 16 (App Router + Turbopack) |
| **Linguagem** | TypeScript com tipagem estrita |
| **Estilização** | Tailwind CSS v4 + Design Tokens modernos |
| **Animações & Motion** | Framer Motion + Canvas Confetti |
| **Ícones** | Lucide React + SVG otimizado |
| **Hospedagem & Deploy** | Netlify Edge (CI/CD Automático) |
| **Repositório** | GitHub (Padrão Ouro) |

---

## 📍 Localização da Loja Física

* **Endereço:** Rua Antonio Bento, 76 (Entrada pelos fundos)  
* **Bairro:** Vila Mathias — Santos / SP  
* **CEP:** 11075-260  
* **WhatsApp:** [(13) 97404-7020](https://wa.me/5513974047020)  
* **Instagram Oficial:** [@brechodafatimaa](https://www.instagram.com/brechodafatimaa?obrf=aHg0d2J1NHlucHhv)

---

## 🚀 Como Rodar Localmente

1. **Clone o repositório:**
   ```bash
   git clone https://github.com/Henrique1601/brecho-da-fatima.git
   cd brecho-da-fatima
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   ```

3. **Inicie o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```

4. Abra no navegador: [http://localhost:3000](http://localhost:3000)

---

## 📄 Licença

Distribuído sob a licença **MIT**. Consulte o arquivo [`LICENSE`](LICENSE) para mais informações.
