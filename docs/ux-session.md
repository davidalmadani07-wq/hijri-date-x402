# UX session: Wasit on Hijri Date x402

Notes of my own session with Wasit 0.8.0, from the first run to the result. Windows 11, Windows PowerShell 5.1,
Node.js 24, Git for Windows. I am a student and I built this with an AI coding assistant (Claude Code). No key is
written here; keys stayed in my shell (`Read-Host -AsSecureString`) and in GitHub secrets.

## 1. Before the project: the starter on Windows

- Made two testnet accounts in Stellar Lab (a receiver and a payer) and gave them XLM, a USDC
  trustline and test USDC (the payer had 20 USDC).
- Put the receiver's public address in `environments.testnet.pinned.payTo`.
- `npm test`: all tests passed.
- `npx -y @wasit-dev/cli@0.8.0 run --read-only --start`: X402-01 to X402-05 PASS, exit 0, in about 6 seconds.
- `npx -y @wasit-dev/cli@0.8.0 run --start` with the payer key: all 11 checks PASS, exit 0, in about 2 minutes.

## 2. My own service

- Replaced the example route with `POST /convert` (Gregorian ↔ Hijri). Wrong input is refused with HTTP 400, so
  nothing is settled for it.
- `npm test`: 43 pass, 0 fail.
- `run --read-only --start` against `/convert`: X402-01 to X402-05 PASS.

## 3. Payment checks on testnet (my terminal)

```powershell
$env:STELLAR_PRIVATE_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Testnet payer secret' -AsSecureString)).Password
npx -y @wasit-dev/cli@0.8.0 run --start 2>&1 | Tee-Object testnet-run.txt
Remove-Item Env:STELLAR_PRIVATE_KEY
```

- Result: all 11 checks PASS, exit 0. Cost $0.045 of test USDC.
- X402-06 settled in tx [f52f581f…](https://stellar.expert/explorer/testnet/tx/f52f581f6fbae2d91d007dcab16ca22a71dea7e3fdbe7aad7bd3035c9e29a85d).
- X402-11 showed my own refusal message ("to is required"), and the payment for it was not taken.
- A red `NativeCommandError` block came first in PowerShell. It is only an npm notice, but it looked like an error.

## 4. Read-only checks on mainnet (my terminal)

- Made a mainnet receiving address in Stellar Lab (public address only goes in `wasit.config.json`).
- Got an OpenZeppelin mainnet key from channels.openzeppelin.com/gen.
- **Where I got stuck:** the page shows `{"apiKey":"..."}`. I pasted the whole JSON as `OZ_API_KEY`, and the seller
  stopped with `Facilitator getSupported failed (401): Unauthorized`. The message asks if it is a testnet key, so
  I tried again twice with the same paste. Pasting only the key (36 characters) fixed it.
- Window 1: `OZ_API_KEY` (entered with `Read-Host`), `$env:X402_NETWORK = 'stellar:pubnet'`, `npm start`.
- Window 2: `npx -y @wasit-dev/cli@0.8.0 run --read-only --env mainnet`.
- Result at 2026-12-22 06:28 UTC: X402-01 to X402-05 PASS on `stellar:pubnet`, exit 0. Nothing paid or signed.

## 5. Wasit in CI

- First push to `main` (the template, before my changes): failed, because `payTo` was still the placeholder. The
  message said exactly what to change.
- [Pull request #1](https://github.com/davidalmadani07-wq/hijri-date-x402/pull/1): "Wasit (testnet)" passed, comment
  "✅ conformant", challenge 5/5.
- Added the secrets `WASIT_TESTNET_PAYER` and `OZ_MAINNET_API_KEY`, then merged.
- [Run on main](https://github.com/davidalmadani07-wq/hijri-date-x402/actions/runs/50991300187): "Wasit (testnet)"
  11/11 PASS (tx [bc0a7a6d…](https://stellar.expert/explorer/testnet/tx/bc0a7a6db86f34129e03e669749000bbbdb094090287664b030bb88efda7d55c)), "Wasit (mainnet, read-only)"
  5/5 PASS. The testnet job took about 6–7 minutes, mostly waiting for X402-11.

## What I would change

- Detect a pasted JSON or quoted OZ key and say so in the 401 message.
- One command for the mainnet read-only run.
- Show progress while X402-11 waits.
