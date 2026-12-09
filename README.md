# Group Project Contribution Tracker

A simple, installable, mobile-friendly app for organizing team tasks and contributions.

## Features

- Add a project name, description, and team members.
- Create tasks with an assignee, due date, status, priority, and notes.
- Update task status with a dropdown or the completion check button.
- Search and filter tasks by status or team member.
- View project progress and task counts at a glance.
- Edit or remove tasks and safely remove members after reassigning open work.
- Create an account and sign in to save the project in Supabase and open it on another device.
- Contribution summary, recent change history, upcoming/overdue alerts, dark theme, and JSON backup/restore.
- Install as a web app. Sign-in and cloud changes require an internet connection.
- Includes a standalone Python command-line version that saves a JSON file beside the script.

## Run the web app

1. Open this folder in Visual Studio Code.
2. Install the **Live Server** extension if needed.
3. Right-click `index.html` and choose **Open with Live Server**.
4. Use **Install app** in a supported browser, or choose **Install app / Add to Home Screen** from the browser menu.

## Connect Supabase

1. In `supabase-config.js`, copy the same Project URL and Publishable key from your existing `Merlita/supabase-config.js`. Do not use a Secret or `service_role` key.
2. In Supabase, open **Authentication → Sign In / Providers → Email** and enable email sign-ups. For a quick class demo without email setup, turn **Confirm email** off; with it on, a confirmation email must be delivered before the first sign-in.
3. In **Authentication → URL Configuration**, add your GitHub Pages address or Live Server address to Redirect URLs.
4. Open **SQL Editor → New query**, paste `supabase_schema.sql`, and run it once.
5. Open the app through Live Server or the published HTTPS site, then create an account and sign in.

The web app syncs one project workspace per account. It keeps a local browser cache and syncs changes to Supabase when online. Use **Export backup** / **Import backup** to move a copy between accounts. This version does not yet let multiple different accounts edit one shared project. If you leave email confirmation on, Supabase's default sender may not deliver to Gmail; custom SMTP is needed for reliable confirmation emails.

## Run the Python version

Open a terminal in this folder and run:

```bash
python group_project_contribution_tracker.py
```

The Python version stores data in `group_project_data.json` in the same folder and is a separate local-only program; it does not use the cloud account.
