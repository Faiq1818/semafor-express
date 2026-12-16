# Semafor Express

![Tangkapan layar permainan Semafor Express](./assets/screenshotReadme.png)

Gim kontrol rel kereta multimodal berbasis gestur pose tubuh (MediaPipe Pose Landmarker), perintah suara (Web Speech API), dan keyboard.

## Prasyarat

- Node.js 22+ dan `npm`
- Browser yang mendukung `SpeechRecognition` / `webkitSpeechRecognition` (Web Speech API) pada konteks aman (`localhost` / HTTPS); browser yang belum mendukungnya otomatis fallback ke mode tanpa suara (`no-op`)
- Webcam (untuk mode Pose) dan mikrofon (untuk mode Suara)

### Dukungan Browser (`SpeechRecognition`)

| Browser | Versi Minimum              | Catatan                                      |
| ------- | -------------------------- | -------------------------------------------- |
| Chrome  | 25+ (Desktop & Android)    | Prefix `webkitSpeechRecognition`             |
| Edge    | 79+                        | Prefix `webkitSpeechRecognition`             |
| Safari  | 14.1+ (macOS), 14.5+ (iOS) | Prefix `webkitSpeechRecognition`             |
| Firefox | 160+ (Desktop)             | On-device; belum didukung di Firefox Android |

Referensi: [MDN Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) · [MDN `SpeechRecognition` Browser Compatibility](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition#browser_compatibility)

## Cara Menjalankan

```bash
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

## Benchmark (FPS & Latensi)

Gunakan build produksi agar hasil tidak terpengaruh overhead mode dev:

```bash
npm run build && npm run preview
```

Buka salah satu URL berikut di browser:

- `http://localhost:4173/?bench=1` — aktifkan panel benchmark (delegate: GPU)
- `http://localhost:4173/?bench=1&delegate=cpu` — paksa inferensi pose menggunakan CPU

- `https://semaforx.kerapu.net/?bench=1` — aktifkan panel benchmark (delegate: GPU)
- `https://semaforx.kerapu.net/?bench=1&delegate=cpu` — paksa inferensi pose menggunakan CPU

## License

This repository uses multiple licenses per component (`MIT AND GPL-3.0-only`). See [LICENSE](./LICENSE) for an overview.

| Scope                                                                                     | License                       | Full Text                                                                          |
| ----------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------- |
| Main project (all application source code and files outside the LaTeX template directory) | MIT License                   | [LICENSE-MIT](./LICENSE-MIT)                                                       |
| Report template & derivatives (`docs/laporan/LaTeXIFITERA-main/`)                         | GNU GPL v3.0 (`GPL-3.0-only`) | [docs/laporan/LaTeXIFITERA-main/LICENSE](./docs/laporan/LaTeXIFITERA-main/LICENSE) |

### Third-Party Attribution

- `docs/laporan/LaTeXIFITERA-main/` is derived from [informatika-itera/LaTeXIFITERA](https://github.com/informatika-itera/LaTeXIFITERA) (Template LaTeX Program Studi Teknik Informatika ITERA, by `martin.manullang@if.itera.ac.id`), licensed under **GNU GPL v3.0**.
