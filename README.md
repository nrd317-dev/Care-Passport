# WellPocket

A static SMART on FHIR patient viewer hosted on GitHub Pages. It uses the SMART Health IT R4 sandbox for patient sign-in and displays patient details, active patient flags, devices, conditions, allergies, and active prescriptions. Record sections are open by default and can be collapsed.

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html` | App markup and OAuth callback target. |
| `assets/css/app.css` | Shared patient-view styles. |
| `assets/js/app.js` | OAuth callback, FHIR requests, and record rendering. |
| `launch.html` | Starts the patient-standalone SMART launch. |
| `assets/js/launch.js` | Configures the sandbox and starts OAuth. |
| `launch/launch.html` | Optional sample-patient picker. |
| `assets/css/patient-picker.css` | Picker page styles. |
| `assets/js/patient-picker.js` | Patient selection and SMART launch. |
| `health.html` | Static hosting smoke check. |
| `.nojekyll` | Serves repository files as-is on GitHub Pages. |

## Publish and open

In **Settings → Pages → Build and deployment**, select **Deploy from a branch**, then **main** and **/(root)**. Open the published `launch.html` page to sign in. The SMART sandbox returns to `index.html`, which handles the OAuth response and loads the selected patient's record. The larger sample-patient chooser is available at `launch/launch.html`.

The default project-site URLs are:

- App: `https://<owner>.github.io/<repo>/`
- Sign-in: `https://<owner>.github.io/<repo>/launch.html`
- Patient picker: `https://<owner>.github.io/<repo>/launch/launch.html`
- Health check: `https://<owner>.github.io/<repo>/health.html`

A repository named `<owner>.github.io` publishes at the domain root instead of under a repository path.
