# Stav projektu: rap-knowledge-graph (4rap.cz)

> **Aktualizace:** 2026-12-23
> **Branch:** `main`
> **Commit:** `8fabffe4`
> **Live:** https://4rap.cz (Vercel)
> **Stack:** Next.js 16, React 19, Tailwind 4, TypeScript 6, MDX

## Aktuální stav

- **15 336 aktivních entit** a **66 344 hran** v build cache.
- Rozdělení cache: 12 284 tracks, 1007 alb, 638 claims, 587 interpretů, 373 producentů, 145 labelů, 116 žánrů, 83 interviews, 47 lokalit, 24 stylů, 18 článků, 9 kolektivů a 5 scén.
- **295 souborů** ve `scripts/`.
- **44 souborů** `page.tsx` v `src/app/`.
- **37 testovacích souborů** pro unit a E2E/regresní pokrytí.
- Build cache obsahuje `entities.json`, `graph.json`, `graph-layout.json`, `inbound.json`, `indexation-state.json`, `routes.json` a `search-index.json`.

## Ověřené výsledky

- `npm run cache:validate` — prošlo: 15 338 načtených entit, 0 validačních chyb.
- `npm run cache:build` — prošlo: 15 336 entit a 66 344 hran, cache byla znovu vytvořena.
- `npm test` — prošlo 149 testů v 23 suites.
- `npm run lint` — neprošlo: 1 error a 349 warnings.

## Blokující problémy

- Jediný lint error je `prefer-const` v `src/lib/ai/ask.ts:143`.
- 349 lint warnings obsahuje zejména explicitní typy `any`, nepoužité typy a varování ESLint.
- Tyto problémy neovlivňují průchod validačního cache gate ani unit testů.

## Rizika a další práce

- Udržovat README, ROADMAP a počty entit synchronizované s `.content-cache/`.
- Před produkčním nasazením spustit cache build, testy a lint gate.
- Nezařazovat AI/Rap Monitor data jako autoritativní fakta bez ověření.
- Udržet scope CZ/SK rap; zahraniční feat-only entity nebudou samostatné.
- Nasazení na Vercel se provádí jen po explicitním potvrzení.
