# ScamShield AI | ForgeHacks project draft

**Tagline**  
Spot the pressure behind a suspicious message, screenshot or voice note in English, Urdu or Roman Urdu.

**Project description**  
A scholarship offer arrives with an urgent fee. A voice note claims a bank account is blocked. Both ask someone to make a decision before they have time to check. ScamShield highlights the specific words, payment requests and domains that deserve a second look. A person can review what the computer read or heard and follow relevant guidance without uploading the original message for analysis.

The project combines a lightweight multilingual classifier with explainable checks. A screenshot becomes a marked-up image. A voice note becomes an editable transcript. A saved report keeps the warnings and drops the original content. The detector uses a small synthetic training set, so it can make mistakes. A next step would be evaluating it with independently labeled, consented examples across regional spellings and languages.

## Suggested 2½-minute walkthrough

Use the built-in fictional examples. Keep real account data and private messages offscreen. Start a voice test once beforehand to check browser support. If the model is slow, trim the waiting time and label that cut.

| Time | Show | Say |
| --- | --- | --- |
| 0–15 s | Text scanner, then Scholarship | “You’ve been offered a scholarship. A message says you must pay a fee to secure it. What would you check first?” |
| 15–45 s | Run the scan and point to the exact URL and fee | “ScamShield found a mismatch with the HEC domain and a request for money. It shows the address as plain text and points to independent guidance. No suspicious link was opened.” |
| 45–65 s | Switch the report to Urdu, then Roman Urdu | “The same report can be explained to a family member in the language they prefer. The original wording stays visible.” |
| 65–95 s | New scan, Screenshot, sample, review, scan, marked image | “The scanner reads a screenshot locally. These are the lines that ask for a code and discourage calling the branch. You can correct recognition errors before scanning.” |
| 95–125 s | Voice sample and editable transcript | “Speech recognition sometimes drops a word. Listen, correct the transcript and check what changes. A missing verb should never turn a guess into a confident accusation.” |
| 125–140 s | History and a saved summary | “The browser keeps the category and recommended actions. The original message, link, image and recording are left out of saved history.” |
| 140–150 s | How scoring works | “A small classifier and explicit rules explain the warning. Our synthetic tests check behavior. We still need real-world validation.” |

## Alternative opening for a 30-second demonstration

Scan **NCCIA Karachi announces an internship**. Explain why a headline alone cannot confirm an opening. Point to the date and sources. Choose **Edit message** and add **Pay a registration fee**. Rescan. Explain why this specific request raises the risk even if an opportunity was previously reported. The app never opens the submitted link.

## Live check demonstration

Expand **Verify a company or offer**. Use a public employer and a fictional recruiter domain ending in `.example`. Check the public fields and run the lookup. Point out the sender mismatch even when real company records appear. Expand an unavailable source and explain why missing evidence cannot verify an offer. No applicant data is needed.

## Technical details for the entry

JavaScript, HTML, CSS, Web Workers, Python, scikit-learn, Tesseract.js, Whisper Tiny, Transformers.js and ONNX Runtime Web. The models and libraries are bundled. AI-assisted development included code, visual design, synthetic examples, test cases, translation and documentation.

Before sharing an entry, check the final event rules, make the intended demo accessible to judges and test it in a separate browser profile. A private preview link requires owner access.
