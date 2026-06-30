# Play Store graphics (drop final assets here)

Required for the listing — produce in P8 from the design system / app icon:

| Asset | Spec | File |
|-------|------|------|
| App icon | 512×512 PNG, 32-bit, no alpha for Play icon | `icon.png` |
| Feature graphic | 1024×500 PNG/JPG | `feature-graphic.png` |
| Phone screenshots | ≥2, 16:9 or 9:16, min 1080px | `phone-screenshots/*.png` |
| 7" tablet screenshots | recommended | `tablet-7-screenshots/*.png` |
| 10" tablet screenshots | recommended | `tablet-10-screenshots/*.png` |

Capture screenshots from the release build on phone + tablet emulators once the portals land (P1+).
The in-app adaptive launcher icon is `app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`
(background `#252B60`, white medical cross). The 512×512 Play icon should match it.
