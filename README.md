# GymBuddy (Monolithic MERN Project)

GymBuddy is a community-powered web application for discovering and reporting outdoor workout spots.

## Technology
- Frontend: React + Vite
- Backend: Node.js + Express
- Database: MongoDB + Mongoose
- Architecture: Monolithic application. One Express backend contains authentication, spot reports, flags, moderation and data-access logic. React is the UI client.

## Main features
- Browse workout spot reports, search by spot/equipment/address and filter by area or status.
- View spot details and freshness (how long ago the report was submitted).
- Create an account and sign in.
- Submit a workout spot report.
- View, edit and withdraw your own reports.
- Flag incorrect information.
- Admin moderation queue: dismiss a flag, hide a report or remove a report.
- Seeded demo spots and an initial admin account.
- Responsive layout based on the supplied Figma screenshot (dark green sidebar, light workspace, moderation queue).

## Requirements
Install Node.js LTS and MongoDB Community Server. MongoDB Compass is optional but useful for viewing the database.

## Run on Windows
1. Extract `GymBuddy-Monolithic.zip`.
2. Open the extracted `GymBuddy-Monolithic` folder in VS Code.
3. Start MongoDB service. If installed as a Windows service, it normally starts automatically. Otherwise run `mongod` in a separate terminal.
4. Copy `.env.example` to `.env`. The default local MongoDB URI is already suitable:
   `MONGO_URI=mongodb://127.0.0.1:27017/gymbuddy`
5. Open terminal in the project root and run:
   ```bash
   npm install
   npm install --prefix client
   ```
6. Start the project:
   ```bash
   npm run dev
   ```
7. Open the frontend in your browser:
   `http://localhost:5173`

The backend runs at `http://localhost:5000`. Check `http://localhost:5000/api/health` to confirm it is running.

## Admin login
The server creates this administrator on the first run:
- Email: `admin@gymbuddy.com`
- Password: `Admin123!`

