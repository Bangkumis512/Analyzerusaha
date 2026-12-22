import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // 1. Validasi TEAM_ACCESS_CODE
  const requiredCode = process.env.TEAM_ACCESS_CODE;
  if (requiredCode) {
    const providedCode = req.headers["x-team-code"];
    if (!providedCode || providedCode !== requiredCode) {
      return res.status(401).json({ error: "Kode akses tim tidak valid atau kosong." });
    }
  }

  // 2. Validasi input
  const { kategori, nama_usaha, skala, periode } = req.body || {};
  if (!nama_usaha || typeof nama_usaha !== "string") {
    return res.status(400).json({ error: "nama_usaha wajib diisi." });
  }

  // Prompt ringkas & hemat token (~40-50% lebih kecil dari versi awal)
  const prompt = `Analis kredit UMKM Indonesia. Buat rincian biaya realistis (maks 3-4 item/kategori, deskripsi maks 7 kata):
Kategori: ${kategori || "Produksi"} | Usaha: ${nama_usaha.slice(0, 80)} | Skala: ${skala || "Mikro (Rumahan)"} | Periode: ${periode || "Bulanan"}

Hanya JSON valid tanpa markdown:
{"ringkasan_usaha":"1 kalimat singkat","kategori_biaya":{"hpp_bahan_baku":[{"item":"","deskripsi":"","qty":1,"satuan":"","harga_satuan":10000}],"operasional_energi":[{"item":"","deskripsi":"","qty":1,"satuan":"","harga_satuan":10000}],"tenaga_kerja_lainnya":[{"item":"","deskripsi":"","qty":1,"satuan":"","harga_satuan":10000}]},"pertanyaan_verifikasi_ifa":["","",""]}`;

  // Prioritaskan gemini-3.5-flash-lite (Free tier: 15 RPM / 500 RPD) dibanding gemini-helium (5 RPM / 20 RPD)
  const models = ["gemini-3.5-flash-lite", "gemini-helium"];
  let lastError = "";

  for (const model of models) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        store: false,
      });

      const raw = (interaction.output_text || "")
        .replace(/```json\s*/gi, "")
        .replace(/```/g, "")
        .trim();

      const parsed = JSON.parse(raw);
      return res.status(200).json(parsed);
    } catch (err) {
      lastError = `${model}: ${err.message}`;
      console.warn(`[IFA API] Model ${model} gagal:`, err.message);
    }
  }

  return res.status(503).json({
    error: "Semua model sedang sibuk, gunakan fallback lokal.",
    detail: lastError,
  });
}
