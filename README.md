# THERMO-SENTRY — Interactive Passive Thermal Chain Studio

**Live Demo:** https://thermo-sentry.vercel.app

Website interaktif untuk menjelaskan konsep **THERMO-SENTRY** (*Dual-Band Passive Thermal Chain Cyber-Physical Architecture* berbasis **Bio-PCM Sawit** dan **Offline Edge-Colorimetric Vision**) — karya kompetisi **Indonesia Youth Innovation Essay Competition (IYIEC) 2027** subtema *Ketahanan Pangan & Agrikultur*.

Dirancang agar masyarakat awam maupun juri/pakar dapat langsung menguji model fisika perpindahan panas, membedah anatomi kotak tanpa listrik, dan mensimulasikan pemindaian kesegaran luring melalui browser.

---

## Fitur Utama Website

- **Dwi-Bahasa Penuh (`ID / EN`)**: Beralih instan antara Bahasa Indonesia dan Bahasa Inggris di seluruh antarmuka, diagram kanvas, tabel ekonomi, dan Tanya Jawab.
- **Tema Nature & Efek Rail Kursor**: Mode **Terang** (*Botanical Drafting Vellum*) dan **Gelap** (*Forest Obsidian*) lengkap dengan efek jalur kuas/rail spektral 60fps (`Kuas: Aktif`).
- **6 Modul Interaktif**:
  1. **Paradoks Dua Kotak**: Visualisasi penampang aliran panas kotak plastik PP biasa vs insulasi busa vs THERMO-SENTRY SSPCM (28°C tropis & *stress test* hujan 23°C).
  2. **Arsitektur 3 Lapisan & Studio 3D Blender PBR (360° Interaktif)**: Model 3D `thermo_sentry_3d.glb` yang dapat diputar 360°, di-zoom, dibuka tutupnya 100°, dan dibongkar (*Exploded View* 6 lapisan real-time) via Three.js PBR, dilengkapi skema Cold Hub Desa (Lapisan 1) dan verifikasi sekolah (Lapisan 3).
  3. **Lab Simulasi Suhu (0–6 Jam)**: Solver numerik ODE waktu nyata (paritas 100% dengan simulasi Python $\Delta t = 1\text{ s}$) — geser waktu transit, massa pelat SSPCM sawit, ubah cuaca, dan unduh hasil CSV.
  4. **Demo Scanner Edge-CV Sekolah (100% Luring)**: Uji koreksi pencahayaan 4-patch (*Affine 3×3*) dan skor warna CIELAB $\Delta E^*$ beserta pratinjau log audit berantai SHA-256.
  5. **Ekonomi & Ketahanan Cold Hub Desa + 5 Pilar SDGs**: Kalkulator penghematan dapur SPPG dan uji ketahanan arus kas Cold Hub 2,5 ton (*Blended*, *Basis*, dan *Stress Test* petani -30%).
  6. **Tanya Jawab & `THERMO-SCOPE LIVE`**: Jawaban ringkas uji material, operasional dapur, wilayah 3T, dan monitor osiloskop termal sudut layar.

---

## Ringkasan Metrik Terverifikasi

| Metrik | Nilai |
| --- | --- |
| Ketahanan panas aman (>60°C, 28°C tropis) | **5,12 jam** (308 menit; 16× lebih lama dari kotak PP biasa) |
| *Stress test* cuaca hujan dingin (23°C) | **4,32 jam** (259 menit; suhu inti @ 4 jam = 60,2°C) |
| Biaya proteksi per porsi MBG | **Rp82 / porsi** ($\le 0{,}82\%$ anggaran makan; hemat 74–89%) |
| Kelayakan *Solar-Thermal Cold Hub* Desa (2,5 ton) | **DSCR 1,46× – 1,83×** (*payback* 2,37 tahun, tanpa baterai Li-ion) |
| Komponen elektronik di kotak distribusi | **0%** (aman dicuci air panas 70–80°C, bebas *e-waste*) |

---

## Struktur Proyek

Proyek ini dibangun menggunakan **Static HTML5, CSS3, dan ES6 Vanilla Canvas/SVG** tanpa *build step* sehingga super ringan, cepat, dan mudah di-deploy di Vercel.

```text
thermo-sentry-web/
├── index.html    # Struktur semantik 6 modul interaktif (ID default + atribut i18n)
├── styles.css    # Botanical Precision Design System (Light Vellum & Dark Obsidian)
├── app.js        # Engine simulasi ODE termal, kanvas interaktif, i18n ID/EN & cursor rail
├── vercel.json   # Konfigurasi cleanUrls dan security headers Vercel
└── README.md     # Dokumentasi proyek
```

---

## Menjalankan Secara Lokal

Karena tidak memerlukan *bundler* atau Node.js, cukup buka `index.html` langsung di browser atau jalankan server statis sederhana:

```bash
# Menggunakan Python
python -m http.server 8000
# Lalu buka http://localhost:8000
```

## Deploy ke Vercel

1. Hubungkan repositori ini di [Vercel Dashboard](https://vercel.com/new).
2. Biarkan **Framework Preset** pada `Other` (tanpa Build Command, Output Directory `.`).
3. Klik **Deploy** — setiap `git push` ke branch `main` akan otomatis memperbarui situs produksi.

---

## Penulis & Afiliasi

**Ferry Rizky Kurniawan**  
Program Studi Teknik Komputer — Fakultas Ilmu Komputer  
Universitas Brawijaya • IYIEC 2027
