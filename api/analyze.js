import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // 1. Validasi TEAM_ACCESS_CODE (jika env var diaktifkan)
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

  const prompt = `Kamu adalah Senior Individual Financing Analyst (IFA) UMKM Indonesia.
Rinci kebutuhan & pengeluaran secara realistis untuk:
- Kategori: ${kategori || "Produksi"}
- Nama Usaha: ${nama_usaha}
- Skala: ${skala || "Mikro (Rumahan)"}
- Periode: ${periode || "Bulanan"}

Jawab HANYA JSON valid tanpa markdown fence dengan skema:
{
  "ringkasan_usaha": "string",
  "kategori_biaya": {
    "hpp_bahan_baku": [{ "item": "string", "deskripsi": "string", "qty": 1, "satuan": "string", "harga_satuan": 10000 }],
    "operasional_energi": [{ "item": "string", "deskripsi": "string", "qty": 1, "satuan": "string", "harga_satuan": 10000 }],
    "tenaga_kerja_lainnya": [{ "item": "string", "deskripsi": "string", "qty": 1, "satuan": "string", "harga_satuan": 10000 }]
  },
  "pertanyaan_verifikasi_ifa": ["string", "string", "string"]
}`;

  const models = ["gemini-3.5-flash-lite", "gemini-helium"];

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
      console.warn(`[IFA API] Model ${model} gagal:`, err.message);
    }
  }

  return res.status(503).json({
  error: "Semua model gagal merespons.",
  detail: lastError
});
}
