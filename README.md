# DevOps Blockchain Project

This repository contains a static student document-submission interface, an Express/MongoDB backend, and standalone Solidity contracts. The backend currently stores documents in MongoDB; it does **not** call the contracts or submit document hashes on-chain. The Solidity contracts are compiled and tested separately in CI. Do not treat the application as blockchain-backed until a reviewed integration is implemented.

## Repository layout

```text
DevOps/
├── .github/workflows/deploy.yaml
├── backend/                  # Express API and backend tests
├── frontend/                 # Static HTML, CSS, and JavaScript
└── truffle/                  # Solidity contracts, migrations, and tests
```

## Local setup

Requirements: Node.js 20.9+, npm, MongoDB, and (for contract tests) Ganache/Truffle.

1. Configure the backend environment:

   ```sh
   cd backend
   cp .env.example .env
   ```

   Set `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters, and unique `ADMIN_USERNAME` / `ADMIN_PASSWORD` values in `.env`. Set `CORS_ORIGIN` to the exact origin serving the frontend. Never commit `.env`.

2. Install and start the backend:

   ```sh
   npm ci
   npm start
   ```

3. In a separate terminal, serve the frontend at the origin configured in `CORS_ORIGIN`:

   ```sh
   npx --yes serve ../frontend -l 8080
   ```

4. Open the served frontend. Student registration and login are handled by the backend. The admin page requires the configured admin credentials; admin and student API routes require role-scoped bearer tokens.

## CI/CD

The GitHub Actions workflow is `.github/workflows/deploy.yaml`. Pull requests and pushes to `main` run backend tests and compile/test the Solidity contracts. A push to `main` deploys only after both test jobs pass. Deployment uses SSH to update `QadirTernikar/DevOps` on the server, install backend dependencies, deploy the static frontend, and restart the backend systemd service.

Configure these GitHub Actions secrets for deployment:

- `SSH_PRIVATE_KEY`
- `DEPLOY_HOST`
- `DEPLOY_USER`

The server must have a private `backend/.env` file containing the required backend settings before the first deployment. Configure `CORS_ORIGIN` for the frontend's public origin. The workflow no longer requires a GitHub read token because the repository clone URL is public.

## Security notes

- Student passwords are hashed with bcrypt. Student tokens authorize access only to the matching student's documents; admin routes require a separate admin-role token.
- Set strong, unique secrets and credentials outside source control. Rotate any credentials that have ever been committed; removing them from the current revision does not erase repository history.
- Uploads are limited to 10 MiB and accepted only as PDF, JPEG, or PNG with matching file signatures.
- Blockchain behavior is not enabled in the backend. `backend/app1.js`, the old unprotected alternate server, has been removed.
- `deploy/nginx.conf` currently serves HTTP. Install TLS and redirect HTTP to HTTPS at the deployment edge before exposing login or document APIs publicly. The backend itself listens only on loopback behind Nginx.

## Tests

Backend API/authentication tests:

```sh
cd backend
npm ci
npm test
```

Solidity tests (with Ganache listening at `127.0.0.1:7545`):

```sh
# In a separate terminal:
npx --yes ganache@7.9.2 --server.port 7545

# Then run the tests:
cd truffle
npm ci
npx --yes truffle@5.11.5 compile
npx --yes truffle@5.11.5 test
```

## License

This project is licensed under the MIT License.
