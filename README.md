# DR Insights Mobile

A separate mobile-first DR Insights web app. It is intentionally independent from the Python/Streamlit PC application and stores its records locally in the browser using IndexedDB.

## Features in this starter build
- Mobile-first dashboard with record totals, total value, average price, Doctor ID count, and monthly value chart.
- Add, search, edit, and delete records.
- Doctor ID reuse by the existing PC rule: Doctor Name + Specialty + Account.
- Case IDs use `CASE-000001` (six digits); Doctor IDs use `DR-0001` (four digits).
- Specialty and Product Type options match the PC application.
- Quick analytics by product type, specialty, and doctor.
- Versioned JSON backup designed for import into the PC app.
- Local JSON restore on the phone; existing records are retained and duplicate Case IDs are skipped or renumbered when conflicting.
- PWA manifest and service worker for Add to Home Screen and app-shell caching.

## Data storage and privacy
- Records are stored in IndexedDB inside the browser on the device that uses this app.
- GitHub Pages serves only the static application files; it does not receive record data.
- This mobile app does not sync with the PC app or other phones.
- Clearing browser/site data, changing browser profiles, or losing the device can remove local records. Export a JSON backup regularly and store it somewhere safe.
- The first visit requires an internet connection to load the app. After the app shell is cached, supported browsers can reopen the app offline.

## Publish with GitHub Pages
1. Create a separate GitHub repository named `DR-Insights-Mobile`.
2. Upload the contents of this folder to the repository root (the `index.html` file must be at the root).
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
5. Wait for GitHub Pages to publish the site. Open the generated URL in Safari.
6. In Safari, use **Share → Add to Home Screen** if you want an app icon.

GitHub Pages on GitHub Free generally requires a public repository. The app contains no private records or secrets; all user records remain in each device's browser storage. Do not put any real records, exported JSON backups, or database files in the repository.

## Move records into DR Insights PC
1. Open **Backup** in DR Insights Mobile.
2. Tap **Download JSON backup** and save the file.
3. Transfer the JSON file to the PC.
4. Open the Python/Streamlit PC app and select **Mobile Import** from its sidebar.
5. Upload the JSON file, review the preview, type `IMPORT`, and run the import.
6. The PC app creates a recovery copy before importing. It merges records without deleting existing PC records.

### Import behavior
- If a Case ID already exists on the PC with the same record details, it is skipped as a duplicate.
- If the same Case ID exists with different details, the mobile record is imported with a new available Case ID.
- Doctor profiles are matched by Doctor Name + Specialty + Account. If the mobile Doctor ID conflicts with a different PC profile, the PC app assigns a new local Doctor ID.
- Dates, prices, notes, specialty, area, product type, and record details are retained.

## Important limitation
This is a first mobile build, not a cloud-synced multi-device database. Each browser/device has its own independent data. Keep backups in a separate safe location. Test with sample data before using real business records.
