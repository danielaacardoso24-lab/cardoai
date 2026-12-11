# Cardo.AI — Stage 1

## Running the web project
Install with `bun install`, then run `bun run dev`. Run tests with `bun run test --maxWorkers=2`.

This repository uses React, TypeScript and TanStack Start. It is **not an Expo / React Native project**, and it cannot produce native iOS or Android releases. The current Lovable project does not permit adding a native app. Native development and device release testing require a native-capable project.

## Included
Portuguese navigation, original pastel intelligence logo, welcome, account form previews, message composition and explicitly labeled message preview, mode selection, empty history with search, visitor profile, settings, light/dark themes, and preview-specific privacy and terms screens. State is transient and resets on page reload. No credentials are requested or configured. No artificial AI replies or example conversations are presented as real.

## Not included in Stage 1
Real registration, login, recovery, sessions, account deletion, stored messages, history retrieval/deletion, AI generation, files, voice, usage enforcement, final legal documents, SQL migrations, provider functions, native projects or release artifacts. UI explains unavailable services instead of faking success.

## Stage 2
Enable Lovable Cloud, connect email authentication with confirmation and recovery, and create owner-private profiles, conversations and messages with appropriate policies, foreign keys and indexes. Confirm the profile data requirement before implementing authentication. Test sign-up, confirmation, login, reset, sign-out, isolation and deletion. On this stack server execution uses TanStack server functions rather than Edge Functions.

## Later stages
Stage 3 connects stored conversation history. Stage 4 connects the secure AI service with full conversation context and per-mode instructions. Stage 5 adds validated usage controls and final error handling. Stage 6 requires a real native project for Android and iOS verification. Product legal documents need the actual legal owner, privacy contact, retention policy and provider disclosures before launch.
