# Canvas Sketch Vibe — Simple guide

This is a small desktop app that runs in your web browser. You use it to browse generative art “sketches,” change their settings, and save your work — no design degree required.

---

## Before you start

1. **Have this project folder on your computer**  
   Someone may have given you a zip or a link to clone. That folder is the app.

2. **Install Node.js (one-time)**  
   [Node.js](https://nodejs.org/) is a free, common tool developers use to run local apps. Download the **LTS** version and install it with the default options.  
   If installing software yourself feels daunting, ask the person who shared this project to help you the first time.

3. **Open a terminal**  
   - **Mac:** open **Terminal** (Spotlight: type `Terminal`).  
   - **Windows:** open **PowerShell** or **Command Prompt**.  
   - **Tip:** You “tell the computer what to do” by typing commands and pressing Enter.

---

## Start the app (every time)

1. Open the terminal.

2. Go into the project folder. For example (replace the path with your real folder):

   ```bash
   cd path/to/canvas-sketch-vibe
   ```

3. Install dependencies **the first time only** (or after updates):

   ```bash
   npm install
   ```

4. Start everything:

   ```bash
   npm run dev
   ```

5. Wait until the terminal shows that the app and the sketch server are running. You’ll usually see a line with a local address like `http://localhost:5173`.

6. Open that address in **Chrome**, **Firefox**, **Safari**, or **Edge**.  
   Keep the terminal window open while you use the app — closing it stops the program.

---

## What you’re looking at (three columns)

| Area | What it’s for |
|------|----------------|
| **Left** | List of your sketches. Click one to open it. |
| **Middle** | Sketch viewer. Use the **Focus / Board** toggle at the top to switch views: **Focus** shows the selected sketch large with scroll-to-zoom, drag-to-pan, and a double-click to fit. **Board** lays every saved sketch out side-by-side for comparison (coming soon). |
| **Right** | Inspector — name, description, settings, and (for advanced use) script options. |

There is a small **menu button** (panel icon) at the top to show or hide the left list — useful on smaller screens. On a keyboard, **Ctrl+B** (Windows/Linux) or **⌘B** (Mac) does the same.

---

## Everyday tasks

### Pick a sketch

Click a sketch in the **left** list. The **middle** updates right away.

### Create a new sketch

1. Click **New Sketch** (left side).  
2. Fill in **Name** and **Description** on the right if you like.  
3. Choose a **Type** from the menu (each type is a different visual style).  
4. Click **Create Sketch** — it saves a new sketch file.

### Save your changes

1. Change settings on the **right**.  
2. Click **Save Changes**.  
3. You should see a short success message. Your work is written to a JSON file inside the project’s `sketches/` folder.

### Undo edits to what’s on disk

Use **Reset** to reload the last saved version from disk and discard unsaved edits in the form (ask the project owner if you’re unsure — “reset” only affects that sketch’s editor state).

### Rename, copy, or delete

- **Rename** — changes the display name (and the file id in this project).  
- **Duplicate** — makes a copy you can edit separately.  
- **Delete** — removes that sketch file. **This cannot be undone** from inside the app, so be careful.

---

## Tips

- **Scrolling:** The left list and the right inspector can scroll on their own, so long pages stay usable.  
- **Saving:** If something looks wrong after saving, ask your technical friend — they can inspect the files in `sketches/` or use version control (e.g. Git) to recover an older version.  
- **Stopping the app:** In the terminal where `npm run dev` is running, press **Ctrl+C** to stop.

---

## If it won’t open

- Make sure you ran `npm run dev` and did **not** close the terminal.  
- Try refreshing the browser page.  
- Confirm nothing else is blocking “localhost” (corporate VPN or firewall sometimes do — your IT helper can advise).  
- If the screen shows an error about the **API** or **network**, both parts of `npm run dev` must be running; restart the command and watch for error text in the terminal.

For developers: see the main [README](../README.md) for stack details and project layout.
