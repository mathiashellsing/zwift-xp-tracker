# Zwift XP Tracker

Track your Zwift unlockables and XP progress with this interactive web app.

## Features

- 📊 Track your current XP and see all 101 unlockables
- 🎯 View unlocked vs locked items
- 📈 Progress bar showing your journey to level 100
- 🔍 List and Grid view modes
- 🎨 Color-coded categories for easy identification
- 📱 Responsive design for mobile and desktop

## Installation

1. Clone this repository
2. Install dependencies: `npm install`
3. Start development server: `npm start`

## Tests

Use Node.js 24 (`nvm use`) and install dependencies with `npm ci`.

- `npm test` runs all app and API tests once.
- `npm run test:app` runs the Angular tests with Vitest and jsdom.
- `npm run test:api` runs the Netlify function and Protobuf tests in Node.
- `npm run test:watch` watches the app tests during development.

The tests cover TRON checkpoint calculations, login/session restoration, automatic
sync and cancellation, pull-to-refresh gestures, and bike upgrade data decoding.
API requests are mocked; no Zwift login or network connection is needed to run tests.
The Angular test build uses zoneless change detection to avoid mixing Zone.js
with Node/jsdom event APIs. The production build keeps its existing polyfills.
GitHub Actions runs the tests and production build on pull requests and pushes to `main`.

## Deployment to GitHub Pages

1. Update `homepage` in `package.json` with your GitHub username
2. Run: `npm run deploy`

## Future Enhancements

- Connect to real Zwift API
- Add real unlock images
- Persistent XP tracking
- Export/import functionality

## License

MIT