Change `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `JWT_SECRET` in `.env` before using the app beyond local demonstration.

## How to test
1. Open the app and browse the three sample spots.
2. Create a member account.
3. Submit a new spot report.
4. Open **My reports** to edit or withdraw your own report.
5. Use **Flag** on a spot to submit incorrect information.
6. Sign out and sign in with the admin account.
7. Open **Moderation** and dismiss, hide or remove the flagged report.

## Production build
```bash
npm run build
npm start
```
The current setup serves the React development client through Vite during development. For production hosting, configure Express to serve `client/dist` after running the build.

## Important scope note
The supplied SoaML document describes a community-reported availability system. GymBuddy reports possible availability only. It does not reserve a gym space or guarantee that it is still free. Payments, guaranteed reservations, ownership verification and automatic camera detection are outside the Version 1 scope in the supplied document.

The SoaML document also names Firebase Auth/Firestore/Realtime as managed external participants. This implementation intentionally replaces those external services with MongoDB-backed authentication and data storage because the requested implementation stack is Node.js + MongoDB, while keeping the application as one monolithic backend.

---
# Azad Kashmir upgrade – Stage 1 (backend directory API)

**Status:** backend only. The React UI is still the original community-spots interface; all original features are untouched.

New API (see `gymRoutes.js`): `/api/meta`, `/api/cities`, `/api/sports`, `/api/equipment`, `/api/gyms` (filters: `q, city, sport, equipment, facility, verified, minPrice, maxPrice, sort=price|-price`), `/api/gyms/:idOrSlug`, reviews, favorites, incorrect-info reports, gym submission (`POST /api/gyms`, always *pending*), owner edits, and `/api/admin/*` (stats, gym CRUD + approve/reject/hide, owner verification, review and report moderation, add/remove cities, sports, equipment).

Data rules enforced by the API: prices are hidden publicly unless an admin sets `priceVerified`; map coordinates count only when `coordsVerified`; only admins can set `verified`; seeded gyms are marked `isDemo` and contain no phone, prices, hours or coordinates.

**Changing admin credentials:** set `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` *before the first start*. The admin is only created if that email does not exist, so to change it later, delete that user in MongoDB Compass (`gymbuddy` > `users`) and restart.

**Tested:** syntax check, dependency install, client production build, and the auth/role guards on new routes. **Not tested:** anything that needs MongoDB (no MongoDB in my sandbox), so gym CRUD, filters, reviews and seeding still need a run on your machine.

---
# Stage 2 – Directory frontend

`client/src/App.jsx` is now the directory UI (hash routes `#/`, `#/explore`, `#/gym/:slug`, `#/favorites`, `#/submit`). The original community-spots app moved unchanged to `client/src/Community.jsx` and opens at `#/community`, sharing the same login.
Working: home search, cities and sports chips, Explore filters (search, city, sport, equipment, verified, price sort), gym page (hours, facilities, verified-only prices, call/WhatsApp/directions, favorites, reviews, report), sign in/up, submit a gym (pending).
Not built yet: map, owner dashboard, admin dashboard UI, profile/settings, image upload, pagination, Helmet/CORS lock-down, tests. Admin actions exist only as API routes for now.

---
# Stage 3 – Figma-inspired redesign
Navy sidebar + top bar layout, lime primary buttons, teal accents, Inter font, split-screen sign in / create account, and a working **Admin overview** (`#/admin`, admins only): live stats, approve / reject / delete pending gyms, verify owners, resolve incorrect-information reports. Everything from Stage 1 and 2 is unchanged.
Still to do: map, owner dashboard, image upload, pagination, profile/settings, Helmet/CORS lock-down, tests.

---
# Stage 4 – map, owner dashboard, photos, production serving
- **Map** (`#/map`): Leaflet + OpenStreetMap, city filter, "Near me" (asks permission), popups with directions. Shows only approved gyms whose coordinates an admin has marked verified; falls back to a message and list if tiles fail.
- **My gyms** (`#/my-gyms`): status tracking, edit hours / contact / facilities / equipment / sports / prices, photo + logo upload and removal.
- **Photos:** JPG/PNG/WebP up to 5 MB, checked by file signature, resized and re-encoded to WebP (metadata stripped); owners can touch only their own gym.
- **Profile** (`#/profile`): password change, my incorrect-information reports.
- **Explore:** server-side pagination ("Load more"), sort by name / newest / top rated / price.
- **Security:** Helmet headers, CORS limited to `CLIENT_ORIGIN` in production, rate limit on login.
- **Production:** `npm run install-all`, `npm run build`, set `NODE_ENV=production`, `JWT_SECRET`, `MONGO_URI`, `CLIENT_ORIGIN`, then `npm start`. Express serves the built site, the API and `/uploads` on one port. Keep the `uploads/` folder on persistent storage.
- **Admin map data:** an admin sets a gym's `latitude`, `longitude` and `coordsVerified: true` through `PATCH /api/admin/gyms/:id` (admin form for this is not built yet).

Tested without MongoDB: client build, image upload/validation/removal, auth and role guards. **Not tested:** anything that needs MongoDB, and the UI in a real browser.
Still to do: admin forms for editing gyms/coordinates/cities, ownership-claim workflow for existing gyms, reviews edit, About/Contact pages, sitemap, tests.


---
# Stage 5 - pictures, bulk import, admin gym editor (v4)
- **Pictures:** put your own photos in `client/public/images/` (hero.jpg, cta.jpg, auth.jpg, cat-*.jpg, gym-default.jpg). See the README.txt in that folder for sizes. The files shipped there are plain green gradients, NOT real photos; replace them with photos you own or that are licensed for commercial use (Unsplash/Pexels). Missing files never break the page.
- **Gym cards and gym pages** use the gym's own uploaded photo first, then your gym-default.jpg. The gym page shows a gallery when a gym has several photos.
- **Bulk import (Admin page):** paste CSV or JSON, up to 500 rows. Everything is created pending, unverified, with unverified coordinates. Duplicate name+city rows are skipped.
- **Admin gym editor (Admin page):** set latitude/longitude, mark coordinates verified (then the gym appears on the map), verify the gym, verify prices, change status.
- No real gym data is bundled. The only gyms in a fresh database are the 3 DEMO records.
Tested: client build, API syntax. Not tested: import and admin editor against MongoDB, UI in a browser.


---
# Stage 6 – Kotli-only nearby gym map and refreshed photography
- The map page now requests only the `kotli` city slug; the all-city selector is removed.
- Visitors can choose **Use my current location**. The browser asks permission, then the map shows a blue current-location marker and gym markers.
- Kotli gyms are sorted by straight-line distance from the visitor and show the distance in kilometres. Google Maps opens driving directions from the visitor's location to the selected gym.
- Location is used in the browser for the current visit and is not saved by this page. Geolocation requires browser permission and a secure context (localhost or HTTPS).
- Home hero, training-category cards, authentication artwork and the default gym-card/detail image now use Unsplash-hosted photography. A gym's own uploaded photos still take priority.
- **Important:** the map still displays only approved Kotli gyms with administrator-verified coordinates. Add the real latitude/longitude for each gym in Admin and tick “Coordinates verified”. The seeded demo gyms do not have real map coordinates.
- Distance shown in the directory is straight-line distance, not road distance. Road routing and road distance are shown by Google Maps after selecting directions.
- Build validation: JSX transpilation passed. A full Vite production build could not be run in this environment because npm registry access timed out; install dependencies and run `npm run build` locally to complete the build check.
