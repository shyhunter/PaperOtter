# Security Policy

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Email the address shown in the app under **About → Send feedback**. That is the
reliable route today.

Once this repository is public, GitHub's private reporting (*Security → Report a
vulnerability*) will be the preferred channel; it is not available on a private
repository, which this one currently is.

Please include: what you found, how to reproduce it, the PaperOtter version
(About dialog), and your OS. If you have a proof of concept, attach it.

Expect an acknowledgement within a week. There is no bounty programme.

## What is in scope

PaperOtter is a local desktop application. It has no server, no account system and
no telemetry, so the interesting surface is narrower than for a web app:

- **Arbitrary code execution** via a crafted PDF, image or document. Files are
  parsed by pdf.js and pdf-lib in the webview, and by qpdf and the Rust
  `image` crate outside it.
- **Escaping the file-access scope.** The app may only read and write under
  Documents, Downloads, Desktop and the system temp directory; anything that
  reaches beyond those is a bug.
- **Anything that makes the app reach the network.** PaperOtter is offline by
  design. Two outbound URLs are allow-listed: the GitHub releases endpoint for
  the update check and a feedback-config file. Any other outbound request is a
  finding.
- **Bundled dependencies**, including the statically linked qpdf.

## What is not in scope

- The unsigned-binary warnings on macOS ("PaperOtter is damaged") and Windows
  SmartScreen. These are known and expected until code signing is in place; see
  the release notes for the workaround.
- Denial of service through deliberately enormous or malformed input, unless it
  escalates to something worse than the app becoming unresponsive.
- Findings that require an attacker to already have code execution on the
  machine.

## Standing dependency advisories

