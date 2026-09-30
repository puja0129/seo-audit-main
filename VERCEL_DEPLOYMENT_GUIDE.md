# 🚀 SEO Audit Platform — Download & Vercel Deployment Guide

A complete, beginner-friendly, step-by-step guide explaining **how to download/clone the project**, **run it locally**, and **deploy it live on Vercel**.

---

## 📋 Table of Contents
1. [Prerequisites](#1-prerequisites)
2. [How to Download the Project](#2-how-to-download-the-project)
   - [Option A: Clone with Git (Recommended)](#option-a-clone-with-git-recommended)
   - [Option B: Download as a ZIP file](#option-b-download-as-a-zip-file)
3. [Local Setup & Testing](#3-local-setup--testing)
   - [Install Dependencies](#install-dependencies)
   - [Start the Local Server](#start-the-local-server)
   - [Default Login Credentials](#default-login-credentials)
4. [How Vercel Deployment Works](#4-how-vercel-deployment-works)
5. [Deploying to Vercel via Web Dashboard (Recommended)](#5-deploying-to-vercel-via-web-dashboard-recommended)
6. [Deploying to Vercel via CLI](#6-deploying-to-vercel-via-cli)
7. [Environment Variables Reference](#7-environment-variables-reference)
8. [Vercel Serverless Notes & Best Practices](#8-vercel-serverless-notes--best-practices)
9. [Troubleshooting FAQ](#9-troubleshooting-faq)

---

## 1. Prerequisites

Before starting, make sure your computer has:
* **Node.js**: Version 18.0.0 or higher.  
  👉 Download from [nodejs.org](https://nodejs.org/) (LTS version recommended).
* **Git**: Installed on your system.  
  👉 Download from [git-scm.com](https://git-scm.com/).
* A **GitHub account** ([github.com](https://github.com)).
* A **Vercel account** ([vercel.com](https://vercel.com)) — you can sign up for free using your GitHub account.

---

## 2. How to Download the Project

### Option A: Clone with Git (Recommended)
Open your terminal (PowerShell, Command Prompt, or Terminal on macOS/Linux) and run:

```bash
git clone https://github.com/puja0129/SEO-AUDIT-TOOL.git
```

Then navigate into the project directory:

```bash
cd SEO-AUDIT-TOOL
```

---

### Option B: Download as a ZIP file
1. Visit the GitHub repository:  
   👉 [https://github.com/puja0129/SEO-AUDIT-TOOL](https://github.com/puja0129/SEO-AUDIT-TOOL)
2. Click the green **`<> Code`** button near the top right.
3. Select **`Download ZIP`**.
4. Once downloaded, extract the ZIP file to a folder on your computer (e.g. `D:\SEO-AUDIT-TOOL` or `C:\Projects\SEO-AUDIT-TOOL`).
5. Open your terminal and change directory into that extracted folder:
   ```bash
   cd path/to/SEO-AUDIT-TOOL
   ```

---

## 3. Local Setup & Testing

### Install Dependencies
Run the following command in the project root directory:

```bash
npm install
```

This installs all necessary packages (Express, Cheerio, ExcelJS, PDFKit, etc.).

### Start the Local Server
To start the app in normal production/standard mode:

```bash
npm start
```

Or for development with automatic restart on file changes:

```bash
npm run dev
```

You should see output similar to:
```
✅ Dedicated Administrator Account updated & ready (PUJA / lakumpooja808@gmail.com)
✅ Database engine ready

🚀 SEO Audit Platform running at http://localhost:3000
📊 Dashboard: http://localhost:3000
🔧 API: http://localhost:3000/api/audits
🔐 Admin: http://localhost:3000/api/admin/users
```

Open your browser and navigate to: **`http://localhost:3000`**

### Default Login Credentials

| Role | Username | Email | Phone | Password |
| :--- | :--- | :--- | :--- | :--- |
| **Administrator** | `PUJA` | `lakumpooja808@gmail.com` | `8758632908` | `Puja@2901` |

> [!TIP]
> You can also register a new standard user account from the login/register modal on the homepage. Standard users receive a free audit credit!

---

## 4. How Vercel Deployment Works

This application is configured for Vercel using two key files:
1. **`vercel.json`**: Instructs Vercel to route all incoming HTTP requests to our serverless handler with up to 60-second function timeouts.
2. **`api/index.js`**: Bridges the standard Express application into a Vercel Serverless Function.
3. **Automatic `/tmp` Fallback**: On Vercel, the root file system is read-only. The database engine (`database/init.js`) and report generator (`services/reportService.js`) automatically detect the Vercel environment and use `/tmp/storage/` for storing audits, databases, and generated reports without errors.

---

## 5. Deploying to Vercel via Web Dashboard (Recommended)

This is the easiest method and sets up automatic continuous deployment (every `git push` to your GitHub repo deploys instantly).

### Step 1: Push Your Code to GitHub
Ensure all your files are committed and pushed to your GitHub repository:

```bash
git add .
git commit -m "Configure Vercel deployment and guides"
git push origin main
```

### Step 2: Connect to Vercel
1. Log in to [vercel.com](https://vercel.com) (sign in with your GitHub account).
2. On your Vercel dashboard, click **"Add New..."** in the top right and select **"Project"**.
3. Under **"Import Git Repository"**, find `puja0129/SEO-AUDIT-TOOL` (or your fork) and click **"Import"**.

### Step 3: Configure Project Settings
In the configuration screen:
* **Project Name**: `seo-audit-tool` (or choose your preferred name).
* **Framework Preset**: Select **`Other`**.
* **Root Directory**: Leave as **`./`** (root).
* **Build and Output Settings**:
  * *Build Command*: Leave default or empty.
  * *Output Directory*: Leave default or empty.
  * *Install Command*: Leave default (`npm install`).

### Step 4: Add Environment Variables (Optional)
Expand the **"Environment Variables"** dropdown to add any custom settings:

| Variable Name | Description | Example / Recommended Value |
| :--- | :--- | :--- |
| `NODE_ENV` | Environment mode | `production` |
| `JWT_SECRET` | Secret key for auth tokens | Any secure random string (e.g., `seo_super_secret_key_2026!`) |
| `ADMIN_EMAIL` | Dedicated administrator email | `lakumpooja808@gmail.com` |
| `ADMIN_PASSWORD` | Dedicated administrator password | `Puja@2901` |
| `OPENAI_API_KEY` | *(Optional)* OpenAI API key for AI audit insights | `sk-...` |

### Step 5: Click Deploy
Click the blue **"Deploy"** button.
* Vercel will build the project and deploy the serverless functions in about 1–2 minutes.
* Once done, you will see confetti 🎉 and a live preview URL (e.g. `https://seo-audit-tool-puja.vercel.app`).
* Click the link or screenshot to open your live web application!

---

## 6. Deploying to Vercel via CLI

If you prefer deploying directly from your terminal:

### Step 1: Install Vercel CLI
```bash
npm install -g vercel
```

### Step 2: Log In to Vercel
```bash
vercel login
```
Follow the prompt in your browser to authorize your terminal.

### Step 3: Deploy Preview
From your project root directory (`D:\seochecktool`), run:

```bash
vercel
```
* **Set up and deploy?**: `Y`
* **Which scope?**: Choose your personal account or team.
* **Link to existing project?**: `N`
* **Project name**: Press Enter to keep default.
* **In which directory is your code located?**: `./` (Press Enter).
* **Want to modify settings?**: `N` (Press Enter).

### Step 4: Deploy to Production
To push a live production build:

```bash
vercel --prod
```

Your production URL will be displayed in the terminal!

---

## 7. Environment Variables Reference

Create a `.env` file in the root directory for local testing, or add them in the Vercel Dashboard under **Settings → Environment Variables**:

```env
# Server Configuration
PORT=3000
NODE_ENV=production

# Security & Sessions
JWT_SECRET=your_super_secret_jwt_key_here
COOKIE_SECRET=your_cookie_signing_secret

# Dedicated Admin Account
ADMIN_EMAIL=lakumpooja808@gmail.com
ADMIN_PASSWORD=Puja@2901
ADMIN_USERNAME=PUJA
ADMIN_PHONE=8758632908

# AI Search & Insights (Optional)
OPENAI_API_KEY=
ANTHROPIC_API_KEY=

# Crawl Settings (Optional)
CRAWL_MAX_PAGES=15
CRAWL_TIMEOUT_MS=15000
```

---

## 8. Vercel Serverless Notes & Best Practices

1. **Ephemeral File System**:
   * Serverless cloud functions are stateless. When running on Vercel, the app writes database records and reports to `/tmp/storage/`.
   * Files in `/tmp` persist across warm function invocations, but can be reset when the serverless container spins down (cold start).
   * For enterprise production setups requiring permanent audit logs for months, you can attach an external database (such as Supabase, Neon PostgreSQL, or MongoDB Atlas).
2. **Execution Timeout**:
   * On Vercel's Free (Hobby) plan, serverless function timeouts are typically capped at 10–60 seconds.
   * **Tip**: For fast audits on Vercel, set the crawl page limit to **5–15 pages** so audits complete well within the timeout limit.
   * For crawling 500+ pages, run the app on a persistent server (such as Render, Railway, DigitalOcean, or an AWS EC2 instance).

---

## 9. Troubleshooting FAQ

### Q: Why do I get a 504 Gateway Timeout on Vercel during large audits?
> **Answer**: Vercel Free tier terminates serverless requests after 10–60 seconds. When launching an audit, keep the max pages between 5–10 pages, or upgrade your function duration in Vercel settings.

### Q: Why do I get an `EROFS: read-only file system` error on Vercel?
> **Answer**: The project is already pre-configured to detect `process.env.VERCEL` and automatically redirect all database writes and PDF/Excel generation to the writable `/tmp` directory. Make sure you are using the latest code with `vercel.json` and `api/index.js`.

### Q: Where do PDF and Excel reports download from?
> **Answer**: All reports are generated through secure, authenticated endpoints (`/api/reports/pdf/:auditId`, `/api/reports/excel/:auditId`, and `/api/reports/download/:filename`). In Vercel, they are served directly from `/tmp/storage/reports`.

### Q: How do I change the Administrator password?
> **Answer**: Update `ADMIN_PASSWORD` in your Vercel Environment Variables or in [database/init.js](file:///d:/seochecktool/database/init.js). The system will automatically update the administrator hash on the next boot!

---

## 🤝 Support & Contributions
For questions or issues:
* GitHub: [puja0129/SEO-AUDIT-TOOL](https://github.com/puja0129/SEO-AUDIT-TOOL)
* Issues: [Report an Issue](https://github.com/puja0129/SEO-AUDIT-TOOL/issues)
