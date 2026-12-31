# US Accidents Severity Prediction

A research prototype that predicts how much a US road accident affects traffic, from severity 1 (least) to 4 (greatest). It combines an Angular page, a PHP API and a Python model service, with Docker, GitHub Actions, AWS EC2 scripts and Ansible. Do not use it for real safety decisions.

## 1. Research contribution and dataset

**Title:** Traffic Accident Severity Prediction Using Temporal Features and SMOTE

**Problem:** About 92% of the accidents studied are severity 2, so a model can have high accuracy and still miss the other classes. Some recorded values, such as duration, are also only known after an accident.

**Baseline paper:** J. Tang, Y. Huang, D. Liu, L. Xiong, and R. Bu, "Research on traffic accident severity level prediction model based on improved machine learning," *Systems*, vol. 13, no. 1, art. 31, 2025, doi: [10.3390/systems13010031](https://doi.org/10.3390/systems13010031).

**Contribution:** Six features derived from the accident start time, tested with and without SMOTE in a controlled comparison. Duration and distance are excluded, and results are reported for each severity level. The baseline method was not reproduced, so this project does not claim to outperform it.

**Dataset:** [US Accidents, March 2023](https://www.kaggle.com/datasets/sobhanmoosavi/us-accidents). The experiments use 277,506 cleaned records from 2022 and 2023, split 80:20. [`dataset/`](dataset/README.md) has a 2,000-record sample, the data dictionary and the preparation script.

**Random Forest results on the 55,502 test records:**

| Temporal features | SMOTE | Accuracy | Macro F1 | AUC | Recall, severity 1 / 2 / 3 / 4 |
|---|---|---|---|---|---|
| No | No | 0.919 | 0.266 | 0.815 | 0.044 / 1.000 / 0.003 / 0.009 |
| Yes | No | 0.922 | 0.323 | 0.849 | 0.182 / 0.999 / 0.008 / 0.015 |
| No | Yes | 0.852 | 0.402 | 0.795 | 0.429 / 0.903 / 0.229 / 0.203 |
| **Yes** | **Yes** | **0.906** | **0.421** | **0.837** | **0.568 / 0.968 / 0.108 / 0.071** |

The last row is the selected model. It has the best macro F1, but it finds only 7% of severity 4 accidents. The app uses 40 of its 100 trees to stay under GitHub's file size limit (macro F1 0.420). Results for XGBoost, Decision Tree and MLP are in [`docs/model_results_deployable.csv`](docs/model_results_deployable.csv).

## 2. Architecture

```mermaid
flowchart LR
    browser[Web browser]
    subgraph net[Docker network: accidents-net]
        frontend[frontend<br>nginx + Angular]
        api[backend-php<br>PHP 8.4 API]
        ml[ml-service<br>Flask + Random Forest]
        db[(SQLite)]
    end
    browser -->|port 4200| frontend
    frontend -->|/api| api
    browser -.->|port 8080, CORS| api
    api -->|JSON| ml
    api --- db
```

The browser loads the Angular page from nginx, which passes `/api` requests to the PHP API. The API handles accounts, accident records and saved predictions. It sends prediction requests to the model service, which has no public port. Other websites can call the API directly only if their address is in `CORS_ALLOWED_ORIGINS`.

| Request | Purpose | Login |
|---|---|---|
| `GET /api/health` | State of the API and the model service | No |
| `POST /api/register`, `POST /api/login` | Create an account or log in; returns a token | No |
| `GET /api/me`, `POST /api/logout` | Current user, log out | Yes |
| `GET /api/records?state=TX&severity=3&page=1` | List accident records | No |
| `GET /api/records/{id}` | One record with its 36 model inputs | No |
| `POST /api/predict` | Predict severity and save the result | Yes |
| `GET /api/predictions`, `GET /api/predictions/{id}` | Your saved predictions | Yes |

| Folder | Contents |
|---|---|
| `backend-php/` | PHP API, PHPStan settings and PHPUnit tests |
| `ml-service/` | Model service, trained model and tests |
| `frontend/` | Angular app, unit tests and Playwright E2E tests |
| `dataset/` | Dataset sample, data dictionary and preparation script |
| `ansible/` | Inventory and monitoring playbook |
| `deploy/` | AWS EC2 scripts and guide |
| `paper/` | LaTeX source, figures and PDF |
| `notebooks/` | Experiment notebook |

## 3. Run it

### Docker Compose

Start Docker, then run this from the project root:

```
docker compose up -d --build
docker compose ps
```

Open http://localhost:4200, create an account, open a record or choose an example, and select **Predict severity**. The API is at http://localhost:8080/api/health.

The defaults work without a `.env` file. To change ports, allowed addresses or other settings, copy `.env.example` to `.env` and edit it.

`docker compose down` stops the containers and keeps the database. Adding `-v` also deletes the database.

### Frontend development

With the containers running, stop the frontend container and start the Angular server, which forwards `/api` to port 8080:

```
docker compose stop frontend
cd frontend
npm ci
npm start
```

### Tests

```
cd backend-php    # needs PHP 8.4 and Composer
composer install
composer lint
composer analyse
composer test
```

```
cd frontend       # needs Node.js 24
npm ci
npm run lint
npm test
npx playwright install chromium
npm run e2e       # needs the running containers
```

```
cd ml-service     # needs Python 3.11
pip install -r requirements.txt
python -m pytest -q
```

## 4. CI/CD

| Workflow | Runs when | Checks |
|---|---|---|
| [`backend-ci.yml`](.github/workflows/backend-ci.yml) | `backend-php/` changes | Composer, PHP syntax, PHPStan, PHPUnit, build archive |
| [`frontend-ci.yml`](.github/workflows/frontend-ci.yml) | `frontend/` changes | ESLint, TypeScript, unit tests, production build |
| [`integration-e2e.yml`](.github/workflows/integration-e2e.yml) | Every push to `main`, `develop` or `feature/*`, and every pull request | Model tests, all containers with Docker Compose, Playwright E2E, Ansible run twice |

The backend and frontend workflows are separate, so one can fail without affecting the other. The deployment jobs are part of `integration-e2e.yml` and start only if every test in it passes. [GitHub Pages](https://sams-alt-personality.github.io/us-accidents-severity/) gets the static page only, so login and predictions are turned off there.

Passing runs on `main` for commit `0481373`. The EC2 job is skipped because the server is updated by hand, so GitHub has no access to it.

**Backend CI** ([run](https://github.com/Sams-Alt-Personality/us-accidents-severity/actions/runs/50635350237))

![Backend CI passed](docs/evidence/ci-backend.png)

**Frontend CI** ([run](https://github.com/Sams-Alt-Personality/us-accidents-severity/actions/runs/50635350219))

![Frontend CI passed](docs/evidence/ci-frontend.png)

**Integration and E2E gate** ([run](https://github.com/Sams-Alt-Personality/us-accidents-severity/actions/runs/50635350269))

![Integration and E2E gate passed](docs/evidence/ci-integration.png)

Branches: `main` holds released versions, `develop` collects finished work, and `feature/*` is for changes in progress.

### App screenshots

| Records | Prediction |
|---|---|
| ![Accident records page](docs/evidence/ui-records.png) | ![Prediction result](docs/evidence/ui-prediction.png) |

Container status: [`compose-ps.txt`](docs/evidence/compose-ps.txt)

## 5. AWS EC2 and Ansible

**EC2:** Running since 21 December 2026 on a `t3.small` server in Sydney (`ap-southeast-2`). [`deploy/README.md`](deploy/README.md) has the instance settings, security group rules and commands.

- Page: <http://3.25.189.1>
- PHP API: <http://3.25.189.1:8080/api/health>

Checked on 31 December 2026 from Pakistan with 20 requests to each address. All succeeded, with a median response time of 0.42 s for the page and 0.43 s for the API. Port 5000 (the model service) is not reachable from outside. The address changes if the server is stopped and started, and there is no HTTPS, so use a made-up email and password.

![Application running on AWS EC2](docs/evidence/aws-live.jpg)

**Ansible:** [`install_monitoring.yml`](ansible/install_monitoring.yml) installs and checks `htop`, `curl` and `net-tools` in all three containers. With the containers running, use PowerShell from the project root:

```powershell
docker build -t accidents-ansible ansible
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "${PWD}/ansible:/ansible:ro" accidents-ansible ansible-playbook install_monitoring.yml
```

Output: [first run](docs/evidence/ansible-run-1.txt), [second run](docs/evidence/ansible-run-2.txt). The second run reports `changed=0`, so the playbook is idempotent. The tools are lost when a container is recreated, so run the playbook again after each deployment.

## 6. Paper

- PDF: [`paper/Journal_Manuscript.pdf`](paper/Journal_Manuscript.pdf)
- Source: [`paper/main.tex`](paper/main.tex), [`paper/references.bib`](paper/references.bib) and `paper/figures/`

The paper uses the MDPI template, which is in `paper/Definitions/`. The target journal is [*Systems*](https://www.mdpi.com/journal/systems), where the baseline paper was published. It is a draft and has not been submitted or published.

> S. Ayyaz, "Traffic accident severity prediction using temporal features and SMOTE," unpublished manuscript, Air University, Islamabad, Pakistan, 2026.
