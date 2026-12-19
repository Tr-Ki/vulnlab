# Contributing

Thanks for your interest in this project! It's primarily an educational / portfolio piece,
but contributions that improve clarity, add test coverage, or fix bugs are welcome.

## Scope

This repo is meant to demonstrate **recognizable, well-documented configuration issues**
paired with automated tests — not to be a comprehensive vulnerability catalog or a real
penetration-testing tool. Please keep contributions aligned with that scope:

- ✅ New test cases for existing routes, clearer assertions, better documentation
- ✅ Bug fixes in the demo app or report generator
- ✅ Additional baseline/hardened pairs for other common misconfigurations (new PR, with
  tests for both modes)
- ❌ Real exploit payloads, tooling aimed at third-party targets, or anything that only
  works against systems outside this repo

## Getting started

```bash
git clone <your-fork-url>
cd vulnlab
npm install
npm run demo:hardened   # should pass 11/11
npm run demo:baseline   # should fail 3 tests (CSRF, headers, profile fields)
```

## Submitting changes

1. Fork the repo and create a branch: `git checkout -b my-change`
2. Make your change, and add/update tests in `tests/security-behavior.test.js`
3. Run `npm test` and confirm both `npm run demo:baseline` and `npm run demo:hardened`
   behave as expected
4. Open a pull request describing what changed and why

## Code of conduct

Be respectful and constructive. This is a learning-focused project — questions and
beginner-friendly contributions are welcome.
