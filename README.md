# Semafor Express

Gim kontrol rel kereta multimodal berbasis gestur pose tubuh (MediaPipe Pose Landmarker), perintah suara (Web Speech API), dan keyboard.

## Struktur Direktori

| Direktori | Isi |
| --- | --- |
| `webstack/` | Aplikasi web utama (Vite, React, TanStack Router, MediaPipe, Web Speech API). Lihat [webstack/README.md](./webstack/README.md). |
| `python/` | Modul Python (`uv`, Python 3.14) yang dijalankan melalui Pyodide worker. |
| `docs/diagrams/` | Diagram arsitektur dan alur sistem (`.drawio`). |
| `docs/laporan/` | Dokumen laporan LaTeX. |

## Prasyarat

- Node.js 22+ dan `npm`
- Browser Chromium (Chrome / Edge) untuk Web Speech API; browser lain seperti Firefox otomatis fallback ke mode tanpa suara (`no-op`)
- Webcam (untuk mode Pose) dan mikrofon (untuk mode Suara)
- Opsional: `uv` dan Python 3.14 (untuk pengujian modul di `python/`)

## Cara Menjalankan

### Aplikasi Web (`webstack/`)

```bash
cd webstack
npm install
npm run dev
```

Buka `http://localhost:3000`.

Perintah lain:

```bash
npm test         # jalankan unit test (Vitest)
npm run build    # build produksi
npm run preview  # pratinjau hasil build
npm run lint     # jalankan ESLint
npm run check    # cek format Prettier
```

### Modul Python (`python/`)

```bash
cd python
uv sync
uv run pytest
```

## Kontrol

Mode input dapat dipilih sebagai kombinasi: `Keyboard` atau `Pose` (saling eksklusif), ditambah toggle `Suara` secara independen. Bahasa antarmuka dan pengenalan suara mendukung `ID` dan `EN`.

| Perintah | Gestur Pose | Keyboard | Suara (ID / EN) |
| --- | --- | --- | --- |
| Belok Kiri (`LEFT`) | Angkat tangan kiri | `A` / `ArrowLeft` | `kiri` / `left` |
| Belok Kanan (`RIGHT`) | Angkat tangan kanan | `D` / `ArrowRight` | `kanan` / `right` |
| Berhenti (`STOP`) | Turunkan kedua tangan | `S` / `ArrowDown` | `stop` / `stop` |
| Jalan (`GO`) | Angkat kedua tangan | `W` / `ArrowUp` | `jalan` / `go` |

Saat mode `Suara` aktif, perintah hanya dieksekusi jika gestur/keyboard dan perintah suara cocok dalam jendela sinkronisasi.

## License

This repository uses multiple licenses per component (`MIT AND GPL-3.0-only`). See [LICENSE](./LICENSE) for an overview.

| Scope | License | Full Text |
| --- | --- | --- |
| Main project (`webstack/`, `python/`, and all other files outside the LaTeX template directory) | MIT License | [LICENSE-MIT](./LICENSE-MIT) |
| Report template & derivatives (`docs/laporan/LaTeXIFITERA-main/`) | GNU GPL v3.0 (`GPL-3.0-only`) | [docs/laporan/LaTeXIFITERA-main/LICENSE](./docs/laporan/LaTeXIFITERA-main/LICENSE) |

### Third-Party Attribution

- `docs/laporan/LaTeXIFITERA-main/` is derived from [informatika-itera/LaTeXIFITERA](https://github.com/informatika-itera/LaTeXIFITERA) (Template LaTeX Program Studi Teknik Informatika ITERA, by `martin.manullang@if.itera.ac.id`), licensed under **GNU GPL v3.0**.
