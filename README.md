# US Accidents Severity Prediction

A research and teaching prototype that predicts how much a US road accident affects traffic, from severity 1 (least) to 4 (greatest). An Angular page sends 36 inputs to a Flask API, which returns a Random Forest prediction. Do not use it for real safety decisions.

## Architecture

| Part | Technology | Port |
|---|---|---|
| Frontend | Angular 22 | 4200 |
| Backend | Flask, scikit-learn | 5000 |

The browser sends `POST /api/predict` to the Angular development server. Its proxy removes `/api` and forwards the request to Flask's `/predict` route.

- Local run: `proxy.conf.json` forwards requests to `127.0.0.1:5000`
- Docker Compose: `proxy.docker.json` forwards requests to `backend:5000`

Because the browser only calls the Angular server, this setup does not need CORS.

## Run with Docker Compose

Start Docker Desktop, then run this from the project root:

```
docker compose up --build -d --wait
docker compose ps
```

Open http://localhost:4200, choose an example and select **Run local prediction**. To stop the containers:

```
docker compose down
```

## Run without Docker (PowerShell)

Docker and CI use Python 3.11. Angular needs Node.js 22.22.3+ (22.x), 24.15+ (24.x) or 26+. Ports 4200 and 5000 must be free, so stop the containers first.

Terminal 1, from the project root:

```
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe backend\app.py
```

Terminal 2, from the project root:

```
cd frontend
npm ci
npm start
```

## Run the backend tests

After completing the Terminal 1 setup, run this from the project root:

```
.\.venv\Scripts\python.exe -m pytest -q
```

## CI and GitHub Pages

`.github/workflows/ci.yml` runs on pushes to `main`, pull requests to `main` and manual runs. It:

1. Runs the backend tests.
2. Builds the Angular app.
3. Builds both Docker images, starts them, and checks that a prediction request through the frontend succeeds.

It does not publish the images, deploy the API or measure model accuracy. Both containers use development servers and are not set up for production.

`.github/workflows/pages.yml` publishes the frontend to [GitHub Pages](https://sams-alt-personality.github.io/us-accidents-severity/) on pushes to `main` and on manual runs. GitHub Pages cannot run Flask, so predictions are turned off there.
