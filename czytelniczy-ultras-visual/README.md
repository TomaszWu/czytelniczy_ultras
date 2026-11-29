# Czytelniczy Ultras — visual handoff

1. Przekaż Claude Code cały katalog (lub rozpakuj ZIP w projekcie).
2. Poleć mu przeczytać `DESIGN.md` i porównać `references/homepage-desktop.png` z pozostałymi makietami.
3. Wykorzystaj istniejące `assets/` zamiast generować nową postać i logo.
4. Zastąp wyłącznie demonstracyjne treści właściwymi danymi z archiwum Instagrama. Nie kopiuj `references/sample-photos/` do publicznej strony.
5. Pamiętaj, że pakiet zawiera wizualne referencje, a nie gotową aplikację.

**Krótka instrukcja dla Claude Code:**

> Read DESIGN.md. Implement the website in Astro as a fully static site. Use references/homepage-desktop.png as the approved visual identity, the other reference PNGs for layout and responsive behavior, and assets/ for the actual reusable illustrations. Do not redraw the mascot or logo. Preserve portrait 3:4 photography without overlays and allow unrestricted review length. Treat all example numbers, book metadata, error images and captions as illustrative only; use verified user content. Run a browser screenshot review against the references before declaring completion.
