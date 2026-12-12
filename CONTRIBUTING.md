# Contributing

Cymal is developed in a private monorepo and published here as a one-way mirror, so this
repository can take some kinds of contribution and not others.

## Issues: welcome

- **[Bug report](../../issues/new?template=bug_report.yml)** — something behaves differently from
  what it should. A snippet that reproduces it is worth more than anything else you can write.
- **[Proposal](../../issues/new?template=proposal.yml)** — a new feature, or a change to how
  something already works.
- **[Submit a track](../../issues/new?template=music.yml)** — offer a track to ship with Cymal.

## Tracks: send them as issues

Cymal ships starter tracks so a first-time visitor hears something immediately. Tracks from other
people are welcome, through the **Submit a track** issue above.

An accepted track is added in the development repository, credited to you, and appears in the next
release. By submitting one you confirm it is your own work and agree to it being published under
this project's AGPL-3.0 licence — the same licence as the rest of the repository. There is no
agreement to sign.

If the track uses sample banks rather than only the built-in synths, say which: Cymal records every
sound's licence in [CREDITS.md](CREDITS.md), and an exported WAV or MP4 carries those sounds with it.

## Pull requests: not accepted

This repository is generated from the development repository by an export script. Nothing committed
here flows back, so a pull request cannot be merged — it can only be closed, which is a poor return
on the time it takes to write one. A bot closes pull requests with a link back to here.

That is a limit of the mirror, not a judgement on the change. **Open an issue instead**: a bug
report with a reproducing snippet, or a proposal describing the change, is as useful as a patch and
is where the work actually lands.

## How a fix reaches you

1. You open an issue here.
2. The change is made in the development repository, where the tests and CI live.
3. The export script publishes a new version here, and the fix goes live at
   [cymal.lucidum.dev](https://cymal.lucidum.dev/).

The issue is closed with the release that contains it.