`npm audit --omit=dev` runs on every pull request and currently reports nothing.
The full `npm audit`, dev and test tooling included, reports nothing as of
2026-12-28, after the domutils fix below. The Security workflow runs it on
every PR and on main as a warning step: each dev-only advisory shows as an
annotation, never as a red check, because dev tooling is not shipped. December 2026 brought four
(glob, minimatch, cross-spawn, ws), each a lockfile-only update within the
ranges already requested, then vite (#90) and parse5. Where a dev tool pins a vulnerable
transitive package, the fix is a `package.json` override scoped to that one consumer (glob under
`@wdio/config`, minimatch under typescript-eslint and readdir-glob, parse5 and
its two adapters under cheerio), so packages that never had the bug are not
forced onto a new major. cheerio reaches the test harness only through
webdriverio's shadow-root `getHTML()`, which no PaperOtter test calls; that
path renders byte-identical HTML on parse5 7.3.0 and 8.1.1.
Per project rule P015, a high or critical advisory in a production dependency
blocks a merge.

Two Rust advisories are open against `src-tauri/Cargo.lock` and cannot be closed
by upgrading. Both were dismissed on 2026-09-03 rather than left standing,
because an alert nobody can act on teaches you to stop reading alerts. The
reasoning is recorded here so it is not reconstructed from scratch a third time.

**`rand`, GHSA-cq8v-f236-94qc, low.** Dismissed as *not used*. Two vulnerable
copies are in the lockfile and neither is linked into a shipped binary:

- `0.7.3` reaches us through `phf_codegen 0.8`, a **build-dependency** of
  `selectors`, itself under `kuchikiki` and `tauri-utils`.
- `0.8.5` reaches us through the `phf_macros` **proc-macro** chain, under
  `cssparser`.

Both generate perfect-hash tables for CSS selector matching at compile time. The
advisory concerns `rand::rng()` being unsound when a custom logger is installed,
which a build script does not do. `0.8.5` can be moved to `0.8.8` with
`cargo update -p rand@0.8.5 --precise 0.8.8`, but `0.7.3` cannot: the fix landed
in `0.8.6`, a semver-major step that `phf_codegen 0.8` will not accept. Bumping
one copy therefore does not clear the advisory.

*Re-check when:* `selectors` or `kuchikiki` moves to a newer `phf`.

**`glib`, GHSA-wrw7-89jp-8q8g, medium.** Dismissed as *tolerable risk*. Two
things bound it:

- **Linux only.** `glib` is absent from the macOS and Windows dependency trees
  entirely, verified per target. It arrives via `atk` and `gtk 0.18.2`, under
  `muda` and `tauri 2.11.5`, so it exists only in the Linux build.
- **Not upgradable.** The fix is in `0.20.0`, and cargo refuses it outright:
  `gtk 0.18.2` requires `glib ^0.18`, and gtk 0.18.2 is pinned by
  `tauri 2.11.5`. There is no lockfile edit that resolves this.

The unsoundness is in the `Iterator` and `DoubleEndedIterator` impls for
`glib::VariantStrIter`, which no PaperOtter code calls; reaching it would require
GTK itself to iterate a malformed variant string array.

*Re-check when:* Tauri moves to the gtk-rs 0.20 stack. Since `tauri` is a direct
dependency, its next major bump is the moment to look.

Dismissals are reversible. If either of these becomes reachable or fixable,
reopen the alert rather than tracking it only here.

**`domutils`, six advisories, all fixed only in 4.1.0.** Published 2026-12-22,
each a denial of service on deeply nested or very large documents:

- GHSA-qx47-vpjg-465w, medium (alert #55): `find()` and `findAll()` take
  quadratic time.
- GHSA-42h4-gpjh-8xhf, high (#60): `removeSubsets()`, which css-select and
  cheerio's `.find()` call, uses excessive CPU on many nodes.
- GHSA-pvqx-4ghw-x6gp, medium (#57): `compareDocumentPosition()` and
  `uniqueSort()` take quadratic time.
- GHSA-67qx-9g9r-35qr, high (#56): nested feed items multiply media objects in
  `getFeed()`.
- GHSA-5pwf-qwq7-cwxj, medium (#58): `findOne()`, `existsOne()` and
  `getElementById()` overflow the call stack.
- GHSA-f3vc-4w2g-4762, medium (#59): text extraction overflows the call stack.

**Fixed on main with a compatibility package, until upstream catches up.**
domutils is dev-only, under webdriverio → cheerio 1.2.0, and cheerio,
cheerio-select 2.1.0, css-select 5.2.2 and htmlparser2 10.1.0, the latest, all
require `^3`. Dependabot's own update ended in `security_update_not_possible`.
A plain override to 4.x does not work either: domutils 4 dropped the six
domhandler type guards it used to re-export (`isTag` and the rest), and
css-select 5 and cheerio-select 2.1.0 still call `DomUtils.isTag`, so every
cheerio selector throws. Overriding `css-select` to 7 as well stops
cheerio-select from loading (`_compileToken` was removed).

`tools/domutils-compat` re-exports domutils 4.1.2, installed under the npm
alias `domutils-4`, plus those six guards from domhandler 5. An override under
`cheerio` installs it in place of domutils. The override refers to a root
devDependency (`"$domutils"`), because a relative `file:` path inside an
override resolves from each consumer's own folder and links nowhere. Nothing
else the chain uses is missing from domutils 4, and every function it calls
kept its signature. Checked on 2026-12-28:

- webdriverio's `getHTML()` cheerio calls give byte-identical output to
  domutils 3.2.2, through both cheerio's ESM and CJS builds.
- The advisories' proofs of concept, 3.2.2 → 4.1.2: `findAll()` 112 ms → 3 ms,
  `compareDocumentPosition()` 9.7 s → 84 ms, `removeSubsets()` over 120 s →
  2 ms.
- `npm audit` reports 0; `tsc`, `typecheck:e2e`, lint and the unit tests pass.

domutils 4 is ESM-only, so cheerio's CommonJS build reaches it through
`require()` of an ES module, which needs Node 20.19+ or 22.12+ (CI runs 22).
webdriverio itself loads cheerio with `import()`, and only inside shadow-root
`getHTML()`, which no PaperOtter test calls.

*Remove when:* `npm view cheerio-select@latest dependencies` and
`npm view cheerio@latest dependencies` ask for domutils `^4.1` or later.
Then delete `tools/domutils-compat`, the root `domutils` devDependency and the
`domutils` override under `cheerio`, and run `npm install`.

## Advisories fixed after 1.0.2

1.0.2 shipped three Rust crates that later had advisories: cookie 0.18.1, url
2.5.8 and quinn-udp 0.5.15. #87 moved all three to fixed versions on main, and
they ship with the next release. None was a reason to cut one early: each was
checked against the 1.0.2 build, and none is exploitable there in a way this
policy counts. The reasoning is kept here for the next "is 1.0.2 affected?".

**`quinn-udp`, RUSTSEC-2026-0538: receive loop can spin after a truncated
datagram.** *Not compiled in.* It is in `Cargo.lock` only as part of reqwest's
optional HTTP/3 stack (`quinn-udp` ← `quinn` ← `reqwest`), and the resolved
reqwest features do not include `http3`. `cargo tree -e normal -i quinn-udp
--target <triple>` finds nothing for the macOS, Windows or Linux target.

*Re-check when:* anything enables reqwest's `http3` feature.

**`cookie`, GHSA-8wcq-xq25-7fhm / RUSTSEC-2026-0594: private cookie nonces can
repeat in processes that fork.** *Compiled in, but not the vulnerable code.*
cookie arrives through reqwest's cookie store under tauri-plugin-http. The flaw
is in private (encrypted) cookie jars, which exist only behind cookie's `private`
feature; `cargo tree -e features -i cookie` shows no `private`, only `default`
and the percent-encoding ones. PaperOtter never forks, either.

*Re-check when:* anything in the tree enables cookie's `private` feature.

**`url`, RUSTSEC-2026-0592: stack overflow in `Url::origin()` on nested `blob:`
URLs.** *Compiled in; settled by impact, not by reachability.* PaperOtter's own
Rust never calls `origin()`, and the HTTP plugin may fetch only the two
allow-listed URLs above. Tauri and wry were not traced and may call it on URLs
the webview navigates to, which is the one way a crafted document link could
reach it. If it does, the stack overflow aborts the process: a crash, with no
memory corruption, which is the denial of service excluded under "What is not
in scope".

*Re-check when:* the app starts parsing URLs from documents or the network in
Rust, or the HTTP allow-list widens.

**Dev tooling: glob, minimatch, cross-spawn, ws (December 2026).** None is in
the shipped bundle; `npm audit --omit=dev` reported nothing throughout. Fixed in
#87 and #88 for the people and CI runners that use the tooling.

**`serde_json`, RUSTSEC-2026-0649/0650/0659 (1.0.2 ships 1.0.151).** *Compiled
in; none is a reason for an early release.* #90 moved main to 1.0.157.

- **0659** (bool map key, non-UTF-8 error message) needs a bool-keyed map
  deserialized straight from JSON text. PaperOtter's Rust has no bool-keyed map,
  and Tauri deserializes command arguments from a `Value`, which the advisory
  excludes.
- **0650** (stack overflow on deeply nested input) aborts the process: a crash,
  the denial of service excluded under "What is not in scope".
- **0649** (`RawValue` from a `Map` skips validation): `raw_value` is enabled by
  tauri. No PaperOtter command takes a `RawValue`, and IPC payloads come only
  from the app's own bundled script (`script-src 'self'`), so shaping one already
  needs script execution in the webview. Tauri's plugins were not traced.

*Re-check when:* a command starts taking `RawValue` or a bool-keyed map, or the
CSP widens.

**`zbus`, RUSTSEC-2026-0724 (1.0.2's Linux builds ship 5.13.2).** *Compiled in
on Linux only; not a reason for an early release.* A message with an unknown
header field or flag makes zbus stop reading its D-Bus connection. The only user
is `tauri-plugin-opener`'s `revealItemInDir` (About dialog), which opens a
short-lived session-bus connection to the file manager. Reaching it takes a
process already on the user's session bus, and the effect is that "show in
folder" fails: out of scope twice over. #92 moved main to 5.19.1, which
backports the fix and adds `zcheapstr` (MIT, same maintainers, needed by
zvariant 5.15). RustSec still lists only `>= 6.9.0` as patched, so
`cargo audit` would flag 5.19.1 too. RUSTSEC-2026-0724 is therefore in the
Security workflow's ignore list **temporarily**: remove it once
rustsec/advisory-db#3841 lists 5.19.1 as patched, because while it is there
the audit would not catch a downgrade back to a vulnerable zbus.

## Supported versions

Only the most recent release. PaperOtter is pre-1.0 in practice; older betas do
not receive fixes.
