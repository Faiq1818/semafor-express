| Mode Operasi | FPS Arena (Avg / Min) | Inferensi Pose (ms) | Latensi Suara (ms) | Latensi Total (ms) |
| :--- | :---: | :---: | :---: | :---: |
| Keyboard Saja | 60.0 / 58.2 | - | - | 8.9 |
| Pose Saja (GPU) | 58.1 / 53.1 | 20.4 | - | 250.7 |
| Keyboard + Suara | 60.0 / 58.3 | - | 947.3 | 384.1 |
| Pose + Suara (Rule 5) | 58.7 / 53.0 | 16.9 | 1585.9 | 365.0 |

Detail statistik (P95, 1% Low FPS, N sampel):
- **Keyboard Saja**: durasi=60.0s, 1%Low=57.8 FPS, frames=3599, totalP95=15.9ms (n=45)
- **Pose Saja**: durasi=60.0s, 1%Low=21.0 FPS, frames=3484, poseP95=41.5ms, poseFPS=13.3, delegate=GPU, totalP95=275.0ms (n=31)
- **Keyboard + Suara**: durasi=60.0s, 1%Low=56.8 FPS, frames=3600, voiceP95=1574.0ms (n=40, cloud), totalP95=738.0ms (n=12)
- **Pose + Suara (Rule 5)**: durasi=60.0s, 1%Low=22.2 FPS, frames=3520, poseP95=37.4ms, poseFPS=13.3, delegate=GPU, voiceP95=5641.0ms (n=32, cloud), totalP95=716.8ms (n=9)

Perangkat uji: cores=12, screen=1920x1080 @1x, viewport=1272x884, UA=`Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36`