# ScamShield AI

ScamShield helps people inspect suspicious text messages, screenshots and short voice notes in English, Urdu and Roman Urdu. It shows the words that raised concern and gives practical next steps. The prototype focuses on everyday scams in Pakistan.

## Repository layout

File names use double underscores for folder boundaries. The npm commands restore missing directories and files automatically. Run `node restore.mjs` before using Python or shell scripts directly. Edit the restored files for local changes. Existing files are preserved on subsequent runs.

## Run locally

Install Node.js 22 or later. In this folder run

```sh
npm start
```

Open [the local scanner](http://127.0.0.1:8000/) in a current browser. No npm packages or paid API key are required. Stop with Ctrl+C. The optional `python app.py` launcher uses Node when available and otherwise serves only on-device scanning. A static upload of `public/` omits online verification. Deploy the full application with a server that serves `public/` and routes POST requests for `/api/verify` to `worker/index.js`. A sample Node adapter is included in `scripts/serve.mjs`. Do not expose the local development server publicly.

## Verify a company or offer

Expand **Verify a company or offer** below the example buttons or in a scan report. Enter a company and optionally the role, independently known employer domain, sender domain, offer website domain, public recruiter name and Greenhouse board identifier. Review the values before choosing **Run live check**. A fresh lookup runs each time. The online form and its provider results are in English.

The server sends relevant fields to GLEIF, Bing web search, Google News, Greenhouse, IANA and the domain registry. Set `BRAVE_SEARCH_API_KEY` in the server environment to use Brave instead of Bing. The server downloads the public OpenPhish feed for comparison. The original message, media, passwords and email addresses are unnecessary. Service providers may log queries. Report downloads can contain the public parameters and results. The app does not retain online searches in history.

- GLEIF covers entities with Legal Entity Identifiers. Its coverage of private firms is incomplete. Check local business registers when a match is missing.
- Web results include searches for careers, public LinkedIn listings and profiles, and scam reports. These are search results, not private LinkedIn data. Namesakes and legitimate brands can be impersonated. Confirm the exact role and sender through a trusted employer contact. Board IDs inferred from names can be wrong.
- Domain age uses RDAP with a heuristic for multi-part suffixes. Some registries provide no dates. An exact host match in OpenPhish raises a strong warning. Its public feed is limited and changes over time.
- A matching employer record cannot prove an offer. **Likely scam** indicates a phishing-feed match. **Suspicious** can result from a domain mismatch, young domain or high-risk local scan. **Insufficient evidence** means the automated checks cannot authenticate the offer. **Verified by you** records an independent confirmation only for the current report.
- When sources are unavailable the result shows the gap and offers targeted links. These links open external services. No automated lookup connects to arbitrary hosts provided by the user.

## Try it in a minute

1. Select **Scholarship** on the text tab and scan. Check the hostname, the advance fee and the independent guidance.
2. Try **Your bank will never ask you for your OTP.** Then try **Send your OTP immediately.** Compare which words triggered the alert.
3. Choose **Screenshot**, use the built-in sample, review the extracted text, scan and expand **View marked screenshot**.
4. On **Voice note**, try the sample, play the original and correct the transcript if needed. Scan and switch the language selector to Urdu or Roman Urdu.
5. Open **History** and reopen the summary. It omits the message and media. Use **New scan** to discard active drafts.

## Announcement checks

Try **nccia karachi announce internship**. ScamShield treats this as an unverified opportunity and leaves out the numeric score. The report compares NCCIA's national internships listing with the December 2026 Karachi press report and provides a link to the agency's office directory. These saved sources were reviewed on 23 December 2026. A report that an opportunity was announced does not establish whether applications remain open or a forwarded form is authentic.

Then add **Pay a registration fee of Rs 500**. The payment request triggers a high-risk warning. A third-party form warrants checking even when the organization name is genuine. The scanner never opens URLs from the message.

`claims.js` identifies announcement patterns in English, Urdu and Roman Urdu. For other recognized internship, job and scholarship announcements, it gives verification steps when specific evidence is unavailable. This is a limited set of rules and dated source notes. It does not query the web when you scan. New evidence requires an update to the source notes and translations. History keeps the category of the claim and the reference IDs. Old scans cannot be rescored since message text is discarded.

## How it works

- `app.js` handles accessible controls, language selection, a redacted report download, and up to 30 summaries in browser storage. `words.js` contains all translations and examples.
- `media.js` runs Tesseract.js in a worker with English and Urdu data. It preserves line positions for the image overlay. Choose English for Roman Urdu screenshots. Edits affect the risk report while image highlights follow the original recognition.
- `speech/transcribe.js` runs quantized multilingual Whisper Tiny in a worker with Transformers.js and ONNX Runtime Web. Choose Auto, English or Urdu for speech. Roman Urdu is a writing system. Urdu speech may appear in Urdu script. Audio is decoded locally and processed in overlapping chunks.
- `detect.js` normalizes text, preserves offsets, and combines a small logistic regression classifier with explicit checks for private data requests, money, pressure, secrecy, suspicious domains and program impersonation. It separates direct requests from language that warns people to keep a code private. Submitted links are displayed as text and never followed by the scanner.
- `tools/train.py` contains 62 synthetic pairs (124 messages). It fits a character 3–5 gram TF-IDF classifier and writes the weights to `model.js`. The browser applies a sublinear term frequency and L2 normalization. There is no remote language model.
- The score ranks caution on a 100-point scale. Each signal counts once. Model similarity can add up to 25 points. Some combinations set a minimum score, and scores above 70 taper. For scored results, below 25 is low risk, 25–64 calls for caution, and 65 or more is high risk. Insufficient evidence is labeled separately. The score is **not a probability of fraud**.

## Privacy and limits

The app fetches its own files and model weights from the same origin. Files, recordings and pasted messages are processed on the device. The page keeps drafts in memory while open. Summary history contains the time, type, score, categories and advice identifiers. Someone using the same browser profile can see these summaries. Clearing history removes them. Copies and downloaded reports are separate. Opening reference links takes you to external websites.

Text is limited to 5,000 characters. Images can be up to 10 MB and 32 megapixels. Audio can be up to 15 MB and 90 seconds in a format supported by the browser. A microphone requires permission and a secure context. First use of audio loads about 65 MB and may take a while on modest hardware. OCR and speech recognition can miss words, especially with mixed languages, noise or small text. Review the transcript before scanning. Manual entry is available.

This is an educational prototype. It can miss scams or flag genuine messages. It does not verify identity, inspect attachments for malware, follow submitted links or validate awards. HEC, BISP and NCCIA checks use saved guidance. The source review date is part of the report. A familiar name, an expected domain or a low score cannot establish safety. Verify through an independent official channel. The classifier needs a much larger, independently labeled local dataset before real-world accuracy can be claimed.

## Development and testing

Run `npm test` with Node 22 or newer. There are 96 regression checks on example messages and program behavior covering examples in three languages, routine messages, deceptive domains, negation, Unicode, URL parsing and missing speech cues. Passing these tests measures behavior on those fixtures only.

Optional retraining uses Python 3.11+ and `python -m pip install -r requirements-dev.txt`, then `python tools/train.py`. Rerun the tests after changes. The icon source generator is optional and uses `npm install --no-save lucide@1.8.0` then `node tools/icons.cjs`. The runtime files are already included.

See `licenses/NOTICES.txt` in the web root for third-party notices. The included sample messages, image and audio use invented examples. Development used AI assistance for the source, interface, translations, training examples, testing and project documentation.

## Reference material

- [NCCIA internship listings](https://www.nccia.gov.pk/careers.html)
- [NCCIA jobs](https://www.nccia.gov.pk/jobs.html)
- [NCCIA office directory](https://nccia.gov.pk/contact.html)
- [Times of Karachi internship report, 18 December 2026](https://timesofkarachi.pk/100962-nccia-karachi-internship-2026/)

- [HEC scam alert](https://www.hec.gov.pk/english/HECAnnouncements/Pages/Scam.aspx)
- [Government of Pakistan announcement about BISP](https://pid.gov.pk/site/press_detail/27761)
- [State Bank of Pakistan advisory](https://www.sbp.org.pk/press/2022/Pr-24-Sep-2022.pdf)
- [FTC verification codes](https://consumer.ftc.gov/consumer-alerts/2024/03/whats-verification-code-why-would-someone-ask-me-it)
- [FTC scholarship guidance](https://consumer.ftc.gov/articles/how-avoid-scholarship-and-financial-aid-scams)
- [FTC job message guidance](https://consumer.ftc.gov/consumer-alerts/2026/04/job-offer-text-probably-scam)

See [Demo and project description](DEMO.md) for a walkthrough.
