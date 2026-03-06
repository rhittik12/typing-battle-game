# Typing Speed Battle

A hacker-style browser typing game where words fall from the top and you must type them before they hit the bottom.

## Features

- Falling words with continuous animation
- Score, lives, level, combo, and multiplier tracking
- Time-based difficulty scaling
- Burst/break wave pacing
- Special word types:
  - Bonus words (extra points)
  - Shield words (+1 life up to max)
  - Bomb words (life penalty)
- Difficulty modes: Easy, Normal, Hard
- Auto-pause on tab blur and manual pause/resume controls
- High score persistence using `localStorage`
- Hacker-style dark UI (neon green theme)
- Mobile-friendly responsive layout

## Tech Stack

- HTML
- CSS
- Vanilla JavaScript

## Project Structure

- `index.html` - game layout and controls
- `style.css` - hacker-style theme and responsive UI
- `script.js` - game logic, animation loop, scoring, waves, and difficulty

## How to Run Locally

From this folder:

```powershell
cd C:\Users\lenovo\OneDrive\Documents\Playground
python -m http.server 8000
```

Open:

- <http://localhost:8000>

If Python is unavailable:

```powershell
npx serve .
```

## Gameplay Rules

- Type a falling word and press `Enter` (or click `Submit`) to clear it.
- Correct words increase score.
- If a word reaches the bottom, you lose a life.
- You start with 3 lives.
- Game ends when lives reach 0.

## Controls

- `Start` - begin a new game
- `Pause` - pause gameplay
- `Resume` - continue after pause
- `Restart` - start over after game over
- `Mode` dropdown - choose Easy/Normal/Hard before starting

## Scoring

- Base score scales by level.
- Combo streak increases multiplier.
- Bonus words award extra points.

## Deploy to Vercel (GitHub)

1. Push this project to a GitHub repository.
2. In Vercel, click **Add New Project**.
3. Import the GitHub repo.
4. Framework preset: **Other** (static site).
5. Deploy.

No build step is required for this project.
