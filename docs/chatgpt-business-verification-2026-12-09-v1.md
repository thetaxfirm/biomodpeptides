# ChatGPT business profile verification tag, December 9 2026

- Requested by: owner (for the ChatGPT business profile set up by staff support).
- Change: `lib/seo.ts` `routeMetadata` adds `<meta name="business-profile-verification" content="e84Gcr3KJr3HIdoCjT8Y3fnZqoZ2EOkEIIMQV6oSYNk">` to the home page `/` only, on every home URL (query strings included). Bing `msvalidate.01` tags unchanged (still indexable home page only).
- Affected URL: https://trybiomod.com/ (head only; no visible change).
- Checks: `npm run check:release` passed (TypeScript + 182 suites); `BIOMOD_DEPLOY=true npm run build` passed.
- Source commit: f8fd564 on main (pushed Dec 9 2026; Workers Builds deploy from main).
- Live verification (Dec 11 2026): `curl https://trybiomod.com/` returns `<meta name="business-profile-verification" content="e84Gcr3KJr3HIdoCjT8Y3fnZqoZ2EOkEIIMQV6oSYNk"/>` in the head. Gap: ChatGPT-side verification is done by staff in their ChatGPT account, not checked here.
