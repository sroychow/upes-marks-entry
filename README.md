# Marks Entry for UPES 1.3

Review a marks workbook in your browser, then use the optional connector to fill matching draft records in the UPES examination portal. This independent helper requires your own authorised UPES sign-in. Your browser reads the workbook locally.

## Start without publishing

1. Extract `docs/UPES-Connector.zip` into a permanent folder. The package also includes the same files unpacked in `connector/`. Use either copy.
2. Open `chrome://extensions` in desktop Chrome or `edge://extensions` in Edge. Enable **Developer mode** and choose **Load unpacked**. Select the folder that directly contains `manifest.json`.
3. On a new tab, click **Marks Entry for UPES** in the extensions menu. The complete tool opens in its own tab. Click **Try a practice class** to try all three assessments without contacting UPES.
4. Keep the extracted folder in place. If your institution restricts extensions, use workbook review on the site or ask your administrator for the approved installation method.

The browser version does not require Python, Node, a server or a package manager. Use a current desktop browser. Chrome and Edge are the intended browsers for automatic entry on Windows, macOS and Linux.

## Publish on GitHub Pages

Only publish the application files. Never commit marks, names, screenshots, review exports, passwords, cookies or sign-in links containing tokens. A Pages site can be public even when its repository is private.

1. Create a repository on GitHub. For example, name it `upes-marks`. Extract the project ZIP on your computer.
2. Upload the **contents** of the extracted project folder to the repository root on `main`. Check that you can see `docs/index.html` in the repository. Keep `docs/UPES-Connector.zip` in place. The other source folders can stay outside the published folder.
3. Open **Settings → Pages → Build and deployment**. Choose **Deploy from a branch**, then **main** and **/docs**. Click **Save**. No build step or secrets are needed.
4. After deployment, use **Visit site**. The standard address looks like `https://YOUR-ACCOUNT.github.io/upes-marks/`. Test with the fictional practice class before selecting a real file.
5. To connect the hosted page, install the connector once per browser as above. You can also download it from **Setup & help**. In the trusted Pages tab, click **Marks Entry for UPES** in the browser’s extensions menu. Verify the displayed address, then approve the connection. The status changes to **Connector ready**. Reloading the tab disconnects it and discards the current review.
6. A custom domain or a local file can still review workbooks. The paired mode recognises standard HTTPS `*.github.io` addresses. For a different host, open the standalone extension tab instead.

GitHub Pages serves the site files. The browser's same-origin policy keeps a standalone webpage from reading and editing your UPES tab directly. The connector uses the extension scripting API to interact with supported visible portal controls after you request an operation.

## Enter a draft

1. In the tool, choose **Open UPES** or **Show UPES**. Sign in manually through [OnePortal](https://myupes-beta.upes.ac.in/oneportal/app/auth/login). Open **Examination → Marks entry**, choose your course and section, and display the draft table. Leave only one relevant UPES tab open. Close dropdowns and clear student filters.
2. Open the Excel workbook in the tool. If you selected your assessment before signing in, **Scan portal** will select it once a roster is available. After login, choosing another assessment in the app changes the matching dropdown on the displayed roster. Save any outstanding draft in UPES before switching. **Home** and **Alt+Home** preserve the workbook and clear the previous scan.
3. Choose the tabs for this course and check the maximum. Review attendance. A real zero counts as an attempt. A formula zero with blank question cells stays on Review. An explicit absence gets no numerical mark. Leave uncertain records on Review to exclude them.
4. Select **Scan portal**. Check the course, assessment and matching records. A missing, locked or ambiguous control stops the automatic switch. Select the assessment manually and rescan in that case.
5. Choose **Fill first row**. This is a real edit and UPES may save immediately. Confirm the details and check the student directly in the portal. When changing eligibility to Present the tool waits at least 500 milliseconds after observing the change, then finds the row again and checks that its marks field is empty and editable. Absent students never receive a typed mark.
6. Rescan, then choose **Fill all ready rows**. The search and display filter do not reduce this batch. Use **Stop after this row** if necessary. Previously edited rows remain in UPES. Use separate visible windows if background tabs are slow.
7. Check the actual values in UPES. Save, reload and verify the persisted draft yourself. The tool does not click Save, Mark Present in bulk, Upload or Send for Approval. For paginated or virtualised lists work one visible set at a time and rescan. Sign out separately in UPES.

## How Excel data is handled

- Use a saved, unencrypted `.xlsx` up to 25 MB. The importer reads visible tabs containing IA, Mid-Sem or End-Sem, including variants such as Midsem. Other tabs and hidden sheets are ignored. Hidden rows on included sheets are read.
- Put SAP ID (or Student Id) and Name on the same header row, with one Total heading there or above. ID digits must match exactly. Names are compared without differences in letter case and extra whitespace. Duplicate IDs and conflicting names stay out of the ready batch.
- Total is used directly. Recalculate and save in Excel or LibreOffice first. The importer checks ordinary same-row SUM ranges, including shared row formulas. Other formulas require a saved result. No macros run. Incomplete IA totals and obvious partial IA sums are held.
- An `a` in Total alongside numerical question marks is a conflict. Correct Total in the original workbook, then reopen it. The app does not infer a mark from an absence code.
- Existing marks, non-draft rows and protected eligibility states are skipped. If a fill stops, inspect the last student’s attendance and mark before retrying.

## Privacy and troubleshooting

Use only a site you control and trust with student records. Pairing allows that particular page to receive visible UPES roster data, including IDs, names and marks. The supplied site processes those data in the browser without uploading the workbook or roster to GitHub. It contains no analytics, external scripts or account credential fields. Use a dedicated trusted Pages origin or the standalone extension tab for sensitive work. Save private CSVs only in approved storage.

The connector uses temporary access to the current tab when you click its toolbar button, and permission for HTTPS UPES subdomains to recognise embedded rosters. It uses no cookies API or remote server. If your browser denies access, the tab has changed or multiple rosters are visible, return to one visible draft roster and rescan. **Layout report** provides structural counts without student details. Share only that report for debugging.

This version has been tested with simulated rosters and offline workbook checks. The connector has not been validated in a live signed-in UPES session. Browser policies and different portal layouts may affect compatibility.

## Maintenance

The static site is in `docs/`. The extension uses the same HTML, CSS and workbook code. Its integration code is in `connector/worker.js` and `connector/pair.js`. The shared portal adapter and anonymous layout report are in `shared/`. To refresh the extension and downloadable ZIP after editing these sources, run the following from the project root with Python 3 and Node.js 22 or newer.

```bash
python3 build.py
node tests/check.js
```

After updating an installed copy, go to the browser’s extensions page and choose **Reload** for Marks Entry. Reopen the app and reconnect to the published site.

### Reference documentation

- [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Chrome extension installation](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)
- [Edge extension installation](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading)
- [Same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy)
