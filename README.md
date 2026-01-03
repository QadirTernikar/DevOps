# DevOps Blockchain Project

![License](https://img.shields.io/badge/license-MIT-green)
![Node.js](https://img.shields.io/badge/Node.js-v14%2B-green)
![Solidity](https://img.shields.io/badge/Solidity-%5E0.8.0-363636)
![CI/CD](https://img.shields.io/badge/GitHub%20Actions-Automated-blue)

Welcome to the **DevOps Blockchain Project** — an end-to-end example demonstrating how to build, test, and deploy a blockchain-backed application using modern DevSecOps practices and automated CI/CD.

This repository pairs Solidity smart contracts with a Node.js backend and a static frontend, and demonstrates secure, automated deployment to an Ubuntu EC2 instance running Nginx.

---

## Table of Contents

- [Project Summary](#project-summary)
- [Architecture Overview](#architecture-overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Local Setup (Manual Execution)](#local-setup-manual-execution)
- [CI/CD Pipeline](#cicd-pipeline)
- [Production Deployment](#production-deployment)
- [Secrets & Security](#secrets--security)
- [Testing & Troubleshooting](#testing--troubleshooting)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

---

## Project Summary

This repository demonstrates a full lifecycle for a blockchain-enabled application:
- Smart contract development (Solidity + Truffle)
- Local blockchain simulation with Ganache
- Node.js backend API integrating with contracts
- Static frontend served by Nginx
- Fully automated CI/CD using GitHub Actions for build, test, and production deployment
- Secure secret management via GitHub repository secrets and zero-trust principles

## Architecture Overview

- CI/CD Workflow: Automated pipeline that builds, tests, and deploys the app on push to `main`.
  ![CI/CD Workflow](https://github.com/user-attachments/assets/bb0b2a26-c181-4a5e-9f8f-d1a01fc51ad5)

- Smart Contract Architecture: Visual representation of contract interactions.
  ![Smart Contract Overview](https://github.com/user-attachments/assets/71c0f398-a7f0-4bc9-8c07-c41f720c5d1a)

---

## Features

- Solidity smart contracts compiled and migrated via Truffle.
- Node.js RESTful backend connecting to contracts.
- Static frontend (HTML/CSS/JS) served by Nginx.
- Local blockchain testing with Ganache.
- Automated GitHub Actions pipeline handles checkout, install, compile, test, build, and deploy.
- Secure deployment using SSH and encrypted repository secrets.

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| Blockchain | Solidity, Truffle, Ganache |
| Backend | Node.js, npm |
| Frontend | HTML, CSS, JavaScript |
| CI/CD | GitHub Actions |
| Server | Ubuntu (EC2) |
| Web Server | Nginx |

---

## Project Structure

```text
DevOps/
├── backend/                  # Node.js backend logic
├── frontend/                 # Static HTML/CSS/JS assets
├── truffle/                  # Solidity contracts & migration scripts
├── .github/
│   └── workflows/
│       └── ci-cd.yml         # GitHub Actions pipeline configuration
└── README.md
```

---

## Prerequisites

Local machine:
- Node.js v14+ (use nvm to manage versions)
- npm
- git
- truffle (global recommended for convenience)
- ganache-cli (for local blockchain simulation)
- Docker (optional for containerized testing)

Server (production):
- Ubuntu (EC2)
- nginx
- ssh access

---

## Local Setup (Manual Execution)

Note: these steps are intended for local testing or development. Production deployment is automated via the pipeline.

1. Clone repository
```bash
git clone https://github.com/AnuragChougule/DevOps.git
cd DevOps
```

2. Setup backend
```bash
cd backend
# clean install
rm -rf node_modules package-lock.json
npm install
# start backend (development)
npm start
```

3. Run local blockchain (Ganache)
```bash
# install globally if needed
sudo npm install -g ganache-cli truffle
# start ganache on port 7545
ganache-cli -p 7545
```

4. Compile & migrate contracts
```bash
cd truffle
truffle compile
truffle migrate --network development
```

5. Serve frontend locally or deploy to Nginx
```bash
# copy static files to local nginx root (requires sudo)
sudo cp -r ../frontend/* /var/www/html/
sudo systemctl restart nginx
```

Notes:
- Use environment variables (or a .env file) for contract addresses, provider URLs, and private keys when running the backend.
- Consider using Truffle’s `develop` console or Ganache GUI for testing.

---

## CI/CD Pipeline

The pipeline is defined at `.github/workflows/ci-cd.yml`. On push to `main` the workflow will:

1. Checkout repository
2. Set up Node.js environment
3. Install backend dependencies
4. Compile Solidity contracts (Truffle)
5. Run tests (unit tests for contracts + backend tests)
6. Build frontend assets
7. Establish secure SSH connection to production server and deploy:
   - Install server-side dependencies
   - Start/ensure Ganache or the blockchain service for production simulator (or connect to a persistent network)
   - Migrate contracts (if applicable)
   - Deploy frontend to Nginx root
   - Restart backend service

The workflow uses GitHub Repository Secrets for all credentials — no sensitive values are stored in repository code.

---

## Production Deployment

Deployment is automated via the GitHub Actions pipeline. High-level flow:

- Push to `main` -> Actions runner executes pipeline -> SSH into EC2 -> deploy files -> restart services.

Recommendations for production:
- Use a managed Ethereum node or a secure hosted RPC (e.g., Infura, Alchemy) for production networks rather than Ganache.
- Protect private keys: use HashiCorp Vault or GitHub Actions’ secret storage and avoid long-lived keys in the repo.
- Run backend with a process manager (pm2, systemd) and configure logs and rotation.
- Configure nginx with HTTPS (Let's Encrypt) and secure TLS settings.

Example steps (what the pipeline performs on the server):
```bash
# on server (simplified)
cd /opt/app
git fetch --depth=1 origin main
git reset --hard origin/main
cd truffle
npm ci
truffle migrate --network production
cd ../backend
npm ci
pm2 restart backend || pm2 start npm --name backend -- start
sudo cp -r ../frontend/* /var/www/html/
sudo systemctl restart nginx
```

---

## Secrets & Security

All sensitive data must be stored in GitHub Repository Secrets and accessed only by Actions when required.

Suggested secrets:
- SSH_PRIVATE_KEY — SSH private key for EC2 access
- DEPLOY_HOST — EC2 public IP or DNS
- DEPLOY_USER — SSH username (e.g., ubuntu)
- REPO_READ_TOKEN — Fine-grained GitHub token (read-only) if needed by remote commands
- ETH_PROVIDER_URL — RPC URL for testnet/mainnet (if used)
- CONTRACT_DEPLOYER_PRIVATE_KEY — Private key for contract migrations (use ephemeral and limited-scope keys)

Security best practices:
- Rotate keys frequently.
- Use ephemeral keys or short-lived tokens for CI.
- Limit SSH access by IP and use strong key pairs.
- Use least-privilege scopes for GitHub tokens.
- Enable branch protection rules on `main`.

---

## Testing & Troubleshooting

- Contract tests: run within `truffle` project
```bash
cd truffle
truffle test
```

- Backend tests:
```bash
cd backend
npm test
```

- Common issues:
  - Port conflicts with Ganache: ensure the configured port (7545) is free.
  - Migration errors: ensure network config in `truffle-config.js` matches environment.
  - SSH/permissions: verify the GitHub Actions runner uses the correct private key and the server’s `authorized_keys` contains the corresponding public key.

---

## Contributing

Contributions are welcome. Suggested workflow:
1. Fork the repository
2. Create a feature branch
3. Open a pull request with clear description/tests
4. CI will run automatically — ensure all checks pass

Please follow secure coding and secret management best practices when contributing.

---

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.

---

## Acknowledgements

This repository demonstrates integrating blockchain development with modern DevSecOps and automated CI/CD and is intended as a learning and reference implementation.

---
