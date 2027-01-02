# Dependencies and attribution / 依赖与署名

## Runtime / 运行时

The current source tree includes an independent session index, desktop connector and browser panel. No third-party dashboard checkout, installer or patch is required. [Codex Dashboard](https://github.com/Nobody0803102/codex-dashboard) was the historical integration and a behavioral reference for compatibility. This project's MIT license applies to original Inline work and does not grant rights to external software or material in prior revisions.

当前版本自行实现日志索引、桌面连接和独立面板，克隆后无需下载其他项目。历史版本曾集成外部仪表盘，原项目及历史版本中的第三方内容不适用本项目的 MIT 授权。

## Other software

- Git, Node.js, Windows PowerShell, Windows components and the Store client are supplied separately. Inline uses built-in Node modules and browser APIs. No npm runtime packages are installed. The optional title helper uses the desktop Codex CLI. The shortcut installer reads icons from the installed app. Keep those icons out of releases.
- [agy-capsule](https://github.com/Lumidarin/agy-capsule/tree/803c5ecf375d6eb9b11f41e44cfa2a955a2af0a2) informed the panel interactions described in the [design notes](docs/inline-usage-spec.md). [Codex Monitor](https://github.com/KevinKE93/Codex-Monitor) and [Codex Dream Skin](https://github.com/Fei-Away/Codex-Dream-Skin) were research references. None of these three checkouts is required at runtime.
- Chrome is optional for the isolated UI test. GitHub Actions uses checkout and setup-node for CI only.

## MIT notices for agy-capsule and Codex Monitor

Copyright (c) 2026 Lumidarin

Copyright (c) 2026 Kevin Ke

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Orbit artwork / 天体素材

- Lunar and Earth sphere renders use [Three.js example textures](https://github.com/mrdoob/three.js/tree/dev/examples/textures/planets) (`moon_1024.jpg`, `earth_atmos_2048.jpg`, `earth_lights_2048.png`).
- [Solar imagery](https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg) courtesy of NASA/SDO and the AIA science team. [Andromeda, PIA04921](https://images-assets.nasa.gov/image/PIA04921/PIA04921~medium.jpg) courtesy of NASA/JPL-Caltech.
- Original JPEG and PNG textures are bundled for offline WebGL rendering alongside rendered WebP previews. Third-party artwork retains its own terms. Interaction inspired by [Mimo’s demo shared by Liszt](https://x.com/Liszt639/status/2138274910736728149).
