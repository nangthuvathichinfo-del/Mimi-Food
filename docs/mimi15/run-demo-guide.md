# Running the Mimi UI with sample data

This mode runs only the user interface on your computer. No backend, Firebase or Gemini needed. All data is sample
data; reloading the page resets it.

> Written for Mimi 1.5 (October 2026). For the current Mimi AI build see the repository [README](../../README.md).

## 1. Install two programs (once)

- **Git**: download from https://git-scm.com/downloads, default install.
- **Node.js 20 or later**: download the LTS version from https://nodejs.org, default install.

Open a terminal:
- Windows: Start, type `PowerShell`, open it.
- Mac: Cmd + Space, type `Terminal`, open it.

Check the installs, one line at a time:

```
git --version
node --version
```

A version number (for example `v22.x`) means it worked.

## 2. Get the code and run it

Type each line, press Enter and wait before the next:

```
git clone https://github.com/nangthuvathichinfo-del/Mimi-Food.git
cd Mimi-Food
cd frontend
```

Create the config file (pick your system):

```
cp .env.example .env          (Mac)
copy .env.example .env        (Windows)
```

Install libraries (1 to 3 minutes the first time) and run:

```
npm install
npm run dev
```

When you see `Local: http://localhost:5173/` it is running. Keep this terminal open.

## 3. Open the app

1. Open Chrome at **http://localhost:5173/** (add `?ui=vi` for the Vietnamese UI).
2. Enter any email, for example `test@gmail.com`, tap **Continue with email**.
3. Tap **Open link (demo)** to enter the app.

Tip: press F12 and turn on device mode (phone icon) to see it like on a phone.

## 4. Things to try

**Plans**
- Pick or create a plan in the top row of buttons.
- "Add new item": type a name (for example "milk"), pick an existing group or keep your own name.
- "Asked to buy": a sample request from Minh (Bread).
- Price estimates from the price history of stores you bought from.

**Spending book**
- 30-day forecast.
- Recurring bills (Netflix, Viettel Internet): tap **Paid** or **Skip this period**, or add a new one.

**Settings → My household**
- Create an invite code. The demo adds a sample member "Minh".
- Back in **Plans**, "Ask a household member to buy": choose Minh, tick items, send. Those items are locked in the plan and can be cancelled.

**Item details** (tap an item, for example Fresh milk)
- Remaining lots, price history (latest, lowest, average).
- Add / Use / Mark out.

**Scan**
- Pick any photo. The demo returns a 4-line sample receipt; "Butter cookies" needs a group before saving.

**Mimi Scan Food** (added for #BuildHybridAI)
- Scan → Mimi Scan Food → pick a meal photo. In sample mode the AI result is clearly labelled as demo data.

## 5. Stop and run again

- Stop: in the terminal press **Ctrl + C**.
- Next time:

```
cd Mimi-Food/frontend
npm run dev
```

- Get the latest code: in the `Mimi-Food` folder run `git pull`.

## 6. Common errors

| Error | Fix |
|---|---|
| `npm` / `node` / `git` is not recognized, command not found | Not installed, or reopen the terminal after installing. |
| `Port 5173 is in use` | Another copy is running. Close it, or open the address shown on the new `Local:` line (for example 5174). |
| Windows says "running scripts is disabled" for npm | In PowerShell run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, answer Y, try again. |
| The page is in the wrong language | Add `?ui=en` or `?ui=vi` to the address. |
| `npm install` network error | Check the network and run `npm install` again. |

## Sign-in on phones (2026-11-02)

- The app keeps the session on the device (Firebase, in IndexedDB). Opening the app goes straight in; you only sign in
  again after Sign out or if the account is revoked.
- "Delete all my data" asks you to sign in again right then to confirm (B10).
- iPhone: when opened in Safari as a web page and unused for 7 days, Safari may clear the site's data and you must sign
  in again. For demos, add Mimi to the Home Screen (Share → Add to Home Screen).
