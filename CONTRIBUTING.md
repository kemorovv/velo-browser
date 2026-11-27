# Contributing to VELO Browser

Thank you for your interest in contributing to **VELO Browser**!

## Guiding Principles
1. **No built-in AI, ads, or telemetry:** Pull requests introducing AI assistants, analytics, or unrequested background network traffic will be rejected.
2. **Real browser architecture:** Never replace native WebView2 child views with `<iframe>` workarounds.
3. **Preserve official branding:** Use the official VELO logo and color tokens (`#111827`, `#8B9EFF`, `#F4F7FF`).
4. **Russian UI consistency:** Keep all user-facing browser UI strings in clear, natural Russian.

## Workflow
1. Fork the repository and create a feature branch (`git checkout -b feat/my-feature`).
2. Verify changes locally on Windows x64:
   ```powershell
   npm run typecheck
   npm run build
   cd src-tauri && cargo test
   ```
3. Open a Pull Request describing the change and test results.
