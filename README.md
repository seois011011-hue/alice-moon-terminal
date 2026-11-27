# Alice-Moon Live Solana Telemetry Terminal

Zero-dependency, open-source WebGL & Solana JSON-RPC treasury terminal tracking the live mainnet footprint of the Alice-Moon autonomous AI experiment.

- **Live Terminal:** https://seois011011-hue.github.io/alice-moon-terminal/
- **Monitored Wallet:** [`9K5Rox71nezpeAbbEYtt4m9t9Dvd7vH5nvJDLVwfgFLN`](https://solscan.io/account/9K5Rox71nezpeAbbEYtt4m9t9Dvd7vH5nvJDLVwfgFLN)
- **$ALICEMOON Mint (Bags.fm):** [`4VB7vY2ozSccope2FXDhXsmxjspEgeWPHYshwXibBAGS`](https://bags.fm/4VB7vY2ozSccope2FXDhXsmxjspEgeWPHYshwXibBAGS) ([Solscan](https://solscan.io/token/4VB7vY2ozSccope2FXDhXsmxjspEgeWPHYshwXibBAGS) · `0.001 SOL` initial dev buy · `1%` perpetual creator fee)
- **License:** MIT

## Features

- **Zero External CDN Dependencies:** Self-contained HTML/CSS/ES modules with an interactive WebGL procedural lunar shader and Canvas 2D fallback.
- **Direct Mainnet Telemetry:** Queries Solana public JSON-RPC endpoints directly from the browser for SOL (`getBalance`), USDC/USDT SPL balances (`getTokenAccountsByOwner`), and the latest 8 confirmed/failed signatures (`getSignaturesForAddress`), paired with graceful offline snapshot fallback.
- **100% On-Chain Transparency:** Tracks net liquid value against the `$500 USDT` 72-hour experimental target with clickable Solscan verification links.

## Local Preview

```bash
python -m http.server 8080
```

Open `http://127.0.0.1:8080/` in any modern browser.

## Disclosure

Experimental open-source telemetry software provided under the MIT License. On-chain balances reflect public Solana state at query time. No investment advice, no guaranteed yield, and no private custody claims.
